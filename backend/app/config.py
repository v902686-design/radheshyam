"""Application settings, loaded from environment variables (and an optional .env file).

Every third-party integration has an empty-by-default credential. When a credential is empty,
the matching service runs in a local sandbox/mock mode so the whole app works offline.
"""

from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(BACKEND_DIR.parent / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # --- Core ---
    app_name: str = "Radheshyam Boutique"
    environment: str = "development"  # development | production
    secret_key: str = "dev-only-change-me-please-0123456789abcdef"
    access_token_minutes: int = 30
    refresh_token_days: int = 14
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    public_base_url: str = "http://localhost:8000"  # used to build absolute media URLs
    frontend_base_url: str = "http://localhost:5173"

    # --- Data stores ---
    # Local default is SQLite so the app runs without Postgres. docker-compose sets Postgres.
    database_url: str = f"sqlite+aiosqlite:///{BACKEND_DIR / 'boutique.db'}"
    # Empty REDIS_URL -> in-process memory store (fine for a single dev process only).
    redis_url: str = ""

    # --- Media storage ---
    media_dir: str = str(BACKEND_DIR / "media")
    media_url_prefix: str = "/media"

    # --- Business / tax ---
    business_legal_name: str = "Radheshyam Boutique (placeholder legal name)"
    business_gstin: str = "36ABCDE1234F1Z5"  # placeholder GSTIN
    business_state: str = "Telangana"  # GST place-of-supply comparison uses this
    business_address: str = "Placeholder address, Hyderabad, Telangana 500001"
    business_phone: str = "+919999999999"
    whatsapp_stylist_number: str = "919999999999"  # wa.me number for stylist enquiries

    # --- Social profiles (full URLs; leave empty to hide the icon) ---
    social_instagram: str = ""
    social_facebook: str = ""
    social_youtube: str = ""
    social_pinterest: str = ""
    social_x: str = ""
    pickup_pincode: str = "500001"

    # --- Inventory ---
    reservation_minutes: int = 10
    pending_payment_minutes: int = 30

    # --- Auth / OTP ---
    otp_ttl_seconds: int = 300
    otp_max_attempts: int = 5
    dev_expose_otp: bool = True  # returns OTP in API response when no SMS provider is configured

    # --- Anthropic (AI Catalog Studio) ---
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-opus-5-5"
    image_generation_provider: str = "mock"  # mock | (add adapters in services/image_generation.py)

    # --- Razorpay ---
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""

    # --- Shiprocket ---
    shiprocket_email: str = ""
    shiprocket_password: str = ""
    shiprocket_webhook_token: str = ""
    shiprocket_pickup_location: str = "Primary"

    # --- WhatsApp Business Cloud API ---
    whatsapp_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_api_version: str = "v23.0"
    whatsapp_template_language: str = "en"

    # --- Bootstrap admin (created by the seed script) ---
    seed_admin_email: str = "admin@boutique.local"
    seed_admin_password: str = "ChangeMe!2026"
    seed_tailor_email: str = "tailor@boutique.local"
    seed_tailor_password: str = "ChangeMe!2026"

    @field_validator("database_url", mode="before")
    @classmethod
    def _default_db(cls, v: str | None) -> str:
        return v or f"sqlite+aiosqlite:///{BACKEND_DIR / 'boutique.db'}"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def razorpay_enabled(self) -> bool:
        return bool(self.razorpay_key_id and self.razorpay_key_secret)

    @property
    def shiprocket_enabled(self) -> bool:
        return bool(self.shiprocket_email and self.shiprocket_password)

    @property
    def whatsapp_enabled(self) -> bool:
        return bool(self.whatsapp_token and self.whatsapp_phone_number_id)

    @property
    def anthropic_enabled(self) -> bool:
        return bool(self.anthropic_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
