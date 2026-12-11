import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.routers import admin, auth, cart, catalog, checkout, consultations, engagement, measurements, orders, studio, workshop
from app.services.orders import expire_unpaid_orders

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("boutique")
settings = get_settings()


async def _housekeeping() -> None:
    while True:
        try:
            await expire_unpaid_orders()
        except Exception:  # keep the loop alive; errors are logged
            log.exception("Housekeeping failed")
        await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.is_production and settings.secret_key.startswith("dev-only"):
        raise RuntimeError("Set SECRET_KEY before running in production")
    task = asyncio.create_task(_housekeeping())
    yield
    task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await task


app = FastAPI(title=f"{settings.app_name} API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth, catalog, measurements, cart, checkout, orders, consultations, admin, studio, workshop, engagement):
    app.include_router(r.router)

Path(settings.media_dir).mkdir(parents=True, exist_ok=True)
app.mount(settings.media_url_prefix, StaticFiles(directory=settings.media_dir), name="media")


@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.get("/api/config")
async def public_config():
    return {
        "brand": settings.app_name,
        "business_state": settings.business_state,
        "whatsapp_number": settings.whatsapp_stylist_number,
        "integrations": {
            "payments": "razorpay" if settings.razorpay_enabled else "sandbox",
            "shipping": "shiprocket" if settings.shiprocket_enabled else "sandbox",
            "whatsapp": "cloud-api" if settings.whatsapp_enabled else "sandbox",
            "ai": "claude" if settings.anthropic_enabled else "local-preview",
        },
        "dev_mode": not settings.is_production,
        "social": {
            k: v
            for k, v in {
                "instagram": settings.social_instagram,
                "facebook": settings.social_facebook,
                "youtube": settings.social_youtube,
                "pinterest": settings.social_pinterest,
                "x": settings.social_x,
            }.items()
            if v
        },
    }
