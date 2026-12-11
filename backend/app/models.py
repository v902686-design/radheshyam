"""ORM models. Money is stored as integer paise. Enum-like columns are plain strings
(validated by Pydantic/StrEnum) so the schema is portable between SQLite and PostgreSQL."""

import uuid
from datetime import date, datetime, timezone
from enum import StrEnum

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


# ---------------------------------------------------------------- enums
class Role(StrEnum):
    CUSTOMER = "CUSTOMER"
    ADMIN = "ADMIN"
    TAILOR = "TAILOR"


class Category(StrEnum):
    SAREE = "SAREE"
    LEHENGA = "LEHENGA"
    KURTI = "KURTI"
    ANARKALI = "ANARKALI"
    SUIT_SET = "SUIT_SET"


class DispatchType(StrEnum):
    READY_TO_SHIP = "READY_TO_SHIP"
    MADE_TO_ORDER = "MADE_TO_ORDER"


class GstRule(StrEnum):
    APPAREL_SLAB = "APPAREL_SLAB"  # 5% up to Rs 2,500 per piece, 18% above
    FLAT_5 = "FLAT_5"  # fabrics such as unstitched sarees
    FLAT_18 = "FLAT_18"


class ImageKind(StrEnum):
    LOOKBOOK = "LOOKBOOK"
    RAW = "RAW"
    DETAIL = "DETAIL"


class BlouseOption(StrEnum):
    NONE = "NONE"
    UNSTITCHED = "UNSTITCHED"
    STANDARD_SIZE = "STANDARD_SIZE"
    CUSTOM_FIT = "CUSTOM_FIT"


class FitType(StrEnum):
    STANDARD = "STANDARD"
    CUSTOM = "CUSTOM"


class PaymentMethod(StrEnum):
    PREPAID = "PREPAID"
    COD = "COD"


class PaymentStatus(StrEnum):
    PENDING = "PENDING"
    PAID = "PAID"
    COD_PENDING = "COD_PENDING"
    FAILED = "FAILED"
    REFUNDED = "REFUNDED"


class OrderStatus(StrEnum):
    PENDING_PAYMENT = "PENDING_PAYMENT"
    ORDER_PLACED = "ORDER_PLACED"
    FABRIC_ALLOCATED = "FABRIC_ALLOCATED"
    STITCHING_IN_PROGRESS = "STITCHING_IN_PROGRESS"
    QUALITY_CHECK = "QUALITY_CHECK"
    DISPATCHED = "DISPATCHED"
    DELIVERED = "DELIVERED"
    CANCELLED = "CANCELLED"


ORDER_PIPELINE: list[OrderStatus] = [
    OrderStatus.ORDER_PLACED,
    OrderStatus.FABRIC_ALLOCATED,
    OrderStatus.STITCHING_IN_PROGRESS,
    OrderStatus.QUALITY_CHECK,
    OrderStatus.DISPATCHED,
    OrderStatus.DELIVERED,
]


class ConsultationStatus(StrEnum):
    REQUESTED = "REQUESTED"
    CONFIRMED = "CONFIRMED"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class ConsultationChannel(StrEnum):
    WHATSAPP = "WHATSAPP"
    GOOGLE_MEET = "GOOGLE_MEET"


class StudioPreset(StrEnum):
    EDITORIAL_MODEL = "EDITORIAL_MODEL"  # Editorial South Asian Model
    FESTIVE_COURTYARD = "FESTIVE_COURTYARD"
    CLEAN_WHITE_STUDIO = "CLEAN_WHITE_STUDIO"


class CandidateStatus(StrEnum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


# ---------------------------------------------------------------- users
class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(120), default="")
    email: Mapped[str | None] = mapped_column(String(255), unique=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(20), unique=True, index=True)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20), default=Role.CUSTOMER)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    measurement_profiles: Mapped[list["MeasurementProfile"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class Address(Base):
    __tablename__ = "addresses"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20))
    line1: Mapped[str] = mapped_column(String(255))
    line2: Mapped[str] = mapped_column(String(255), default="")
    city: Mapped[str] = mapped_column(String(100))
    state: Mapped[str] = mapped_column(String(100))
    pincode: Mapped[str] = mapped_column(String(6))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)


class MeasurementProfile(Base):
    """All measurements are in inches."""

    __tablename__ = "measurement_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    bust: Mapped[float] = mapped_column(Float)
    waist: Mapped[float] = mapped_column(Float)
    hip: Mapped[float] = mapped_column(Float)
    shoulder: Mapped[float] = mapped_column(Float)
    sleeve_length: Mapped[float] = mapped_column(Float)
    front_neck_depth: Mapped[float] = mapped_column(Float)
    back_neck_depth: Mapped[float] = mapped_column(Float)
    outfit_length: Mapped[float] = mapped_column(Float)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    user: Mapped[User] = relationship(back_populates="measurement_profiles")


# ---------------------------------------------------------------- catalog
class Product(Base):
    __tablename__ = "products"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    sku: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    slug: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(20), index=True)
    fabric: Mapped[str] = mapped_column(String(40), index=True)
    craft: Mapped[str] = mapped_column(String(40), index=True)
    occasion: Mapped[str] = mapped_column(String(40), index=True)
    color: Mapped[str] = mapped_column(String(40), index=True)
    color_hex: Mapped[str] = mapped_column(String(7), default="#8B1E3F")
    price: Mapped[int] = mapped_column(Integer)  # paise, GST inclusive
    compare_at_price: Mapped[int | None] = mapped_column(Integer)
    dispatch_type: Mapped[str] = mapped_column(String(20), default=DispatchType.READY_TO_SHIP)
    dispatch_days: Mapped[int] = mapped_column(Integer, default=2)
    is_one_of_one: Mapped[bool] = mapped_column(Boolean, default=False)
    wash_care: Mapped[str] = mapped_column(Text, default="")
    fabric_notes: Mapped[str] = mapped_column(Text, default="")
    alteration_notes: Mapped[str] = mapped_column(Text, default="")
    gst_rule: Mapped[str] = mapped_column(String(20), default=GstRule.APPAREL_SLAB)
    hsn_code: Mapped[str] = mapped_column(String(10), default="6211")
    weight_grams: Mapped[int] = mapped_column(Integer, default=800)
    supports_custom_fit: Mapped[bool] = mapped_column(Boolean, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    is_new_arrival: Mapped[bool] = mapped_column(Boolean, default=False)
    collection: Mapped[str] = mapped_column(String(40), default="")  # Bridal / Festive / Handloom
    rating_avg: Mapped[float] = mapped_column(Float, default=0.0)  # cached from visible reviews
    rating_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    images: Mapped[list["ProductImage"]] = relationship(
        back_populates="product",
        cascade="all, delete-orphan",
        order_by="ProductImage.sort_order",
    )
    variants: Mapped[list["ProductVariant"]] = relationship(
        back_populates="product",
        cascade="all, delete-orphan",
        order_by="ProductVariant.sort_order",
    )


class ProductVariant(Base):
    __tablename__ = "product_variants"
    __table_args__ = (UniqueConstraint("product_id", "size", name="uq_variant_size"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    size: Mapped[str] = mapped_column(String(20))  # XS..3XL, or FREE for sarees
    stock: Mapped[int] = mapped_column(Integer, default=0)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    product: Mapped[Product] = relationship(back_populates="variants")


class ProductImage(Base):
    __tablename__ = "product_images"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    url: Mapped[str] = mapped_column(String(500))
    kind: Mapped[str] = mapped_column(String(20), default=ImageKind.LOOKBOOK)
    alt: Mapped[str] = mapped_column(String(255), default="")
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_ai_generated: Mapped[bool] = mapped_column(Boolean, default=False)

    product: Mapped[Product] = relationship(back_populates="images")


# ---------------------------------------------------------------- cart
class Cart(Base):
    __tablename__ = "carts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    items: Mapped[list["CartItem"]] = relationship(
        back_populates="cart", cascade="all, delete-orphan", order_by="CartItem.created_at"
    )


class CartItem(Base):
    __tablename__ = "cart_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    cart_id: Mapped[str] = mapped_column(ForeignKey("carts.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"))
    variant_id: Mapped[str] = mapped_column(ForeignKey("product_variants.id", ondelete="CASCADE"))
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    # {"fit_type", "fall_pico", "blouse_option", "blouse_size", "measurements": {...}, "profile_name"}
    customization: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    cart: Mapped[Cart] = relationship(back_populates="items")
    product: Mapped[Product] = relationship()
    variant: Mapped[ProductVariant] = relationship()


# ---------------------------------------------------------------- orders
class Order(Base):
    __tablename__ = "orders"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    order_number: Mapped[str] = mapped_column(String(30), unique=True, index=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    access_token: Mapped[str] = mapped_column(String(64))  # lets guests view their own order
    customer_name: Mapped[str] = mapped_column(String(120))
    customer_phone: Mapped[str] = mapped_column(String(20))
    customer_email: Mapped[str] = mapped_column(String(255), default="")
    ship_line1: Mapped[str] = mapped_column(String(255))
    ship_line2: Mapped[str] = mapped_column(String(255), default="")
    ship_city: Mapped[str] = mapped_column(String(100))
    ship_state: Mapped[str] = mapped_column(String(100))
    ship_pincode: Mapped[str] = mapped_column(String(6), index=True)

    payment_method: Mapped[str] = mapped_column(String(10))
    payment_status: Mapped[str] = mapped_column(String(20), default=PaymentStatus.PENDING)
    status: Mapped[str] = mapped_column(String(30), default=OrderStatus.PENDING_PAYMENT, index=True)

    subtotal: Mapped[int] = mapped_column(Integer, default=0)  # GST-inclusive item total
    shipping_fee: Mapped[int] = mapped_column(Integer, default=0)
    cod_fee: Mapped[int] = mapped_column(Integer, default=0)
    taxable_value: Mapped[int] = mapped_column(Integer, default=0)
    cgst: Mapped[int] = mapped_column(Integer, default=0)
    sgst: Mapped[int] = mapped_column(Integer, default=0)
    igst: Mapped[int] = mapped_column(Integer, default=0)
    total: Mapped[int] = mapped_column(Integer, default=0)
    is_intra_state: Mapped[bool] = mapped_column(Boolean, default=True)

    razorpay_order_id: Mapped[str | None] = mapped_column(String(64), index=True)
    razorpay_payment_id: Mapped[str | None] = mapped_column(String(64))
    courier_name: Mapped[str] = mapped_column(String(80), default="")
    awb_code: Mapped[str] = mapped_column(String(40), default="", index=True)
    tracking_url: Mapped[str] = mapped_column(String(500), default="")
    shiprocket_order_id: Mapped[str] = mapped_column(String(40), default="")
    invoice_number: Mapped[str | None] = mapped_column(String(30), unique=True)
    expected_dispatch_date: Mapped[date | None] = mapped_column(Date)
    stock_restored: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    items: Mapped[list["OrderItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")
    events: Mapped[list["OrderEvent"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", order_by="OrderEvent.created_at"
    )


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[str | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"))
    variant_id: Mapped[str | None] = mapped_column(ForeignKey("product_variants.id", ondelete="SET NULL"))
    product_name: Mapped[str] = mapped_column(String(160))
    sku: Mapped[str] = mapped_column(String(40))
    size: Mapped[str] = mapped_column(String(20))
    image_url: Mapped[str] = mapped_column(String(500), default="")
    hsn_code: Mapped[str] = mapped_column(String(10))
    quantity: Mapped[int] = mapped_column(Integer)
    unit_price: Mapped[int] = mapped_column(Integer)  # base product price, GST inclusive
    addon_unit_price: Mapped[int] = mapped_column(Integer, default=0)
    customization: Mapped[dict] = mapped_column(JSON, default=dict)
    gst_rate: Mapped[float] = mapped_column(Float)
    taxable_value: Mapped[int] = mapped_column(Integer)
    tax_amount: Mapped[int] = mapped_column(Integer)
    line_total: Mapped[int] = mapped_column(Integer)  # GST inclusive

    order: Mapped[Order] = relationship(back_populates="items")


class OrderEvent(Base):
    __tablename__ = "order_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(30))
    note: Mapped[str] = mapped_column(Text, default="")
    actor: Mapped[str] = mapped_column(String(40), default="system")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    order: Mapped[Order] = relationship(back_populates="events")


# ---------------------------------------------------------------- operations
class CodRiskPincode(Base):
    __tablename__ = "cod_risk_pincodes"

    pincode: Mapped[str] = mapped_column(String(6), primary_key=True)
    reason: Mapped[str] = mapped_column(String(255), default="High RTO")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class StoreSetting(Base):
    __tablename__ = "store_settings"

    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[str] = mapped_column(String(255))


class Consultation(Base):
    __tablename__ = "consultations"
    __table_args__ = (UniqueConstraint("slot_date", "slot_time", "active_marker", name="uq_slot"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20))
    slot_date: Mapped[date] = mapped_column(Date, index=True)
    slot_time: Mapped[str] = mapped_column(String(5))  # HH:MM IST
    language: Mapped[str] = mapped_column(String(30))
    channel: Mapped[str] = mapped_column(String(20), default=ConsultationChannel.WHATSAPP)
    product_ids: Mapped[list] = mapped_column(JSON, default=list)
    notes: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default=ConsultationStatus.REQUESTED)
    meeting_link: Mapped[str] = mapped_column(String(255), default="")
    # "1" while the booking holds its slot; NULL after cancellation so the slot frees up.
    active_marker: Mapped[str | None] = mapped_column(String(1), default="1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class StudioJob(Base):
    __tablename__ = "studio_jobs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    product_id: Mapped[str | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"))
    raw_image_url: Mapped[str] = mapped_column(String(500))
    analysis: Mapped[dict] = mapped_column(JSON, default=dict)
    analysis_source: Mapped[str] = mapped_column(String(20), default="mock")  # claude | mock
    created_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    candidates: Mapped[list["StudioCandidate"]] = relationship(
        back_populates="job", cascade="all, delete-orphan", order_by="StudioCandidate.created_at"
    )


class StudioCandidate(Base):
    __tablename__ = "studio_candidates"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    job_id: Mapped[str] = mapped_column(ForeignKey("studio_jobs.id", ondelete="CASCADE"), index=True)
    preset: Mapped[str] = mapped_column(String(30))
    prompt: Mapped[str] = mapped_column(Text)
    image_url: Mapped[str] = mapped_column(String(500))
    provider: Mapped[str] = mapped_column(String(40))
    fidelity: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(20), default=CandidateStatus.PENDING)
    reviewed_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    published_product_id: Mapped[str | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    job: Mapped[StudioJob] = relationship(back_populates="candidates")


class NotificationLog(Base):
    __tablename__ = "notification_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    channel: Mapped[str] = mapped_column(String(20))  # WHATSAPP | SMS
    recipient: Mapped[str] = mapped_column(String(30))
    template: Mapped[str] = mapped_column(String(80))
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(20))  # SENT | MOCKED | FAILED
    error: Mapped[str] = mapped_column(Text, default="")
    order_id: Mapped[str | None] = mapped_column(ForeignKey("orders.id", ondelete="SET NULL"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class Counter(Base):
    """Monotonic counters for order and invoice numbers (per financial year)."""

    __tablename__ = "counters"

    name: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[int] = mapped_column(Integer, default=0)


class Review(Base):
    """A shopper's rating of a product. One review per signed-in user per product."""

    __tablename__ = "reviews"
    __table_args__ = (UniqueConstraint("product_id", "user_id", name="uq_review_product_user"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    author_name: Mapped[str] = mapped_column(String(80))
    rating: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(120), default="")
    body: Mapped[str] = mapped_column(Text, default="")
    verified_buyer: Mapped[bool] = mapped_column(Boolean, default=False)
    is_visible: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class NewsletterSubscriber(Base):
    __tablename__ = "newsletter_subscribers"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    source: Mapped[str] = mapped_column(String(40), default="footer")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
