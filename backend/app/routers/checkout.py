import json
import logging
import secrets
from datetime import date, timedelta

from fastapi import APIRouter, Header, HTTPException, Request
from sqlalchemy import update

from app.config import get_settings
from app.kv import get_kv
from app.models import (
    ImageKind,
    Order,
    OrderItem,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
    ProductVariant,
)
from app.routers.cart import build_cart_view, load_cart
from app.schemas import CheckoutIn, CheckoutOut, CodOtpVerifyIn, MockPaymentIn, OrderOut, OtpSendIn, PaymentVerifyIn
from app.security import DB, OptionalUser
from app.services import inventory, orders, otp, payments, pricing, shipping, store_settings

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["checkout"])
COD_TOKEN_TTL = 15 * 60
TAILORING_BUFFER_DAYS = 5


@router.get("/payments/config")
async def payment_config():
    return payments.public_config()


@router.post("/checkout/cod/otp/send")
async def cod_send_otp(body: OtpSendIn, db: DB):
    return await otp.send_otp(db, "cod", body.phone)


@router.post("/checkout/cod/otp/verify")
async def cod_verify_otp(body: CodOtpVerifyIn):
    phone = await otp.verify_otp("cod", body.phone, body.code)
    token = secrets.token_urlsafe(24)
    await get_kv().set(f"cod-token:{token}", phone, ttl=COD_TOKEN_TTL)
    return {"cod_token": token, "phone": phone, "expires_in": COD_TOKEN_TTL}


@router.post("/checkout", response_model=CheckoutOut)
async def place_order(body: CheckoutIn, db: DB, user: OptionalUser):
    s = get_settings()
    settings = await store_settings.get_all(db)
    addr = body.address
    phone = otp.normalise_phone(addr.phone)
    pincode = shipping.validate_pincode(addr.pincode)

    cart = await load_cart(db, body.cart_id)
    if not cart.items:
        raise HTTPException(422, "Your bag is empty")
    view = await build_cart_view(
        db, cart, state=addr.state, pincode=pincode, payment_method=body.payment_method
    )
    unavailable = [l.product.name for l in view.items if not l.available]
    if unavailable:
        raise HTTPException(409, f"Please remove unavailable items: {', '.join(unavailable)}")

    service = await shipping.check_serviceability(pincode, cod=body.payment_method == PaymentMethod.COD)
    if not service["serviceable"]:
        raise HTTPException(422, "Sorry, we can't deliver to this PIN code yet.")

    # Re-confirm single-piece locks belong to this cart.
    for item in cart.items:
        if inventory.is_lockable(item.product, item.variant):
            await inventory.acquire(item.variant_id, cart.id)

    if body.payment_method == PaymentMethod.COD:
        if not view.cod["available"]:
            raise HTTPException(422, " ".join(view.cod["reasons"]))
        if not service.get("cod_available", True):
            raise HTTPException(422, "Cash on Delivery isn't available for this PIN code.")
        kv = get_kv()
        verified_phone = await kv.get(f"cod-token:{body.cod_token}") if body.cod_token else None
        if verified_phone != phone:
            raise HTTPException(403, "Please verify the delivery phone number with the OTP to use Cash on Delivery.")
        await kv.delete(f"cod-token:{body.cod_token}")

    totals = pricing.compute_totals(
        [
            (i.product, i.quantity, pricing.normalise_customization(i.product, i.customization, settings)[1])
            for i in cart.items
        ],
        settings=settings,
        ship_state=addr.state,
        business_state=s.business_state,
        payment_method=body.payment_method,
    )

    # Decrement stock atomically; any shortfall aborts the whole order.
    for item in cart.items:
        result = await db.execute(
            update(ProductVariant)
            .where(ProductVariant.id == item.variant_id, ProductVariant.stock >= item.quantity)
            .values(stock=ProductVariant.stock - item.quantity)
        )
        if result.rowcount != 1:
            await db.rollback()
            raise HTTPException(409, f"{item.product.name} just sold out in that size.")

    dispatch_days = 0
    order_items = []
    for item, pl in zip(cart.items, totals.lines):
        product = item.product
        extra = TAILORING_BUFFER_DAYS if pricing.needs_tailoring(item.customization) else 0
        dispatch_days = max(dispatch_days, product.dispatch_days + extra)
        image = next((i.url for i in product.images if i.kind != ImageKind.RAW), product.images[0].url if product.images else "")
        order_items.append(
            OrderItem(
                product_id=product.id,
                variant_id=item.variant_id,
                product_name=product.name,
                sku=product.sku,
                size=item.variant.size,
                image_url=image,
                hsn_code=product.hsn_code,
                quantity=item.quantity,
                unit_price=pl.unit_price,
                addon_unit_price=pl.addon_unit_price,
                customization=item.customization,
                gst_rate=pl.gst_rate,
                taxable_value=pl.taxable_value,
                tax_amount=pl.tax_amount,
                line_total=pl.line_total,
            )
        )

    order = Order(
        order_number=await orders.new_order_number(db),
        user_id=user.id if user else cart.user_id,
        access_token=secrets.token_urlsafe(24),
        customer_name=addr.full_name.strip(),
        customer_phone=phone,
        customer_email=(addr.email or (user.email if user else "") or "").lower(),
        ship_line1=addr.line1.strip(),
        ship_line2=addr.line2.strip(),
        ship_city=addr.city.strip(),
        ship_state=addr.state.strip(),
        ship_pincode=pincode,
        payment_method=body.payment_method,
        payment_status=PaymentStatus.COD_PENDING if body.payment_method == PaymentMethod.COD else PaymentStatus.PENDING,
        status=OrderStatus.PENDING_PAYMENT,
        subtotal=totals.subtotal,
        shipping_fee=totals.shipping_fee,
        cod_fee=totals.cod_fee,
        taxable_value=totals.taxable_value,
        cgst=totals.cgst,
        sgst=totals.sgst,
        igst=totals.igst,
        total=totals.total,
        is_intra_state=totals.is_intra_state,
        expected_dispatch_date=date.today() + timedelta(days=dispatch_days),
        items=order_items,
        events=[],
    )
    db.add(order)
    await db.flush()

    payment = None
    if body.payment_method == PaymentMethod.COD:
        await orders.confirm_order(db, order, "Cash on Delivery order confirmed (phone verified by OTP)")
    else:
        orders.add_event(order, OrderStatus.PENDING_PAYMENT, "Awaiting online payment")
        rp = await payments.create_order(order.total, order.order_number, {"order_number": order.order_number})
        order.razorpay_order_id = rp["id"]
        cfg = payments.public_config()
        payment = {
            "provider": "razorpay",
            "mock": rp.get("mock", False),
            "key_id": cfg["key_id"],
            "razorpay_order_id": rp["id"],
            "amount": order.total,
            "currency": "INR",
            "name": s.app_name,
            "prefill": {"name": order.customer_name, "contact": phone, "email": order.customer_email},
        }

    for item in list(cart.items):
        await inventory.release(item.variant_id, cart.id)
        await db.delete(item)
    await db.commit()

    loaded = await orders.load_order(db, id=order.id)
    return CheckoutOut(order=OrderOut.model_validate(loaded), payment=payment)


async def _mark_paid(db, order: Order, payment_id: str, note: str) -> None:
    if order.payment_status == PaymentStatus.PAID:
        return
    if order.status == OrderStatus.CANCELLED:
        # Paid after expiry: keep the record and flag for manual refund or re-allocation.
        order.payment_status = PaymentStatus.PAID
        order.razorpay_payment_id = payment_id
        orders.add_event(order, OrderStatus.CANCELLED, "Payment received after the order expired. Refund or re-allocate manually.")
        return
    order.payment_status = PaymentStatus.PAID
    order.razorpay_payment_id = payment_id
    await orders.confirm_order(db, order, note)


@router.post("/payments/verify", response_model=OrderOut)
async def verify_payment(body: PaymentVerifyIn, db: DB):
    order = await orders.load_order(db, order_number=body.order_number)
    if order is None or order.razorpay_order_id != body.razorpay_order_id:
        raise HTTPException(404, "Order not found")
    if not payments.verify_checkout_signature(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature):
        raise HTTPException(400, "Payment signature could not be verified")
    await _mark_paid(db, order, body.razorpay_payment_id, "Online payment received")
    await db.commit()
    return await orders.load_order(db, id=order.id)


@router.post("/payments/mock-confirm", response_model=OrderOut)
async def mock_confirm(body: MockPaymentIn, db: DB):
    s = get_settings()
    if s.razorpay_enabled or s.is_production:
        raise HTTPException(404, "Not available")
    order = await orders.load_order(db, order_number=body.order_number)
    if order is None or not secrets.compare_digest(order.access_token, body.access_token):
        raise HTTPException(404, "Order not found")
    if body.succeed:
        await _mark_paid(db, order, f"pay_mock_{secrets.token_hex(6)}", "Online payment received (sandbox)")
    else:
        orders.add_event(order, OrderStatus.PENDING_PAYMENT, "Payment attempt failed (sandbox)")
    await db.commit()
    return await orders.load_order(db, id=order.id)


@router.post("/webhooks/razorpay")
async def razorpay_webhook(request: Request, db: DB, x_razorpay_signature: str = Header(default="")):
    raw = await request.body()
    if not payments.verify_webhook_signature(raw, x_razorpay_signature):
        raise HTTPException(400, "Invalid signature")
    event = json.loads(raw)
    name = event.get("event", "")
    payload = event.get("payload", {})
    payment = (payload.get("payment") or {}).get("entity") or {}
    rp_order_id = payment.get("order_id") or ((payload.get("order") or {}).get("entity") or {}).get("id")
    if not rp_order_id:
        return {"ok": True}
    order = await orders.load_order(db, razorpay_order_id=rp_order_id)
    if order is None:
        return {"ok": True}
    if name in ("payment.captured", "order.paid"):
        await _mark_paid(db, order, payment.get("id", ""), "Online payment captured (webhook)")
    elif name == "payment.failed":
        orders.add_event(order, order.status, f"Payment failed: {payment.get('error_description', '')}")
    await db.commit()
    return {"ok": True}


SHIPROCKET_DELIVERED = {"DELIVERED"}


@router.post("/webhooks/shiprocket")
async def shiprocket_webhook(request: Request, db: DB, x_api_key: str = Header(default="")):
    token = get_settings().shiprocket_webhook_token
    if not token or not secrets.compare_digest(token, x_api_key):
        raise HTTPException(401, "Unauthorised")
    data = await request.json()
    awb = str(data.get("awb") or "")
    status_text = str(data.get("current_status") or "").upper()
    if not awb:
        return {"ok": True}
    order = await orders.load_order(db, awb_code=awb)
    if order is None:
        return {"ok": True}
    if status_text in SHIPROCKET_DELIVERED and order.status == OrderStatus.DISPATCHED:
        await orders.advance_status(db, order, OrderStatus.DELIVERED, "Delivered by courier", "courier")
    elif order.status not in (OrderStatus.DELIVERED, OrderStatus.CANCELLED):
        orders.add_event(order, order.status, f"Courier update: {status_text.title()}", "courier")
    await db.commit()
    return {"ok": True}
