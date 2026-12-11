"""Admin-editable store settings with typed defaults. Amounts are in paise."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import StoreSetting

DEFAULTS: dict[str, int | bool] = {
    "fall_pico_fee": 15000,
    "blouse_unstitched_fee": 0,
    "blouse_standard_fee": 80000,
    "blouse_custom_fee": 120000,
    "custom_fit_fee": 50000,  # kurtis / lehengas / suits stitched to measurements
    "cod_enabled": True,
    "cod_max_cart_value": 2500000,
    "cod_fee": 0,
    "shipping_fee": 9900,
    "free_shipping_threshold": 199900,
    "consultation_start_hour": 11,
    "consultation_end_hour": 19,
    "consultation_days_ahead": 14,
}

DESCRIPTIONS: dict[str, str] = {
    "fall_pico_fee": "Fall & Pico finishing fee (paise)",
    "blouse_unstitched_fee": "Blouse: unstitched piece fee (paise)",
    "blouse_standard_fee": "Blouse: standard size stitching (paise)",
    "blouse_custom_fee": "Blouse: custom fit stitching (paise)",
    "custom_fit_fee": "Custom fit stitching for kurtis, lehengas and suits (paise)",
    "cod_enabled": "Cash on Delivery available at all",
    "cod_max_cart_value": "COD disabled above this cart value (paise)",
    "cod_fee": "COD handling fee (paise)",
    "shipping_fee": "Shipping fee below the free-shipping threshold (paise)",
    "free_shipping_threshold": "Free shipping at or above this subtotal (paise)",
    "consultation_start_hour": "Video consultation first slot hour (IST, 24h)",
    "consultation_end_hour": "Video consultation closing hour (IST, 24h)",
    "consultation_days_ahead": "How many days ahead shoppers can book",
}


def _coerce(key: str, raw: str) -> int | bool:
    default = DEFAULTS[key]
    if isinstance(default, bool):
        return raw.lower() in {"1", "true", "yes", "on"}
    return int(raw)


async def get_all(db: AsyncSession) -> dict[str, int | bool]:
    values = dict(DEFAULTS)
    rows = (await db.execute(select(StoreSetting))).scalars().all()
    for row in rows:
        if row.key in DEFAULTS:
            values[row.key] = _coerce(row.key, row.value)
    return values


async def update(db: AsyncSession, changes: dict[str, int | bool]) -> dict[str, int | bool]:
    for key, value in changes.items():
        if key not in DEFAULTS:
            raise KeyError(key)
        row = await db.get(StoreSetting, key)
        text = str(value).lower() if isinstance(value, bool) else str(int(value))
        if row is None:
            db.add(StoreSetting(key=key, value=text))
        else:
            row.value = text
    await db.commit()
    return await get_all(db)
