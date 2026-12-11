import pytest

from tests.conftest import login

pytestmark = pytest.mark.asyncio

SLUG = "rani-pink-banarasi-katan-silk-saree"


async def test_review_flow_updates_rating(client):
    r = await client.post("/api/auth/register", json={"name": "Meera Iyer", "email": "meera.review@example.com", "password": "Review!2026"})
    assert r.status_code in (200, 201), r.text
    headers = await login(client, "meera.review@example.com", "Review!2026")

    r = await client.get(f"/api/products/{SLUG}/reviews", headers=headers)
    assert r.status_code == 200
    assert r.json()["can_review"] is True

    r = await client.post(f"/api/products/{SLUG}/reviews", json={"rating": 5, "title": "Beautiful", "body": "Lovely zari work."}, headers=headers)
    assert r.status_code == 201, r.text
    assert r.json()["author_name"] == "Meera"

    r = await client.post(f"/api/products/{SLUG}/reviews", json={"rating": 4}, headers=headers)
    assert r.status_code == 409

    summary = (await client.get(f"/api/products/{SLUG}/reviews", headers=headers)).json()
    assert summary["count"] >= 1 and summary["already_reviewed"] is True
    assert summary["distribution"]["5"] >= 1

    card = (await client.get(f"/api/products/{SLUG}")).json()
    assert card["rating_count"] >= 1 and card["rating_avg"] > 0

    t = (await client.get("/api/testimonials")).json()
    assert any(x["product_slug"] == SLUG for x in t)


async def test_review_requires_sign_in(client):
    r = await client.post(f"/api/products/{SLUG}/reviews", json={"rating": 5})
    assert r.status_code == 401


async def test_admin_can_hide_review(client, admin_headers):
    rows = (await client.get("/api/admin/reviews", headers=admin_headers)).json()
    assert rows
    rid = rows[0]["id"]
    r = await client.patch(f"/api/admin/reviews/{rid}", json={"is_visible": False}, headers=admin_headers)
    assert r.status_code == 200 and r.json()["is_visible"] is False
    r = await client.patch(f"/api/admin/reviews/{rid}", json={"is_visible": True}, headers=admin_headers)
    assert r.json()["is_visible"] is True


async def test_newsletter_is_idempotent(client, admin_headers):
    for _ in range(2):
        r = await client.post("/api/newsletter", json={"email": "Fan@Example.com"})
        assert r.status_code == 201
    subs = (await client.get("/api/admin/newsletter", headers=admin_headers)).json()
    assert [s["email"] for s in subs].count("fan@example.com") == 1


async def test_config_has_social_block(client):
    assert "social" in (await client.get("/api/config")).json()
