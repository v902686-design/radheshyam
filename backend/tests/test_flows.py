import hashlib
import hmac
import io
import json
from datetime import date, timedelta

import pytest
from PIL import Image

from tests.conftest import login

pytestmark = pytest.mark.asyncio

MEASUREMENTS = {
    "bust": 36, "waist": 30, "hip": 39, "shoulder": 14.5, "sleeve_length": 17,
    "front_neck_depth": 7, "back_neck_depth": 8, "outfit_length": 44,
}
ADDRESS = {
    "full_name": "Ananya Rao", "phone": "9876543210", "email": "ananya@example.com",
    "line1": "12 Banjara Hills Road", "line2": "", "city": "Hyderabad", "state": "Telangana", "pincode": "500034",
}


async def product_by_sku(client, sku: str) -> dict:
    r = await client.get("/api/products", params={"q": sku.split("-")[0], "page_size": 60})
    slug = next(p["slug"] for p in r.json()["items"] if p["sku"] == sku)
    return (await client.get(f"/api/products/{slug}")).json()


async def new_cart(client) -> str:
    return (await client.post("/api/cart")).json()["id"]


async def test_catalog_filters_and_facets(client):
    r = await client.get("/api/products", params={"category": "SAREE", "fabric": ["Banarasi", "Chanderi"]})
    items = r.json()["items"]
    assert items and all(i["category"] == "SAREE" and i["fabric"] in ("Banarasi", "Chanderi") for i in items)
    r = await client.get("/api/products", params={"dispatch_type": "MADE_TO_ORDER", "price_max": 1000000})
    assert all(i["dispatch_type"] == "MADE_TO_ORDER" and i["price"] <= 1000000 for i in r.json()["items"])
    facets = (await client.get("/api/products/facets")).json()
    assert {f["value"] for f in facets["category"]} >= {"SAREE", "LEHENGA", "KURTI", "SUIT_SET"}
    pin = (await client.get("/api/pincode/500034")).json()
    assert pin["serviceable"] and pin["cod_available"]
    risky = (await client.get("/api/pincode/110093")).json()
    assert risky["cod_available"] is False


async def test_one_of_one_lock(client):
    saree = await product_by_sku(client, "SR-KAN-002")
    variant = saree["variants"][0]["id"]
    a, b = await new_cart(client), await new_cart(client)
    r = await client.post(f"/api/cart/{a}/items", json={"product_id": saree["id"], "variant_id": variant})
    assert r.status_code == 200, r.text
    assert r.json()["items"][0]["reserved_seconds"] > 0
    r = await client.post(f"/api/cart/{b}/items", json={"product_id": saree["id"], "variant_id": variant})
    assert r.status_code == 409
    detail = (await client.get(f"/api/products/{saree['slug']}", params={"cart_id": b})).json()
    assert detail["variants"][0]["reserved"] is True
    item_id = (await client.get(f"/api/cart/{a}")).json()["items"][0]["id"]
    await client.delete(f"/api/cart/{a}/items/{item_id}")
    r = await client.post(f"/api/cart/{b}/items", json={"product_id": saree["id"], "variant_id": variant})
    assert r.status_code == 200


async def test_cod_checkout_with_otp_and_invoice(client):
    kurti = await product_by_sku(client, "KT-CHK-009")
    cart = await new_cart(client)
    variant = next(v for v in kurti["variants"] if v["in_stock"])["id"]
    r = await client.post(
        f"/api/cart/{cart}/items",
        json={"product_id": kurti["id"], "variant_id": variant, "customization": {"fit_type": "CUSTOM", "measurements": MEASUREMENTS}},
    )
    assert r.status_code == 200, r.text
    line = r.json()["items"][0]
    assert line["addon_unit_price"] == 50000

    # COD without OTP is refused
    r = await client.post("/api/checkout", json={"cart_id": cart, "address": ADDRESS, "payment_method": "COD", "accept_policies": True})
    assert r.status_code == 403, r.text

    otp = (await client.post("/api/checkout/cod/otp/send", json={"phone": ADDRESS["phone"]})).json()["dev_otp"]
    bad = await client.post("/api/checkout/cod/otp/verify", json={"phone": ADDRESS["phone"], "code": "000000" if otp != "000000" else "111111"})
    assert bad.status_code == 400
    token = (await client.post("/api/checkout/cod/otp/verify", json={"phone": ADDRESS["phone"], "code": otp})).json()["cod_token"]
    r = await client.post(
        "/api/checkout",
        json={"cart_id": cart, "address": ADDRESS, "payment_method": "COD", "cod_token": token, "accept_policies": True},
    )
    assert r.status_code == 200, r.text
    order = r.json()["order"]
    assert order["status"] == "ORDER_PLACED" and order["payment_status"] == "COD_PENDING"
    assert order["cgst"] > 0 and order["igst"] == 0
    assert order["invoice_number"].startswith("INV/")
    pdf = await client.get(f"/api/orders/{order['order_number']}/invoice.pdf", params={"token": order["access_token"]})
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    hidden = await client.get(f"/api/orders/{order['order_number']}")
    assert hidden.status_code == 404
    assert (await client.get(f"/api/cart/{cart}")).json()["items"] == []


async def test_cod_blocked_for_risky_pincode(client):
    suit = await product_by_sku(client, "SS-MUL-015")
    cart = await new_cart(client)
    variant = next(v for v in suit["variants"] if v["in_stock"])["id"]
    await client.post(f"/api/cart/{cart}/items", json={"product_id": suit["id"], "variant_id": variant})
    quote = (await client.post("/api/cart/quote", json={"cart_id": cart, "pincode": "110093", "state": "Delhi"})).json()
    assert quote["cod"]["available"] is False
    assert quote["totals"]["igst"] > 0


async def test_prepaid_sandbox_payment_and_webhook(client):
    saree = await product_by_sku(client, "SR-CHN-003")
    cart = await new_cart(client)
    await client.post(
        f"/api/cart/{cart}/items",
        json={"product_id": saree["id"], "variant_id": saree["variants"][0]["id"],
              "customization": {"fall_pico": True, "blouse_option": "CUSTOM_FIT", "measurements": MEASUREMENTS}},
    )
    r = await client.post(
        "/api/checkout",
        json={"cart_id": cart, "address": {**ADDRESS, "state": "Karnataka", "pincode": "560001"},
              "payment_method": "PREPAID", "accept_policies": True},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    order, payment = body["order"], body["payment"]
    assert order["status"] == "PENDING_PAYMENT" and payment["mock"] is True
    assert order["igst"] > 0
    r = await client.post(
        "/api/payments/mock-confirm",
        json={"order_number": order["order_number"], "access_token": order["access_token"]},
    )
    assert r.json()["status"] == "ORDER_PLACED" and r.json()["payment_status"] == "PAID"

    # Signed webhook is accepted and idempotent
    payload = json.dumps({"event": "payment.captured", "payload": {"payment": {"entity": {"id": "pay_x", "order_id": payment["razorpay_order_id"]}}}}).encode()
    sig = hmac.new(b"whsec_test", payload, hashlib.sha256).hexdigest()
    r = await client.post("/api/webhooks/razorpay", content=payload, headers={"X-Razorpay-Signature": sig})
    assert r.status_code == 200
    r = await client.post("/api/webhooks/razorpay", content=payload, headers={"X-Razorpay-Signature": "bad"})
    assert r.status_code == 400


async def test_admin_order_pipeline_and_workshop(client, admin_headers, tailor_headers):
    lehenga = await product_by_sku(client, "LH-FST-007")
    cart = await new_cart(client)
    variant = next(v for v in lehenga["variants"] if v["in_stock"])["id"]
    await client.post(
        f"/api/cart/{cart}/items",
        json={"product_id": lehenga["id"], "variant_id": variant, "customization": {"fit_type": "CUSTOM", "measurements": MEASUREMENTS}},
    )
    otp = (await client.post("/api/checkout/cod/otp/send", json={"phone": "9123456780"})).json()["dev_otp"]
    token = (await client.post("/api/checkout/cod/otp/verify", json={"phone": "9123456780", "code": otp})).json()["cod_token"]
    order = (await client.post(
        "/api/checkout",
        json={"cart_id": cart, "address": {**ADDRESS, "phone": "9123456780"}, "payment_method": "COD", "cod_token": token, "accept_policies": True},
    )).json()["order"]
    num = order["order_number"]

    # Tailor sees the job without contact details or money, but cannot reach admin APIs
    jobs = (await client.get("/api/workshop/jobs", headers=tailor_headers)).json()
    job = next(j for j in jobs if j["order_number"] == num)
    assert "customer_phone" not in json.dumps(job) and "9123456780" not in json.dumps(job)
    assert job["items"][0]["customization"]["measurements"]["bust"] == 36
    sheet = await client.get(f"/api/workshop/jobs/{num}/job-sheet.pdf", headers=tailor_headers)
    assert sheet.status_code == 200 and sheet.content.startswith(b"%PDF")
    assert (await client.get("/api/admin/orders", headers=tailor_headers)).status_code == 403

    for status in ("FABRIC_ALLOCATED", "STITCHING_IN_PROGRESS", "QUALITY_CHECK"):
        r = await client.post(f"/api/admin/orders/{num}/status", json={"status": status}, headers=admin_headers)
        assert r.status_code == 200, r.text
    back = await client.post(f"/api/admin/orders/{num}/status", json={"status": "FABRIC_ALLOCATED"}, headers=admin_headers)
    assert back.status_code == 409
    shipped = (await client.post(f"/api/admin/orders/{num}/ship", headers=admin_headers)).json()
    assert shipped["status"] == "DISPATCHED" and shipped["awb_code"].startswith("MOCK")
    delivered = (await client.post(f"/api/admin/orders/{num}/status", json={"status": "DELIVERED"}, headers=admin_headers)).json()
    assert delivered["payment_status"] == "PAID"
    assert [e["status"] for e in delivered["events"]][-1] == "DELIVERED"
    logs = (await client.get("/api/admin/notifications", headers=admin_headers)).json()
    assert any(l["template"] == "order_dispatched" for l in logs)
    assert all(l["payload"]["params"] == ["******"] for l in logs if l["template"] == "otp_code")
    dash = (await client.get("/api/admin/dashboard", headers=admin_headers)).json()
    assert dash["orders_30d"] >= 1


async def test_ai_studio_quality_gate(client, admin_headers):
    product = await product_by_sku(client, "AN-CHN-012")
    img = Image.new("RGB", (400, 600), (232, 180, 184))
    buf = io.BytesIO()
    img.save(buf, "JPEG")
    r = await client.post(
        "/api/admin/studio/jobs",
        files={"file": ("raw.jpg", buf.getvalue(), "image/jpeg")},
        data={"product_id": product["id"]},
        headers=admin_headers,
    )
    assert r.status_code == 201, r.text
    job = r.json()
    assert job["analysis_source"] == "mock" and job["analysis"]["dominant_colors"]
    r = await client.post(f"/api/admin/studio/jobs/{job['id']}/generate", json={"preset": "FESTIVE_COURTYARD", "count": 2}, headers=admin_headers)
    candidates = r.json()["candidates"]
    assert len(candidates) == 2 and all(c["status"] == "PENDING" for c in candidates)
    assert "Must remain identical" in candidates[0]["prompt"]
    before = await client.get(f"/api/products/{product['slug']}")
    assert all(not i["is_ai_generated"] for i in before.json()["images"])
    r = await client.post(f"/api/admin/studio/candidates/{candidates[0]['id']}/approve", json={"product_id": product["id"]}, headers=admin_headers)
    assert r.json()["status"] == "APPROVED"
    after = (await client.get(f"/api/products/{product['slug']}")).json()
    assert after["images"][0]["is_ai_generated"] is True
    r = await client.post(f"/api/admin/studio/candidates/{candidates[1]['id']}/reject", headers=admin_headers)
    assert r.json()["status"] == "REJECTED"


async def test_consultation_booking(client):
    day = (date.today() + timedelta(days=2)).isoformat()
    slots = (await client.get("/api/consultations/slots", params={"day": day})).json()
    slot = next(s["time"] for s in slots["slots"] if s["available"])
    body = {"name": "Meera", "phone": "9988776655", "slot_date": day, "slot_time": slot, "language": "Telugu"}
    assert (await client.post("/api/consultations", json=body)).status_code == 201
    assert (await client.post("/api/consultations", json=body)).status_code == 409
    slots = (await client.get("/api/consultations/slots", params={"day": day})).json()
    assert next(s for s in slots["slots"] if s["time"] == slot)["available"] is False


async def test_auth_otp_and_measurement_profiles(client):
    sent = (await client.post("/api/auth/otp/send", json={"phone": "+91 90000 11111"})).json()
    tokens = (await client.post("/api/auth/otp/verify", json={"phone": "9000011111", "code": sent["dev_otp"], "name": "Kavya"})).json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}
    r = await client.post("/api/measurements", json={"name": "Amma", **MEASUREMENTS}, headers=headers)
    assert r.status_code == 201
    assert [p["name"] for p in (await client.get("/api/measurements", headers=headers)).json()] == ["Amma"]
    refreshed = (await client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]})).json()
    assert refreshed["access_token"]
    reused = await client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert reused.status_code == 401
    customer = await login(client, "customer@boutique.local", "Customer!2026")
    assert (await client.get("/api/admin/dashboard", headers=customer)).status_code == 403
