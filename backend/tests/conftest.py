import asyncio
import os
import tempfile
from pathlib import Path

_tmp = Path(tempfile.mkdtemp(prefix="boutique-test-"))
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_tmp / 'test.db'}"
os.environ["MEDIA_DIR"] = str(_tmp / "media")
os.environ["REDIS_URL"] = ""
for key in ("ANTHROPIC_API_KEY", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "SHIPROCKET_EMAIL", "WHATSAPP_TOKEN"):
    os.environ[key] = ""
os.environ["ENVIRONMENT"] = "development"
os.environ["RAZORPAY_WEBHOOK_SECRET"] = "whsec_test"

import httpx  # noqa: E402
import pytest  # noqa: E402
import pytest_asyncio  # noqa: E402

from app.main import app  # noqa: E402
from app.seed import seed  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def seeded():
    asyncio.run(seed(reset=False))


@pytest_asyncio.fixture
async def client():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


async def login(client, email: str, password: str) -> dict:
    r = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest_asyncio.fixture
async def admin_headers(client):
    return await login(client, "admin@boutique.local", "ChangeMe!2026")


@pytest_asyncio.fixture
async def tailor_headers(client):
    return await login(client, "tailor@boutique.local", "ChangeMe!2026")
