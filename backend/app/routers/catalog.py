from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.models import ImageKind, Product, ProductVariant
from app.schemas import Facets, FacetValue, ProductCard, ProductDetail, ProductPage, VariantPublic
from app.security import DB
from app.services import inventory, shipping

router = APIRouter(prefix="/api", tags=["catalog"])

SORTS = {
    "newest": Product.created_at.desc(),
    "price_asc": Product.price.asc(),
    "price_desc": Product.price.desc(),
    "featured": Product.is_featured.desc(),
}


def to_card(p: Product) -> ProductCard:
    lookbook = [i for i in p.images if i.kind != ImageKind.RAW] or list(p.images)
    return ProductCard(
        id=p.id,
        slug=p.slug,
        sku=p.sku,
        name=p.name,
        category=p.category,
        fabric=p.fabric,
        craft=p.craft,
        occasion=p.occasion,
        color=p.color,
        color_hex=p.color_hex,
        price=p.price,
        compare_at_price=p.compare_at_price,
        dispatch_type=p.dispatch_type,
        is_one_of_one=p.is_one_of_one,
        is_new_arrival=p.is_new_arrival,
        image=lookbook[0].url if lookbook else None,
        hover_image=lookbook[1].url if len(lookbook) > 1 else None,
        in_stock=any(v.stock > 0 for v in p.variants),
        rating_avg=round(p.rating_avg or 0, 1),
        rating_count=p.rating_count or 0,
    )


def _csv(values: list[str] | None) -> list[str]:
    out: list[str] = []
    for v in values or []:
        out += [x.strip() for x in v.split(",") if x.strip()]
    return out


def _filtered(
    category, fabric, craft, occasion, color, dispatch_type, price_min, price_max, q, in_stock
):
    stmt = select(Product).where(Product.is_active.is_(True))
    for col, vals in (
        (Product.category, category),
        (Product.fabric, fabric),
        (Product.craft, craft),
        (Product.occasion, occasion),
        (Product.color, color),
        (Product.dispatch_type, dispatch_type),
    ):
        vals = _csv(vals)
        if vals:
            stmt = stmt.where(col.in_(vals))
    if price_min is not None:
        stmt = stmt.where(Product.price >= price_min)
    if price_max is not None:
        stmt = stmt.where(Product.price <= price_max)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(Product.name.ilike(like), Product.sku.ilike(like), Product.fabric.ilike(like), Product.craft.ilike(like), Product.color.ilike(like))
        )
    if in_stock:
        stmt = stmt.where(
            Product.id.in_(select(ProductVariant.product_id).where(ProductVariant.stock > 0))
        )
    return stmt


ListParam = Annotated[list[str] | None, Query()]


@router.get("/products", response_model=ProductPage)
async def list_products(
    db: DB,
    category: ListParam = None,
    fabric: ListParam = None,
    craft: ListParam = None,
    occasion: ListParam = None,
    color: ListParam = None,
    dispatch_type: ListParam = None,
    price_min: int | None = None,
    price_max: int | None = None,
    q: str | None = None,
    in_stock: bool = False,
    new_arrivals: bool = False,
    featured: bool = False,
    collection: str | None = None,
    sort: str = "newest",
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=60),
):
    stmt = _filtered(category, fabric, craft, occasion, color, dispatch_type, price_min, price_max, q, in_stock)
    if new_arrivals:
        stmt = stmt.where(Product.is_new_arrival.is_(True))
    if featured:
        stmt = stmt.where(Product.is_featured.is_(True))
    if collection:
        stmt = stmt.where(Product.collection == collection)
    total = (await db.execute(select(func.count()).select_from(stmt.subquery()))).scalar_one()
    stmt = (
        stmt.options(selectinload(Product.images), selectinload(Product.variants))
        .order_by(SORTS.get(sort, SORTS["newest"]), Product.id)
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    products = (await db.execute(stmt)).scalars().all()
    return ProductPage(items=[to_card(p) for p in products], total=total, page=page, page_size=page_size)


@router.get("/products/facets", response_model=Facets)
async def facets(db: DB, category: ListParam = None):
    base = select(Product).where(Product.is_active.is_(True))
    cats = _csv(category)
    if cats:
        base = base.where(Product.category.in_(cats))
    sub = base.subquery()

    async def counts(col_name: str) -> list[FacetValue]:
        col = getattr(sub.c, col_name)
        rows = (await db.execute(select(col, func.count()).group_by(col).order_by(col))).all()
        return [FacetValue(value=v, count=c) for v, c in rows if v]

    all_cats = (
        await db.execute(
            select(Product.category, func.count()).where(Product.is_active.is_(True)).group_by(Product.category)
        )
    ).all()
    pmin, pmax = (await db.execute(select(func.min(sub.c.price), func.max(sub.c.price)))).one()
    return Facets(
        category=[FacetValue(value=v, count=c) for v, c in all_cats],
        fabric=await counts("fabric"),
        craft=await counts("craft"),
        occasion=await counts("occasion"),
        color=await counts("color"),
        dispatch_type=await counts("dispatch_type"),
        price_min=pmin or 0,
        price_max=pmax or 0,
    )


@router.get("/products/{slug}", response_model=ProductDetail)
async def product_detail(slug: str, db: DB, cart_id: str | None = None):
    stmt = (
        select(Product)
        .options(selectinload(Product.images), selectinload(Product.variants))
        .where(Product.slug == slug, Product.is_active.is_(True))
    )
    p = (await db.execute(stmt)).scalar_one_or_none()
    if p is None:
        raise HTTPException(404, "Product not found")
    s = get_settings()
    card = to_card(p)
    variants = [
        VariantPublic(
            id=v.id,
            size=v.size,
            in_stock=v.stock > 0,
            low_stock=0 < v.stock <= 2,
            reserved=v.stock > 0 and inventory.is_lockable(p, v) and await inventory.held_by_other(v.id, cart_id),
        )
        for v in p.variants
    ]
    message = quote(f"Hi! I'd like to know more about {p.name} (SKU {p.sku}): {s.frontend_base_url}/p/{p.slug}")
    return ProductDetail(
        **card.model_dump(),
        description=p.description,
        wash_care=p.wash_care,
        fabric_notes=p.fabric_notes,
        alteration_notes=p.alteration_notes,
        dispatch_days=p.dispatch_days,
        supports_custom_fit=p.supports_custom_fit,
        collection=p.collection,
        images=[i for i in p.images],
        variants=variants,
        whatsapp_link=f"https://wa.me/{s.whatsapp_stylist_number}?text={message}",
    )


@router.get("/pincode/{pincode}")
async def pincode_check(pincode: str, db: DB):
    result = await shipping.check_serviceability(pincode)
    from app.models import CodRiskPincode

    if await db.get(CodRiskPincode, result["pincode"]):
        result["cod_available"] = False
    return result


@router.get("/store/fees")
async def customization_fees(db: DB):
    """Public add-on fees and shipping thresholds (paise) for display in the storefront."""
    from app.services import store_settings

    values = await store_settings.get_all(db)
    keys = (
        "fall_pico_fee",
        "blouse_unstitched_fee",
        "blouse_standard_fee",
        "blouse_custom_fee",
        "custom_fit_fee",
        "shipping_fee",
        "free_shipping_threshold",
        "cod_max_cart_value",
    )
    return {k: values[k] for k in keys}
