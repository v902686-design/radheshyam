from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.models import MeasurementProfile
from app.schemas import MeasurementProfileIn, MeasurementProfileOut
from app.security import DB, CurrentUser

router = APIRouter(prefix="/api/measurements", tags=["measurements"])
MAX_PROFILES = 12


@router.get("", response_model=list[MeasurementProfileOut])
async def list_profiles(user: CurrentUser, db: DB):
    stmt = select(MeasurementProfile).where(MeasurementProfile.user_id == user.id).order_by(MeasurementProfile.name)
    return (await db.execute(stmt)).scalars().all()


@router.post("", response_model=MeasurementProfileOut, status_code=201)
async def create_profile(body: MeasurementProfileIn, user: CurrentUser, db: DB):
    existing = (
        await db.execute(select(MeasurementProfile).where(MeasurementProfile.user_id == user.id))
    ).scalars().all()
    if len(existing) >= MAX_PROFILES:
        raise HTTPException(422, f"You can save up to {MAX_PROFILES} profiles")
    profile = MeasurementProfile(user_id=user.id, **body.model_dump())
    db.add(profile)
    await db.commit()
    return profile


async def _own(db, user, profile_id: str) -> MeasurementProfile:
    profile = await db.get(MeasurementProfile, profile_id)
    if profile is None or profile.user_id != user.id:
        raise HTTPException(404, "Profile not found")
    return profile


@router.put("/{profile_id}", response_model=MeasurementProfileOut)
async def update_profile(profile_id: str, body: MeasurementProfileIn, user: CurrentUser, db: DB):
    profile = await _own(db, user, profile_id)
    for k, v in body.model_dump().items():
        setattr(profile, k, v)
    await db.commit()
    return profile


@router.delete("/{profile_id}", status_code=204)
async def delete_profile(profile_id: str, user: CurrentUser, db: DB):
    profile = await _own(db, user, profile_id)
    await db.delete(profile)
    await db.commit()
