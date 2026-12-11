from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.models import Cart, CartItem, CodRiskPincode, Product, ProductVariant
from app.schemas import CartItemIn, CartItemUpdate, CartLine, CartOut, QuoteIn
from app.security import DB, OptionalUser
from app.services import inventory, pricing, store_settings
from app.routers.catalog import to_card

router = APIRouter(prefix="/api/cart", tags=["cart"])


async def load_cart(db: AsyncSession, cart_id: str) -> Cart:
    stmt = (
        select(Cart)
        .options(
            selectinload(Cart.items).selectinload(CartItem.product).selectinload(Product.images),
            selectinload(Cart.items).selectinload(CartItem.product).selectinload(Product.variants),
            selectinload(Cart.items).selectinload(CartItem.variant),
        )
        .where(Cart.id == cart_id)
    )
    cart = (await db.execute(stmt)).scalar_one_or_none()
    if cart is None:
        raise HTTPException(404, "Cart not found")
    return cart


async def cod_eligibility(db: AsyncSession, settings: dict, total: int, pincode: str | None) -> dict:
    reasons = []
    if not settings["cod_enabled"]:
        reasons.append("Cash on Delivery is currently unavailable.")
    if total > int(settings["cod_max_cart_value"]):
        reasons.append(
            f"Cash on Delivery is available for orders up to Rs. {int(settings['cod_max_cart_value']) / 100:,.0f}."
        )
    if pincode and await db.get(CodRiskPincode, pincode):
        reasons.append("Cash on Delivery isn't available for this PIN code. Prepaid orders ship as usual.")
    return {"available": not reasons, "reasons": reasons, "otp_required": True}


async def build_cart_view(
    db: AsyncSession,
    cart: Cart,
    *,
    state: str | None = None,
    pincode: str | None = None,
    payment_method: str | None = None,
) -> CartOut:
    s = get_settings()
    settings = await store_settings.get_all(db)
    lines: list[CartLine] = []
    priced_inputs = []
    for item in cart.items:
        product, variant = item.product, item.variant
        _, addon = pricing.normalise_customization(product, item.customization, settings)
        available = product.is_active and variant.stock >= item.quantity
        reserved = None
        if inventory.is_lockable(product, variant):
            reserved = await inventory.holder_ttl(variant.id, cart.id)
            if reserved is None and await inventory.held_by_other(variant.id, cart.id):
                available = False
        pl = pricing.price_line(product, item.quantity, addon)
        if available:
            priced_inputs.append((product, item.quantity, addon))
        lines.append(
            CartLine(
                id=item.id,
                product=to_card(product),
                variant_id=variant.id,
                size=variant.size,
                quantity=item.quantity,
                customization=item.customization,
                unit_price=product.price,
                addon_unit_price=addon,
                line_total=pl.line_total,
                gst_rate=pl.gst_rate,
                reserved_seconds=reserved,
                available=available,
            )
        )
    totals = pricing.compute_totals(
        priced_inputs,
        settings=settings,
        ship_state=state,
        business_state=s.business_state,
        payment_method=payment_method,
    )
    cod = await cod_eligibility(db, settings, totals.subtotal, pincode)
    return CartOut(id=cart.id, items=lines, totals=totals.as_dict(), cod=cod)


@router.post("", response_model=CartOut, status_code=201)
async def create_cart(db: DB, user: OptionalUser):
    cart = Cart(user_id=user.id if user else None)
    db.add(cart)
    await db.commit()
    return await build_cart_view(db, await load_cart(db, cart.id))


@router.get("/{cart_id}", response_model=CartOut)
async def get_cart(cart_id: str, db: DB, user: OptionalUser):
    cart = await load_cart(db, cart_id)
    if user and cart.user_id is None:
        cart.user_id = user.id
        await db.commit()
    return await build_cart_view(db, cart)


@router.post("/quote", response_model=CartOut)
async def quote(body: QuoteIn, db: DB):
    cart = await load_cart(db, body.cart_id)
    return await build_cart_view(
        db, cart, state=body.state, pincode=body.pincode, payment_method=body.payment_method
    )


@router.post("/{cart_id}/items", response_model=CartOut)
async def add_item(cart_id: str, body: CartItemIn, db: DB):
    cart = await load_cart(db, cart_id)
    product = await db.get(Product, body.product_id)
    variant = await db.get(ProductVariant, body.variant_id)
    if product is None or not product.is_active or variant is None or variant.product_id != product.id:
        raise HTTPException(404, "Product not found")
    settings = await store_settings.get_all(db)
    customization, _ = pricing.normalise_customization(product, body.customization, settings)

    existing = next(
        (i for i in cart.items if i.variant_id == variant.id and i.customization == customization), None
    )
    quantity = body.quantity + (existing.quantity if existing else 0)
    lockable = inventory.is_lockable(product, variant)
    if lockable and quantity > 1:
        raise HTTPException(409, "This is a one-of-a-kind piece; only one is available.")
    if variant.stock < quantity:
        raise HTTPException(409, "Sorry, that size is out of stock." if variant.stock == 0 else f"Only {variant.stock} left.")
    if lockable:
        await inventory.acquire(variant.id, cart.id)

    if existing:
        existing.quantity = quantity
    else:
        cart.items.append(
            CartItem(product_id=product.id, variant_id=variant.id, quantity=body.quantity, customization=customization)
        )
    await db.commit()
    db.expire_all()
    return await build_cart_view(db, await load_cart(db, cart_id))


@router.patch("/{cart_id}/items/{item_id}", response_model=CartOut)
async def update_item(cart_id: str, item_id: str, body: CartItemUpdate, db: DB):
    cart = await load_cart(db, cart_id)
    item = next((i for i in cart.items if i.id == item_id), None)
    if item is None:
        raise HTTPException(404, "Item not found")
    if inventory.is_lockable(item.product, item.variant) and body.quantity > 1:
        raise HTTPException(409, "This is a one-of-a-kind piece; only one is available.")
    if item.variant.stock < body.quantity:
        raise HTTPException(409, f"Only {item.variant.stock} left.")
    item.quantity = body.quantity
    await db.commit()
    return await build_cart_view(db, await load_cart(db, cart_id))


@router.delete("/{cart_id}/items/{item_id}", response_model=CartOut)
async def remove_item(cart_id: str, item_id: str, db: DB):
    cart = await load_cart(db, cart_id)
    item = next((i for i in cart.items if i.id == item_id), None)
    if item is None:
        raise HTTPException(404, "Item not found")
    await inventory.release(item.variant_id, cart.id)
    await db.delete(item)
    await db.commit()
    db.expire_all()
    return await build_cart_view(db, await load_cart(db, cart_id))
