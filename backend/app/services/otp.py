"""Phone OTPs for login and COD verification, stored hashed in the KV store with attempt limits.

Delivery: WhatsApp authentication template when WhatsApp is configured, otherwise the OTP is
logged (and, in development, returned to the client so the flow can be tested end to end).
"""

import hashlib
import hmac
import logging
import re
import secrets

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.kv import get_kv
from app.services import notifications

log = logging.getLogger(__name__)
PHONE_RE = re.compile(r"^(?:\+?91|0)?[6-9]\d{9}$")


def normalise_phone(phone: str) -> str:
    digits = re.sub(r"[\s\-()]", "", phone or "")
    if not PHONE_RE.match(digits):
        raise HTTPException(422, "Enter a valid 10-digit Indian mobile number")
    return "+91" + digits[-10:]


def _hash(purpose: str, phone: str, code: str) -> str:
    key = get_settings().secret_key.encode()
    return hmac.new(key, f"{purpose}:{phone}:{code}".encode(), hashlib.sha256).hexdigest()


async def send_otp(db: AsyncSession, purpose: str, phone: str) -> dict:
    s = get_settings()
    kv = get_kv()
    phone = normalise_phone(phone)
    rate_key = f"otp-rate:{purpose}:{phone}"
    if await kv.incr(rate_key, ttl=600) > 5:
        raise HTTPException(429, "Too many OTP requests. Please try again in 10 minutes.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    await kv.set(f"otp:{purpose}:{phone}", _hash(purpose, phone, code), ttl=s.otp_ttl_seconds)
    await kv.delete(f"otp-attempts:{purpose}:{phone}")
    delivered = await notifications.send_otp_message(db, phone, code)
    result = {"phone": phone, "expires_in": s.otp_ttl_seconds, "delivered": delivered}
    if not delivered:
        log.warning("OTP for %s (%s): %s", phone, purpose, code)
        if s.dev_expose_otp and not s.is_production:
            result["dev_otp"] = code
    return result


async def verify_otp(purpose: str, phone: str, code: str) -> str:
    s = get_settings()
    kv = get_kv()
    phone = normalise_phone(phone)
    attempts = await kv.incr(f"otp-attempts:{purpose}:{phone}", ttl=s.otp_ttl_seconds)
    if attempts > s.otp_max_attempts:
        await kv.delete(f"otp:{purpose}:{phone}")
        raise HTTPException(429, "Too many wrong attempts. Request a new OTP.")
    stored = await kv.get(f"otp:{purpose}:{phone}")
    if stored is None:
        raise HTTPException(400, "OTP expired. Request a new one.")
    if not hmac.compare_digest(stored, _hash(purpose, phone, (code or "").strip())):
        raise HTTPException(400, "Incorrect OTP")
    await kv.delete(f"otp:{purpose}:{phone}")
    await kv.delete(f"otp-attempts:{purpose}:{phone}")
    return phone
