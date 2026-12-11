"""Live video-shopping consultations in 15-minute slots (IST)."""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models import Consultation, ConsultationStatus, Product
from app.schemas import ConsultationIn, ConsultationOut
from app.security import DB, CurrentUser, OptionalUser
from app.services import notifications, otp, store_settings

router = APIRouter(prefix="/api/consultations", tags=["consultations"])
IST = ZoneInfo("Asia/Kolkata")
SLOT_MINUTES = 15
LANGUAGES = ["English", "Hindi", "Telugu", "Tamil", "Kannada", "Marathi", "Bengali", "Gujarati", "Malayalam"]


def slot_times(start_hour: int, end_hour: int) -> list[str]:
    times = []
    t = datetime(2000, 1, 1, start_hour, 0)
    end = datetime(2000, 1, 1, end_hour, 0)
    while t < end:
        times.append(t.strftime("%H:%M"))
        t += timedelta(minutes=SLOT_MINUTES)
    return times


@router.get("/slots")
async def available_slots(db: DB, day: date):
    settings = await store_settings.get_all(db)
    now = datetime.now(IST)
    if day < now.date() or day > now.date() + timedelta(days=int(settings["consultation_days_ahead"])):
        return {"date": day, "slots": [], "languages": LANGUAGES}
    taken = set(
        (
            await db.execute(
                select(Consultation.slot_time).where(
                    Consultation.slot_date == day, Consultation.active_marker == "1"
                )
            )
        ).scalars()
    )
    slots = []
    for t in slot_times(int(settings["consultation_start_hour"]), int(settings["consultation_end_hour"])):
        hh, mm = map(int, t.split(":"))
        start = datetime(day.year, day.month, day.day, hh, mm, tzinfo=IST)
        slots.append({"time": t, "available": t not in taken and start > now + timedelta(minutes=30)})
    return {"date": day, "slots": slots, "languages": LANGUAGES}


@router.post("", response_model=ConsultationOut, status_code=201)
async def book(body: ConsultationIn, db: DB, user: OptionalUser):
    settings = await store_settings.get_all(db)
    if body.slot_time not in slot_times(int(settings["consultation_start_hour"]), int(settings["consultation_end_hour"])):
        raise HTTPException(422, "Choose one of the offered time slots")
    hh, mm = map(int, body.slot_time.split(":"))
    start = datetime(body.slot_date.year, body.slot_date.month, body.slot_date.day, hh, mm, tzinfo=IST)
    now = datetime.now(IST)
    if start <= now + timedelta(minutes=30) or body.slot_date > now.date() + timedelta(
        days=int(settings["consultation_days_ahead"])
    ):
        raise HTTPException(422, "That slot is no longer bookable")
    if body.language not in LANGUAGES:
        raise HTTPException(422, "Choose a supported language")
    product_ids = []
    if body.product_ids:
        found = (await db.execute(select(Product.id).where(Product.id.in_(body.product_ids)))).scalars().all()
        product_ids = [p for p in body.product_ids if p in set(found)]
    phone = otp.normalise_phone(body.phone)
    booking = Consultation(
        user_id=user.id if user else None,
        name=body.name.strip(),
        phone=phone,
        slot_date=body.slot_date,
        slot_time=body.slot_time,
        language=body.language,
        channel=body.channel,
        product_ids=product_ids,
        notes=body.notes.strip(),
    )
    db.add(booking)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "Sorry, that slot was just booked. Please pick another.")
    await notifications.send_whatsapp_template(
        db,
        phone,
        "consultation_booked",
        [booking.name.split(" ")[0], start.strftime("%d %b %Y"), start.strftime("%I:%M %p IST"), booking.language],
    )
    await db.commit()
    return booking


@router.get("/mine", response_model=list[ConsultationOut])
async def my_bookings(user: CurrentUser, db: DB):
    stmt = select(Consultation).where(Consultation.user_id == user.id).order_by(Consultation.slot_date.desc())
    return (await db.execute(stmt)).scalars().all()


@router.post("/{booking_id}/cancel", response_model=ConsultationOut)
async def cancel_mine(booking_id: str, user: CurrentUser, db: DB):
    booking = await db.get(Consultation, booking_id)
    if booking is None or booking.user_id != user.id:
        raise HTTPException(404, "Booking not found")
    booking.status = ConsultationStatus.CANCELLED
    booking.active_marker = None
    await db.commit()
    return booking
