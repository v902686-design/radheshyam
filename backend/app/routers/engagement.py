"""Product reviews, homepage testimonials and newsletter sign-ups."""

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.models import NewsletterSubscriber, Order, OrderItem, OrderStatus, Product, Review
from app.schemas import (
    AdminReviewOut,
    NewsletterIn,
    ReviewIn,
    ReviewOut,
    ReviewSummary,
    ReviewVisibilityIn,
    SubscriberOut,
    Testimonial,
)
from app.security import DB, AdminUser, CurrentUser, OptionalUser

router = APIRouter(prefix="/api", tags=["engagement"])

_BOUGHT = (OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELLED)


async def _product(db, slug: str) -> Product:
    p = (await db.execute(select(Product).where(Product.slug == slug, Product.is_active.is_(True)))).scalar_one_or_none()
    if p is None:
        raise HTTPException(404, "Product not found")
    return p


async def _has_bought(db, user_id: str, product_id: str) -> bool:
    stmt = (
        select(func.count())
        .select_from(OrderItem)
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.user_id == user_id, OrderItem.product_id == product_id, Order.status.notin_(_BOUGHT))
    )
    return (await db.execute(stmt)).scalar_one() > 0


async def refresh_rating(db, product_id: str) -> None:
    avg, count = (
        await db.execute(
            select(func.avg(Review.rating), func.count(Review.id)).where(
                Review.product_id == product_id, Review.is_visible.is_(True)
            )
        )
    ).one()
    p = await db.get(Product, product_id)
    if p is not None:
        p.rating_avg = round(float(avg or 0), 2)
        p.rating_count = int(count or 0)


@router.get("/products/{slug}/reviews", response_model=ReviewSummary)
async def list_reviews(slug: str, db: DB, user: OptionalUser):
    p = await _product(db, slug)
    rows = (
        await db.execute(
            select(Review)
            .where(Review.product_id == p.id, Review.is_visible.is_(True))
            .order_by(Review.created_at.desc())
            .limit(50)
        )
    ).scalars().all()
    dist = {s: 0 for s in range(1, 6)}
    for star, n in (
        await db.execute(
            select(Review.rating, func.count()).where(Review.product_id == p.id, Review.is_visible.is_(True)).group_by(Review.rating)
        )
    ).all():
        dist[int(star)] = int(n)
    already = False
    if user is not None:
        already = (
            await db.execute(select(func.count()).select_from(Review).where(Review.product_id == p.id, Review.user_id == user.id))
        ).scalar_one() > 0
    return ReviewSummary(
        average=round(p.rating_avg or 0, 1),
        count=p.rating_count or 0,
        distribution=dist,
        items=[ReviewOut.model_validate(r) for r in rows],
        can_review=user is not None and not already,
        already_reviewed=already,
    )


@router.post("/products/{slug}/reviews", response_model=ReviewOut, status_code=201)
async def create_review(slug: str, body: ReviewIn, db: DB, user: CurrentUser):
    p = await _product(db, slug)
    review = Review(
        product_id=p.id,
        user_id=user.id,
        author_name=(user.name or "Customer").split(" ")[0][:80] or "Customer",
        rating=body.rating,
        title=body.title.strip(),
        body=body.body.strip(),
        verified_buyer=await _has_bought(db, user.id, p.id),
    )
    db.add(review)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "You have already reviewed this piece")
    await refresh_rating(db, p.id)
    await db.commit()
    await db.refresh(review)
    return review


@router.get("/testimonials", response_model=list[Testimonial])
async def testimonials(db: DB, limit: int = 6):
    stmt = (
        select(Review, Product)
        .join(Product, Product.id == Review.product_id)
        .where(Review.is_visible.is_(True), Review.rating >= 4, Review.body != "", Product.is_active.is_(True))
        .order_by(Review.verified_buyer.desc(), Review.created_at.desc())
        .limit(min(max(limit, 1), 12))
    )
    return [
        Testimonial(**ReviewOut.model_validate(r).model_dump(), product_name=p.name, product_slug=p.slug)
        for r, p in (await db.execute(stmt)).all()
    ]


@router.post("/newsletter", status_code=201)
async def subscribe(body: NewsletterIn, db: DB):
    email = body.email.strip().lower()
    existing = (await db.execute(select(NewsletterSubscriber).where(NewsletterSubscriber.email == email))).scalar_one_or_none()
    if existing:
        existing.is_active = True
    else:
        db.add(NewsletterSubscriber(email=email, source=body.source or "footer"))
    await db.commit()
    return {"subscribed": True}


# ----------------------------------------------------------------- admin
@router.get("/admin/reviews", response_model=list[AdminReviewOut])
async def admin_reviews(db: DB, _: AdminUser):
    stmt = select(Review, Product).join(Product, Product.id == Review.product_id).order_by(Review.created_at.desc()).limit(500)
    return [
        AdminReviewOut(
            **ReviewOut.model_validate(r).model_dump(), product_name=p.name, product_slug=p.slug, is_visible=r.is_visible
        )
        for r, p in (await db.execute(stmt)).all()
    ]


@router.patch("/admin/reviews/{review_id}", response_model=AdminReviewOut)
async def set_review_visibility(review_id: str, body: ReviewVisibilityIn, db: DB, _: AdminUser):
    r = await db.get(Review, review_id)
    if r is None:
        raise HTTPException(404, "Review not found")
    r.is_visible = body.is_visible
    await db.flush()
    await refresh_rating(db, r.product_id)
    await db.commit()
    p = await db.get(Product, r.product_id)
    return AdminReviewOut(
        **ReviewOut.model_validate(r).model_dump(), product_name=p.name, product_slug=p.slug, is_visible=r.is_visible
    )


@router.get("/admin/newsletter", response_model=list[SubscriberOut])
async def admin_subscribers(db: DB, _: AdminUser):
    rows = (await db.execute(select(NewsletterSubscriber).order_by(NewsletterSubscriber.created_at.desc()))).scalars().all()
    return rows
