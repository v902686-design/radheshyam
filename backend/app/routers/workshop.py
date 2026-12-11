"""Master tailor workshop view: garment, customisation and measurements only.
Customer contact details, addresses and all amounts are excluded by construction."""

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.models import Order, OrderStatus, Product
from app.security import DB, WorkshopUser
from app.services import orders, pdf, pricing

router = APIRouter(prefix="/api/workshop", tags=["workshop"])
WORKSHOP_STAGES = [
    OrderStatus.ORDER_PLACED,
    OrderStatus.FABRIC_ALLOCATED,
    OrderStatus.STITCHING_IN_PROGRESS,
    OrderStatus.QUALITY_CHECK,
]


class JobItem(BaseModel):
    product_name: str
    sku: str
    size: str
    quantity: int
    image_url: str
    customization: dict


class Job(BaseModel):
    order_number: str
    status: str
    customer_ref: str
    expected_dispatch_date: str | None
    items: list[JobItem]


@router.get("/jobs", response_model=list[Job])
async def jobs(_: WorkshopUser, db: DB):
    stmt = (
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.status.in_(WORKSHOP_STAGES))
        .order_by(Order.expected_dispatch_date, Order.created_at)
    )
    out = []
    for o in (await db.execute(stmt)).scalars().all():
        items = [i for i in o.items if pricing.needs_tailoring(i.customization or {})]
        if not items:
            continue
        out.append(
            Job(
                order_number=o.order_number,
                status=o.status,
                customer_ref=o.customer_name.split(" ")[0],
                expected_dispatch_date=o.expected_dispatch_date.isoformat() if o.expected_dispatch_date else None,
                items=[
                    JobItem(
                        product_name=i.product_name,
                        sku=i.sku,
                        size=i.size,
                        quantity=i.quantity,
                        image_url=i.image_url,
                        customization=i.customization or {},
                    )
                    for i in items
                ],
            )
        )
    return out


@router.get("/jobs/{order_number}/job-sheet.pdf")
async def job_sheet(order_number: str, _: WorkshopUser, db: DB):
    order = await orders.load_order(db, order_number=order_number)
    if order is None:
        raise HTTPException(404, "Order not found")
    fabric_notes = {}
    for it in order.items:
        if it.product_id and it.product_id not in fabric_notes:
            p = await db.get(Product, it.product_id)
            if p:
                fabric_notes[p.id] = " ".join(x for x in (p.fabric_notes, p.alteration_notes) if x)
    data = pdf.render_job_sheet(order, fabric_notes)
    return Response(
        data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="job-sheet-{order.order_number}.pdf"'},
    )
