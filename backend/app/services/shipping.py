"""Shiprocket integration: PIN-code serviceability, order + AWB creation and tracking.

Without SHIPROCKET_EMAIL/PASSWORD a deterministic mock answers serviceability checks and issues
mock AWB numbers, so checkout and dispatch can be exercised locally.
"""

import logging
import secrets
from datetime import date, timedelta

import httpx
from fastapi import HTTPException

from app.config import get_settings
from app.kv import get_kv
from app.models import Order

log = logging.getLogger(__name__)
API = "https://apiv2.shiprocket.in/v1/external"


def validate_pincode(pincode: str) -> str:
    pincode = (pincode or "").strip()
    if len(pincode) != 6 or not pincode.isdigit() or pincode[0] == "0":
        raise HTTPException(422, "Enter a valid 6-digit PIN code")
    return pincode


async def _token() -> str:
    s = get_settings()
    kv = get_kv()
    cached = await kv.get("shiprocket:token")
    if cached:
        return cached
    async with httpx.AsyncClient(timeout=20) as client:
        resp = await client.post(
            f"{API}/auth/login", json={"email": s.shiprocket_email, "password": s.shiprocket_password}
        )
    if resp.status_code >= 400:
        raise HTTPException(502, "Courier service login failed")
    token = resp.json()["token"]
    await kv.set("shiprocket:token", token, ttl=9 * 86400)  # tokens are valid for 10 days
    return token


async def _request(method: str, path: str, **kwargs) -> dict:
    token = await _token()
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.request(method, f"{API}{path}", headers={"Authorization": f"Bearer {token}"}, **kwargs)
    if resp.status_code >= 400:
        log.error("Shiprocket %s %s failed: %s", method, path, resp.text)
        raise HTTPException(502, "Courier service request failed")
    return resp.json()


def _mock_serviceability(pincode: str, cod: bool) -> dict:
    s = get_settings()
    zone_days = 2 if pincode[:2] == s.pickup_pincode[:2] else (4 if pincode[0] == s.pickup_pincode[0] else 6)
    if pincode[0] == "9":  # army post office range: not serviceable in the mock
        return {"serviceable": False, "cod_available": False, "estimated_days": None, "courier": None}
    return {
        "serviceable": True,
        "cod_available": cod,
        "estimated_days": zone_days,
        "courier": "Mock Express",
    }


async def check_serviceability(pincode: str, weight_kg: float = 1.0, cod: bool = True) -> dict:
    s = get_settings()
    pincode = validate_pincode(pincode)
    if not s.shiprocket_enabled:
        result = _mock_serviceability(pincode, cod)
    else:
        data = await _request(
            "GET",
            "/courier/serviceability/",
            params={
                "pickup_postcode": s.pickup_pincode,
                "delivery_postcode": pincode,
                "weight": weight_kg,
                "cod": 1 if cod else 0,
            },
        )
        couriers = (data.get("data") or {}).get("available_courier_companies") or []
        if not couriers:
            result = {"serviceable": False, "cod_available": False, "estimated_days": None, "courier": None}
        else:
            best = min(couriers, key=lambda c: int(c.get("estimated_delivery_days") or 99))
            result = {
                "serviceable": True,
                "cod_available": any(int(c.get("cod", 0)) == 1 for c in couriers),
                "estimated_days": int(best.get("estimated_delivery_days") or 5),
                "courier": best.get("courier_name"),
            }
    result["pincode"] = pincode
    if result["estimated_days"]:
        result["estimated_delivery_date"] = (date.today() + timedelta(days=result["estimated_days"])).isoformat()
    return result


async def create_shipment(order: Order, weight_grams: int) -> dict:
    """Creates the courier order and assigns an AWB. Returns {courier, awb, tracking_url, shiprocket_order_id}."""
    s = get_settings()
    if not s.shiprocket_enabled:
        awb = f"MOCK{secrets.randbelow(10**10):010d}"
        return {
            "courier": "Mock Express",
            "awb": awb,
            "tracking_url": f"{s.frontend_base_url}/orders/{order.order_number}",
            "shiprocket_order_id": "",
        }
    payload = {
        "order_id": order.order_number,
        "order_date": order.created_at.strftime("%Y-%m-%d %H:%M"),
        "pickup_location": s.shiprocket_pickup_location,
        "billing_customer_name": order.customer_name,
        "billing_last_name": "",
        "billing_address": order.ship_line1,
        "billing_address_2": order.ship_line2,
        "billing_city": order.ship_city,
        "billing_pincode": order.ship_pincode,
        "billing_state": order.ship_state,
        "billing_country": "India",
        "billing_email": order.customer_email or "orders@example.com",
        "billing_phone": order.customer_phone[-10:],
        "shipping_is_billing": True,
        "order_items": [
            {
                "name": it.product_name,
                "sku": it.sku,
                "units": it.quantity,
                "selling_price": round(it.line_total / it.quantity / 100, 2),
                "hsn": it.hsn_code,
            }
            for it in order.items
        ],
        "payment_method": "COD" if order.payment_method == "COD" else "Prepaid",
        "shipping_charges": round(order.shipping_fee / 100, 2),
        "sub_total": round(order.subtotal / 100, 2),
        "length": 30,
        "breadth": 25,
        "height": 5,
        "weight": max(0.5, weight_grams / 1000),
    }
    created = await _request("POST", "/orders/create/adhoc", json=payload)
    shipment_id = created.get("shipment_id")
    awb_resp = await _request("POST", "/courier/assign/awb", json={"shipment_id": shipment_id})
    data = (awb_resp.get("response") or {}).get("data") or {}
    awb = data.get("awb_code") or ""
    return {
        "courier": data.get("courier_name") or "",
        "awb": awb,
        "tracking_url": f"https://shiprocket.co/tracking/{awb}" if awb else "",
        "shiprocket_order_id": str(created.get("order_id") or ""),
    }
