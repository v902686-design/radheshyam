"""Order numbering, status transitions, notifications, stock restoration and payment expiry."""

import logging
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.database import SessionLocal
from app.models import (
    ORDER_PIPELINE,
    Counter,
    Order,
    OrderEvent,
    OrderStatus,
    PaymentStatus,
    ProductVariant,
)
from app.services import notifications

log = logging.getLogger(__name__)
IST = ZoneInfo("Asia/Kolkata")

STATUS_LABELS = {
    OrderStatus.PENDING_PAYMENT: "Awaiting payment",
    OrderStatus.ORDER_PLACED: "Order placed",
    OrderStatus.FABRIC_ALLOCATED: "Fabric allocated",
    OrderStatus.STITCHING_IN_PROGRESS: "Stitching in progress",
    OrderStatus.QUALITY_CHECK: "Quality check",
    OrderStatus.DISPATCHED: "Dispatched",
    OrderStatus.DELIVERED: "Delivered",
    OrderStatus.CANCELLED: "Cancelled",
}


def financial_year(now: datetime | None = None) -> str:
    now = (now or datetime.now(IST)).astimezone(IST)
    start = now.year if now.month >= 4 else now.year - 1
    return f"{start % 100:02d}{(start + 1) % 100:02d}"


async def next_number(db: AsyncSession, name: str) -> int:
    row = await db.get(Counter, name, with_for_update=True)
    if row is None:
        row = Counter(name=name, value=0)
        db.add(row)
        await db.flush()
    row.value += 1
    await db.flush()
    return row.value


async def new_order_number(db: AsyncSession) -> str:
    fy = financial_year()
    n = await next_number(db, f"order-{fy}")
    return f"RS{fy}-{n:05d}"


async def new_invoice_number(db: AsyncSession) -> str:
    fy = financial_year()
    n = await next_number(db, f"invoice-{fy}")
    return f"INV/{fy}/{n:05d}"


def add_event(order: Order, status: str, note: str = "", actor: str = "system") -> None:
    order.events.append(OrderEvent(status=status, note=note, actor=actor))


async def load_order(db: AsyncSession, **filters) -> Order | None:
    stmt = select(Order).options(selectinload(Order.items), selectinload(Order.events)).filter_by(**filters)
    return (await db.execute(stmt)).scalar_one_or_none()


async def confirm_order(db: AsyncSession, order: Order, note: str) -> None:
    """Moves an order from pending payment to ORDER_PLACED, issues the invoice and notifies."""
    if order.status != OrderStatus.PENDING_PAYMENT:
        return
    order.status = OrderStatus.ORDER_PLACED
    if order.invoice_number is None:
        order.invoice_number = await new_invoice_number(db)
    add_event(order, OrderStatus.ORDER_PLACED, note)
    await notifications.send_whatsapp_template(
        db,
        order.customer_phone,
        "order_placed",
        [order.customer_name.split(" ")[0], order.order_number, f"Rs. {order.total / 100:,.2f}"],
        order_id=order.id,
    )


async def restore_stock(db: AsyncSession, order: Order) -> None:
    if order.stock_restored:
        return
    for it in order.items:
        if it.variant_id:
            await db.execute(
                update(ProductVariant)
                .where(ProductVariant.id == it.variant_id)
                .values(stock=ProductVariant.stock + it.quantity)
            )
    order.stock_restored = True


async def advance_status(db: AsyncSession, order: Order, new_status: str, note: str, actor: str) -> None:
    if new_status not in OrderStatus.__members__:
        raise HTTPException(422, "Unknown status")
    if order.status in (OrderStatus.CANCELLED, OrderStatus.DELIVERED):
        raise HTTPException(409, f"Order is already {order.status.lower()}")
    if order.status == OrderStatus.PENDING_PAYMENT and new_status != OrderStatus.CANCELLED:
        raise HTTPException(409, "Order is still awaiting payment")
    if new_status == OrderStatus.CANCELLED:
        order.status = OrderStatus.CANCELLED
        await restore_stock(db, order)
        add_event(order, new_status, note or "Order cancelled", actor)
        return
    current_idx = ORDER_PIPELINE.index(OrderStatus(order.status))
    new_idx = ORDER_PIPELINE.index(OrderStatus(new_status))
    if new_idx <= current_idx:
        raise HTTPException(409, "Orders can only move forward through the stages")
    order.status = new_status
    if new_status == OrderStatus.DELIVERED and order.payment_method == "COD":
        order.payment_status = PaymentStatus.PAID
    add_event(order, new_status, note, actor)
    first = order.customer_name.split(" ")[0]
    if new_status == OrderStatus.DISPATCHED:
        await notifications.send_whatsapp_template(
            db,
            order.customer_phone,
            "order_dispatched",
            [first, order.order_number, order.courier_name or "our courier partner", order.tracking_url or "-"],
            order_id=order.id,
        )
    else:
        await notifications.send_whatsapp_template(
            db,
            order.customer_phone,
            "order_status_update",
            [first, order.order_number, STATUS_LABELS[OrderStatus(new_status)], note or "-"],
            order_id=order.id,
        )


async def expire_unpaid_orders() -> int:
    """Cancels prepaid orders left unpaid past the window and returns their stock."""
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=get_settings().pending_payment_minutes)
    async with SessionLocal() as db:
        stmt = (
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.events))
            .where(Order.status == OrderStatus.PENDING_PAYMENT, Order.created_at < cutoff)
        )
        orders = (await db.execute(stmt)).scalars().all()
        for order in orders:
            order.status = OrderStatus.CANCELLED
            order.payment_status = PaymentStatus.FAILED
            await restore_stock(db, order)
            add_event(order, OrderStatus.CANCELLED, "Payment not completed in time")
        await db.commit()
        if orders:
            log.info("Expired %d unpaid orders", len(orders))
        return len(orders)
