"""Admin AI Catalog Studio: upload -> Claude analysis -> preset render -> fidelity check ->
side-by-side human approval -> publish to a product SKU."""

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.models import (
    CandidateStatus,
    ImageKind,
    Product,
    ProductImage,
    StudioCandidate,
    StudioJob,
    StudioPreset,
)
from app.schemas import StudioApproveIn, StudioCandidateOut, StudioGenerateIn, StudioJobOut
from app.security import DB, AdminUser
from app.services import ai_studio
from app.services.image_generation import PRESET_LABELS, get_provider
from app.services.storage import get_storage, read_image_upload

router = APIRouter(prefix="/api/admin/studio", tags=["ai-studio"])


async def _job(db, job_id: str) -> StudioJob:
    stmt = select(StudioJob).options(selectinload(StudioJob.candidates)).where(StudioJob.id == job_id)
    job = (await db.execute(stmt)).scalar_one_or_none()
    if job is None:
        raise HTTPException(404, "Studio job not found")
    return job


@router.get("/presets")
async def presets(_: AdminUser):
    from app.config import get_settings

    s = get_settings()
    return {
        "presets": [{"value": p.value, "label": PRESET_LABELS[p]} for p in StudioPreset],
        "analysis_engine": "claude" if s.anthropic_enabled else "local-preview",
        "model": s.anthropic_model if s.anthropic_enabled else None,
        "image_provider": get_provider().name,
    }


@router.get("/jobs", response_model=list[StudioJobOut])
async def list_jobs(_: AdminUser, db: DB, limit: int = 30):
    stmt = (
        select(StudioJob)
        .options(selectinload(StudioJob.candidates))
        .order_by(StudioJob.created_at.desc())
        .limit(min(limit, 100))
    )
    return (await db.execute(stmt)).scalars().all()


@router.get("/jobs/{job_id}", response_model=StudioJobOut)
async def get_job(job_id: str, _: AdminUser, db: DB):
    return await _job(db, job_id)


@router.post("/jobs", response_model=StudioJobOut, status_code=201)
async def create_job(
    admin: AdminUser,
    db: DB,
    file: UploadFile = File(...),
    product_id: str | None = Form(None),
):
    product = None
    if product_id:
        product = await db.get(Product, product_id)
        if product is None:
            raise HTTPException(404, "Product not found")
    data, ext = await read_image_upload(file)
    url = get_storage().save(data, "studio/raw", ext)
    analysis, source, warning = await ai_studio.analyse_garment(data, product.category if product else None)
    job = StudioJob(
        product_id=product.id if product else None,
        raw_image_url=url,
        analysis=analysis,
        analysis_source=source,
        created_by=admin.id,
        candidates=[],
    )
    db.add(job)
    await db.commit()
    out = StudioJobOut.model_validate(await _job(db, job.id))
    out.warning = warning
    return out


@router.post("/jobs/{job_id}/generate", response_model=StudioJobOut)
async def generate(job_id: str, body: StudioGenerateIn, _: AdminUser, db: DB):
    job = await _job(db, job_id)
    storage = get_storage()
    raw = storage.read(job.raw_image_url)
    provider = get_provider()
    prompt = ai_studio.build_prompt(job.analysis, body.preset)
    try:
        images = await provider.generate(raw, prompt, body.preset, body.count)
    except Exception as exc:  # provider adapters can fail in many ways; surface cleanly
        raise HTTPException(502, f"Image generation failed: {exc}")
    for img in images:
        url = storage.save(img, f"studio/candidates/{job.id}", "jpg")
        fidelity = await ai_studio.verify_candidate(raw, img, job.analysis)
        job.candidates.append(
            StudioCandidate(preset=body.preset, prompt=prompt, image_url=url, provider=provider.name, fidelity=fidelity)
        )
    await db.commit()
    db.expire_all()
    return await _job(db, job_id)


@router.post("/candidates/{candidate_id}/approve", response_model=StudioCandidateOut)
async def approve(candidate_id: str, body: StudioApproveIn, admin: AdminUser, db: DB):
    """The quality gate: only a human approval publishes an AI image to a live listing."""
    candidate = await db.get(StudioCandidate, candidate_id)
    if candidate is None:
        raise HTTPException(404, "Candidate not found")
    if candidate.status == CandidateStatus.APPROVED:
        raise HTTPException(409, "Already published")
    product = (
        await db.execute(select(Product).options(selectinload(Product.images)).where(Product.id == body.product_id))
    ).scalar_one_or_none()
    if product is None:
        raise HTTPException(404, "Product not found")
    if body.make_primary:
        for img in product.images:
            img.sort_order += 1
        sort = 0
    else:
        sort = (max((i.sort_order for i in product.images), default=-1)) + 1
    product.images.append(
        ProductImage(
            url=candidate.image_url,
            kind=ImageKind.LOOKBOOK,
            alt=body.alt or f"{product.name} lookbook",
            sort_order=sort,
            is_ai_generated=True,
        )
    )
    job = await db.get(StudioJob, candidate.job_id)
    if job and not any(i.url == job.raw_image_url for i in product.images):
        count = (await db.execute(select(func.count()).where(ProductImage.product_id == product.id))).scalar_one()
        product.images.append(
            ProductImage(url=job.raw_image_url, kind=ImageKind.RAW, alt=f"{product.name} fabric close-up", sort_order=count + 1)
        )
    candidate.status = CandidateStatus.APPROVED
    candidate.reviewed_by = admin.id
    candidate.published_product_id = product.id
    await db.commit()
    return candidate


@router.post("/candidates/{candidate_id}/reject", response_model=StudioCandidateOut)
async def reject(candidate_id: str, admin: AdminUser, db: DB):
    candidate = await db.get(StudioCandidate, candidate_id)
    if candidate is None:
        raise HTTPException(404, "Candidate not found")
    if candidate.status == CandidateStatus.APPROVED:
        raise HTTPException(409, "Already published. Remove the image from the product instead.")
    candidate.status = CandidateStatus.REJECTED
    candidate.reviewed_by = admin.id
    await db.commit()
    return candidate
