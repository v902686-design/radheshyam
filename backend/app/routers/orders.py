import secrets

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.models import Order, OrderStatus, Role, User
from app.schemas import OrderOut, OrderSummary
from app.security import DB, CurrentUser, OptionalUser
from app.services import orders, pdf

router = APIRouter(prefix="/api/orders", tags=["orders"])


def can_view(order: Order, user: User | None, token: str | None) -> bool:
    if user and (user.role == Role.ADMIN or order.user_id == user.id):
        return True
    return bool(token) and secrets.compare_digest(order.access_token, token)


@router.get("", response_model=list[OrderSummary])
async def my_orders(user: CurrentUser, db: DB):
    stmt = (
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.user_id == user.id)
        .order_by(Order.created_at.desc())
    )
    result = []
    for o in (await db.execute(stmt)).scalars().all():
        summary = OrderSummary.model_validate(o)
        summary.item_count = sum(i.quantity for i in o.items)
        result.append(summary)
    return result


@router.get("/{order_number}", response_model=OrderOut)
async def get_order(order_number: str, db: DB, user: OptionalUser, token: str | None = None):
    order = await orders.load_order(db, order_number=order_number)
    if order is None or not can_view(order, user, token):
        raise HTTPException(404, "Order not found")
    return order


@router.get("/{order_number}/invoice.pdf")
async def invoice(order_number: str, db: DB, user: OptionalUser, token: str | None = None):
    order = await orders.load_order(db, order_number=order_number)
    if order is None or not can_view(order, user, token):
        raise HTTPException(404, "Order not found")
    if order.invoice_number is None or order.status == OrderStatus.PENDING_PAYMENT:
        raise HTTPException(409, "The invoice is issued once the order is confirmed")
    data = pdf.render_invoice(order)
    filename = order.invoice_number.replace("/", "-") + ".pdf"
    return Response(data, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="{filename}"'})


@router.post("/{order_number}/payment")
async def resume_payment(order_number: str, db: DB, user: OptionalUser, token: str | None = None):
    """Returns Razorpay checkout details for an order still awaiting payment (e.g. window closed)."""
    from app.config import get_settings
    from app.services import payments

    order = await orders.load_order(db, order_number=order_number)
    if order is None or not can_view(order, user, token):
        raise HTTPException(404, "Order not found")
    if order.status != OrderStatus.PENDING_PAYMENT or order.payment_method != "PREPAID":
        raise HTTPException(409, "This order doesn't need payment")
    cfg = payments.public_config()
    return {
        "provider": "razorpay",
        "mock": cfg["mock"],
        "key_id": cfg["key_id"],
        "razorpay_order_id": order.razorpay_order_id,
        "amount": order.total,
        "currency": "INR",
        "name": get_settings().app_name,
        "prefill": {"name": order.customer_name, "contact": order.customer_phone, "email": order.customer_email},
    }
