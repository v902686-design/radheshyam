"""Razorpay integration (Orders API + Checkout signature + webhook verification).

Sandbox mode: without RAZORPAY_KEY_ID/SECRET the service issues mock order ids and the frontend
shows a simulated payment dialog that calls /api/payments/mock-confirm (disabled in production
and whenever real keys are configured).
"""

import hashlib
import hmac
import secrets

import httpx
from fastapi import HTTPException

from app.config import get_settings

RAZORPAY_API = "https://api.razorpay.com/v1"


def _hmac(secret: str, message: bytes) -> str:
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


async def create_order(amount_paise: int, receipt: str, notes: dict | None = None) -> dict:
    s = get_settings()
    if not s.razorpay_enabled:
        return {"id": f"order_mock_{secrets.token_hex(8)}", "amount": amount_paise, "currency": "INR", "mock": True}
    payload = {"amount": amount_paise, "currency": "INR", "receipt": receipt[:40], "notes": notes or {}}
    async with httpx.AsyncClient(timeout=20) as client:
        resp = await client.post(
            f"{RAZORPAY_API}/orders", json=payload, auth=(s.razorpay_key_id, s.razorpay_key_secret)
        )
    if resp.status_code >= 400:
        raise HTTPException(502, "Payment gateway is unavailable. Please try again or choose COD.")
    data = resp.json()
    data["mock"] = False
    return data


def verify_checkout_signature(razorpay_order_id: str, razorpay_payment_id: str, signature: str) -> bool:
    s = get_settings()
    if not s.razorpay_enabled:
        return False
    expected = _hmac(s.razorpay_key_secret, f"{razorpay_order_id}|{razorpay_payment_id}".encode())
    return hmac.compare_digest(expected, signature or "")


def verify_webhook_signature(body: bytes, signature: str) -> bool:
    secret = get_settings().razorpay_webhook_secret
    if not secret:
        return False
    return hmac.compare_digest(_hmac(secret, body), signature or "")


def public_config() -> dict:
    s = get_settings()
    return {"key_id": s.razorpay_key_id if s.razorpay_enabled else "", "mock": not s.razorpay_enabled}
