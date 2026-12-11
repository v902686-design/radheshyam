import re
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.models import (
    CodRiskPincode,
    Consultation,
    ConsultationStatus,
    ImageKind,
    NotificationLog,
    Order,
    OrderStatus,
    PaymentStatus,
    Product,
    ProductImage,
    ProductVariant,
)
from app.schemas import (
    AdminProductOut,
    CodPincodeIn,
    CodPincodeOut,
    ConsultationOut,
    ConsultationUpdateIn,
    ImageOut,
    ImageUpdateIn,
    NotificationOut,
    OrderOut,
    OrderSummary,
    ProductIn,
    SettingsUpdateIn,
    StatusUpdateIn,
)
from app.security import DB, AdminUser
from app.services import orders, pdf, pricing, shipping, store_settings
from app.services.storage import get_storage, read_image_upload

router = APIRouter(prefix="/api/admin", tags=["admin"])
IST = ZoneInfo("Asia/Kolkata")


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:140]


# ----------------------------------------------------------------- dashboard
@router.get("/dashboard")
async def dashboard(_: AdminUser, db: DB):
    now = datetime.now(timezone.utc)
    since = now - timedelta(days=30)
    today_ist = datetime.now(IST).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)
    live = Order.status.notin_([OrderStatus.CANCELLED, OrderStatus.PENDING_PAYMENT])
    revenue_30 = (
        await db.execute(select(func.coalesce(func.sum(Order.total), 0)).where(live, Order.created_at >= since))
    ).scalar_one()
    orders_30 = (await db.execute(select(func.count()).where(live, Order.created_at >= since))).scalar_one()
    orders_today = (await db.execute(select(func.count()).where(live, Order.created_at >= today_ist))).scalar_one()
    by_status = dict(
        (await db.execute(select(Order.status, func.count()).group_by(Order.status))).all()
    )
    cod_share = (
        await db.execute(
            select(func.count()).where(live, Order.created_at >= since, Order.payment_method == "COD")
        )
    ).scalar_one()
    low_stock = (
        await db.execute(
            select(Product.name, Product.sku, ProductVariant.size, ProductVariant.stock)
            .join(ProductVariant)
            .where(Product.is_active.is_(True), ProductVariant.stock <= 1)
            .order_by(ProductVariant.stock, Product.name)
            .limit(12)
        )
    ).all()
    upcoming = (
        await db.execute(
            select(func.count()).where(
                Consultation.active_marker == "1", Consultation.slot_date >= datetime.now(IST).date()
            )
        )
    ).scalar_one()
    daily_rows = (
        await db.execute(
            select(Order.created_at, Order.total).where(live, Order.created_at >= now - timedelta(days=14))
        )
    ).all()
    daily: dict[str, int] = {}
    for i in range(14):
        d = (datetime.now(IST) - timedelta(days=13 - i)).date().isoformat()
        daily[d] = 0
    for created, total in daily_rows:
        created = created if created.tzinfo else created.replace(tzinfo=timezone.utc)
        key = created.astimezone(IST).date().isoformat()
        if key in daily:
            daily[key] += total
    return {
        "revenue_30d": revenue_30,
        "orders_30d": orders_30,
        "orders_today": orders_today,
        "average_order_value": revenue_30 // orders_30 if orders_30 else 0,
        "cod_share_30d": round(cod_share / orders_30 * 100) if orders_30 else 0,
        "orders_by_status": by_status,
        "in_workshop": sum(
            by_status.get(s, 0)
            for s in (OrderStatus.ORDER_PLACED, OrderStatus.FABRIC_ALLOCATED, OrderStatus.STITCHING_IN_PROGRESS, OrderStatus.QUALITY_CHECK)
        ),
        "upcoming_consultations": upcoming,
        "low_stock": [{"name": n, "sku": s, "size": z, "stock": st} for n, s, z, st in low_stock],
        "daily_revenue": [{"date": d, "total": t} for d, t in daily.items()],
    }


# ----------------------------------------------------------------- products
async def _load_product(db, product_id: str) -> Product:
    stmt = (
        select(Product)
        .options(selectinload(Product.images), selectinload(Product.variants))
        .where(Product.id == product_id)
    )
    p = (await db.execute(stmt)).scalar_one_or_none()
    if p is None:
        raise HTTPException(404, "Product not found")
    return p


@router.get("/products", response_model=list[AdminProductOut])
async def admin_products(_: AdminUser, db: DB, q: str | None = None, category: str | None = None):
    stmt = select(Product).options(selectinload(Product.images), selectinload(Product.variants))
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Product.name.ilike(like), Product.sku.ilike(like)))
    if category:
        stmt = stmt.where(Product.category == category)
    return (await db.execute(stmt.order_by(Product.created_at.desc()))).scalars().all()


@router.get("/products/{product_id}", response_model=AdminProductOut)
async def admin_product(product_id: str, _: AdminUser, db: DB):
    return await _load_product(db, product_id)


def _check_variants(body: ProductIn) -> None:
    sizes = [v.size.upper() for v in body.variants]
    if len(set(sizes)) != len(sizes):
        raise HTTPException(422, "Each size can only be listed once")
    if body.is_one_of_one and (len(body.variants) != 1 or body.variants[0].stock > 1):
        raise HTTPException(422, "A one-of-one piece has a single size with stock 0 or 1")


@router.post("/products", response_model=AdminProductOut, status_code=201)
async def create_product(body: ProductIn, _: AdminUser, db: DB):
    _check_variants(body)
    if (await db.execute(select(Product).where(Product.sku == body.sku))).scalar_one_or_none():
        raise HTTPException(409, "SKU already exists")
    base = slugify(body.name) or slugify(body.sku)
    slug, n = base, 1
    while (await db.execute(select(Product.id).where(Product.slug == slug))).scalar_one_or_none():
        n += 1
        slug = f"{base}-{n}"
    data = body.model_dump(exclude={"variants"})
    product = Product(slug=slug, **data)
    product.variants = [
        ProductVariant(size=v.size.upper(), stock=v.stock, sort_order=i) for i, v in enumerate(body.variants)
    ]
    db.add(product)
    await db.commit()
    return await _load_product(db, product.id)


@router.put("/products/{product_id}", response_model=AdminProductOut)
async def update_product(product_id: str, body: ProductIn, _: AdminUser, db: DB):
    _check_variants(body)
    product = await _load_product(db, product_id)
    clash = (await db.execute(select(Product.id).where(Product.sku == body.sku, Product.id != product_id))).scalar_one_or_none()
    if clash:
        raise HTTPException(409, "SKU already exists")
    for k, v in body.model_dump(exclude={"variants"}).items():
        setattr(product, k, v)
    existing = {v.id: v for v in product.variants}
    keep = []
    for i, v in enumerate(body.variants):
        if v.id and v.id in existing:
            row = existing[v.id]
            row.size, row.stock, row.sort_order = v.size.upper(), v.stock, i
        else:
            row = ProductVariant(size=v.size.upper(), stock=v.stock, sort_order=i)
        keep.append(row)
    product.variants = keep
    await db.commit()
    db.expire_all()
    return await _load_product(db, product_id)


@router.delete("/products/{product_id}", status_code=204)
async def archive_product(product_id: str, _: AdminUser, db: DB):
    product = await _load_product(db, product_id)
    product.is_active = False
    await db.commit()


@router.post("/products/{product_id}/images", response_model=ImageOut, status_code=201)
async def upload_image(
    product_id: str,
    _: AdminUser,
    db: DB,
    file: UploadFile = File(...),
    kind: ImageKind = Form(ImageKind.LOOKBOOK),
    alt: str = Form(""),
):
    product = await _load_product(db, product_id)
    data, ext = await read_image_upload(file)
    url = get_storage().save(data, f"products/{product.id}", ext)
    image = ProductImage(
        url=url, kind=kind, alt=alt or product.name, sort_order=len(product.images), is_ai_generated=False
    )
    product.images.append(image)
    await db.commit()
    return image


@router.patch("/images/{image_id}", response_model=ImageOut)
async def update_image(image_id: str, body: ImageUpdateIn, _: AdminUser, db: DB):
    image = await db.get(ProductImage, image_id)
    if image is None:
        raise HTTPException(404, "Image not found")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(image, k, v)
    await db.commit()
    return image


@router.delete("/images/{image_id}", status_code=204)
async def delete_image(image_id: str, _: AdminUser, db: DB):
    image = await db.get(ProductImage, image_id)
    if image is None:
        raise HTTPException(404, "Image not found")
    await db.delete(image)
    await db.commit()


# ----------------------------------------------------------------- orders
@router.get("/orders", response_model=list[OrderSummary])
async def admin_orders(
    _: AdminUser, db: DB, status: str | None = None, q: str | None = None, limit: int = 100
):
    stmt = select(Order).options(selectinload(Order.items)).order_by(Order.created_at.desc()).limit(min(limit, 500))
    if status:
        stmt = stmt.where(Order.status == status)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Order.order_number.ilike(like), Order.customer_name.ilike(like), Order.customer_phone.ilike(like)))
    out = []
    for o in (await db.execute(stmt)).scalars().all():
        s = OrderSummary.model_validate(o)
        s.item_count = sum(i.quantity for i in o.items)
        s.needs_tailoring = any(pricing.needs_tailoring(i.customization or {}) for i in o.items)
        out.append(s)
    return out


@router.get("/orders/{order_number}", response_model=OrderOut)
async def admin_order(order_number: str, _: AdminUser, db: DB):
    order = await orders.load_order(db, order_number=order_number)
    if order is None:
        raise HTTPException(404, "Order not found")
    return order


@router.post("/orders/{order_number}/status", response_model=OrderOut)
async def set_status(order_number: str, body: StatusUpdateIn, admin: AdminUser, db: DB):
    order = await orders.load_order(db, order_number=order_number)
    if order is None:
        raise HTTPException(404, "Order not found")
    if body.status == OrderStatus.DISPATCHED and not order.awb_code:
        raise HTTPException(409, "Create the shipment first so the customer gets a tracking link")
    await orders.advance_status(db, order, body.status, body.note.strip(), admin.email or admin.id)
    await db.commit()
    return await orders.load_order(db, id=order.id)


@router.post("/orders/{order_number}/ship", response_model=OrderOut)
async def ship(order_number: str, admin: AdminUser, db: DB):
    order = await orders.load_order(db, order_number=order_number)
    if order is None:
        raise HTTPException(404, "Order not found")
    if order.status != OrderStatus.QUALITY_CHECK and order.status != OrderStatus.ORDER_PLACED:
        raise HTTPException(409, "Ship after quality check (or straight from 'Order placed' for ready-to-ship pieces)")
    if order.awb_code:
        raise HTTPException(409, "Shipment already created")
    weight = 0
    for it in order.items:
        product = await db.get(Product, it.product_id) if it.product_id else None
        weight += (product.weight_grams if product else 800) * it.quantity
    result = await shipping.create_shipment(order, weight)
    order.courier_name = result["courier"]
    order.awb_code = result["awb"]
    order.tracking_url = result["tracking_url"]
    order.shiprocket_order_id = result["shiprocket_order_id"]
    await orders.advance_status(
        db, order, OrderStatus.DISPATCHED, f"Shipped with {order.courier_name}, AWB {order.awb_code}", admin.email or admin.id
    )
    await db.commit()
    return await orders.load_order(db, id=order.id)


@router.get("/orders/{order_number}/invoice.pdf")
async def admin_invoice(order_number: str, _: AdminUser, db: DB):
    order = await orders.load_order(db, order_number=order_number)
    if order is None or order.invoice_number is None:
        raise HTTPException(404, "Invoice not available")
    return Response(pdf.render_invoice(order), media_type="application/pdf")


# ----------------------------------------------------------------- COD risk + settings
@router.get("/cod-pincodes", response_model=list[CodPincodeOut])
async def list_cod_pincodes(_: AdminUser, db: DB):
    return (await db.execute(select(CodRiskPincode).order_by(CodRiskPincode.pincode))).scalars().all()


@router.post("/cod-pincodes", response_model=CodPincodeOut, status_code=201)
async def add_cod_pincode(body: CodPincodeIn, _: AdminUser, db: DB):
    pincode = shipping.validate_pincode(body.pincode)
    row = await db.get(CodRiskPincode, pincode)
    if row is None:
        row = CodRiskPincode(pincode=pincode, reason=body.reason.strip() or "High RTO")
        db.add(row)
    else:
        row.reason = body.reason.strip() or row.reason
    await db.commit()
    return row


@router.delete("/cod-pincodes/{pincode}", status_code=204)
async def remove_cod_pincode(pincode: str, _: AdminUser, db: DB):
    row = await db.get(CodRiskPincode, pincode)
    if row:
        await db.delete(row)
        await db.commit()


@router.get("/settings")
async def get_settings_values(_: AdminUser, db: DB):
    return {"values": await store_settings.get_all(db), "descriptions": store_settings.DESCRIPTIONS}


@router.put("/settings")
async def put_settings(body: SettingsUpdateIn, _: AdminUser, db: DB):
    try:
        values = await store_settings.update(db, body.values)
    except KeyError as exc:
        raise HTTPException(422, f"Unknown setting {exc}")
    return {"values": values, "descriptions": store_settings.DESCRIPTIONS}


# ----------------------------------------------------------------- consultations
@router.get("/consultations", response_model=list[ConsultationOut])
async def admin_consultations(_: AdminUser, db: DB, include_past: bool = False):
    stmt = select(Consultation).order_by(Consultation.slot_date, Consultation.slot_time)
    if not include_past:
        stmt = stmt.where(Consultation.slot_date >= datetime.now(IST).date())
    return (await db.execute(stmt)).scalars().all()


@router.patch("/consultations/{booking_id}", response_model=ConsultationOut)
async def update_consultation(booking_id: str, body: ConsultationUpdateIn, _: AdminUser, db: DB):
    booking = await db.get(Consultation, booking_id)
    if booking is None:
        raise HTTPException(404, "Booking not found")
    if body.status:
        if body.status not in ConsultationStatus.__members__:
            raise HTTPException(422, "Unknown status")
        booking.status = body.status
        booking.active_marker = None if body.status == ConsultationStatus.CANCELLED else "1"
    if body.meeting_link is not None:
        booking.meeting_link = body.meeting_link.strip()
    await db.commit()
    return booking


@router.get("/notifications", response_model=list[NotificationOut])
async def notifications_log(_: AdminUser, db: DB, limit: int = 100):
    stmt = select(NotificationLog).order_by(NotificationLog.created_at.desc()).limit(min(limit, 500))
    return (await db.execute(stmt)).scalars().all()


# Payment status values for the admin UI filters.
@router.get("/meta")
async def meta(_: AdminUser):
    return {
        "order_statuses": [s.value for s in OrderStatus],
        "payment_statuses": [s.value for s in PaymentStatus],
    }
