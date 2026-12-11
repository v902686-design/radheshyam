"""Pydantic v2 request/response schemas."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models import (
    Category,
    ConsultationChannel,
    DispatchType,
    GstRule,
    ImageKind,
    PaymentMethod,
    Role,
    StudioPreset,
)


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ----------------------------------------------------------------- auth
class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = None


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=255)  # not EmailStr: seeded staff use .local addresses
    password: str


class OtpSendIn(BaseModel):
    phone: str


class OtpVerifyIn(BaseModel):
    phone: str
    code: str = Field(min_length=4, max_length=8)
    name: str | None = None


class RefreshIn(BaseModel):
    refresh_token: str


class UserOut(ORM):
    id: str
    name: str
    email: str | None
    phone: str | None
    role: Role


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut


class ProfileUpdateIn(BaseModel):
    name: str | None = Field(default=None, max_length=120)


# ----------------------------------------------------------------- catalog
class ImageOut(ORM):
    id: str
    url: str
    kind: ImageKind
    alt: str
    sort_order: int
    is_ai_generated: bool


class VariantOut(ORM):
    id: str
    size: str
    stock: int


class VariantPublic(BaseModel):
    id: str
    size: str
    in_stock: bool
    low_stock: bool
    reserved: bool = False


class ProductCard(BaseModel):
    id: str
    slug: str
    sku: str
    name: str
    category: Category
    fabric: str
    craft: str
    occasion: str
    color: str
    color_hex: str
    price: int
    compare_at_price: int | None
    dispatch_type: DispatchType
    is_one_of_one: bool
    is_new_arrival: bool
    image: str | None
    hover_image: str | None
    in_stock: bool
    rating_avg: float = 0
    rating_count: int = 0


class ProductDetail(ProductCard):
    description: str
    wash_care: str
    fabric_notes: str
    alteration_notes: str
    dispatch_days: int
    supports_custom_fit: bool
    collection: str
    images: list[ImageOut]
    variants: list[VariantPublic]
    whatsapp_link: str


class ProductPage(BaseModel):
    items: list[ProductCard]
    total: int
    page: int
    page_size: int


class FacetValue(BaseModel):
    value: str
    count: int


class Facets(BaseModel):
    category: list[FacetValue]
    fabric: list[FacetValue]
    craft: list[FacetValue]
    occasion: list[FacetValue]
    color: list[FacetValue]
    dispatch_type: list[FacetValue]
    price_min: int
    price_max: int


class VariantIn(BaseModel):
    id: str | None = None
    size: str = Field(min_length=1, max_length=20)
    stock: int = Field(ge=0)


class ProductIn(BaseModel):
    sku: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=2, max_length=160)
    description: str = ""
    category: Category
    fabric: str
    craft: str
    occasion: str
    color: str
    color_hex: str = Field(default="#8B1E3F", pattern=r"^#[0-9A-Fa-f]{6}$")
    price: int = Field(gt=0)
    compare_at_price: int | None = None
    dispatch_type: DispatchType = DispatchType.READY_TO_SHIP
    dispatch_days: int = Field(default=2, ge=0, le=90)
    is_one_of_one: bool = False
    wash_care: str = ""
    fabric_notes: str = ""
    alteration_notes: str = ""
    gst_rule: GstRule = GstRule.APPAREL_SLAB
    hsn_code: str = "6211"
    weight_grams: int = Field(default=800, gt=0)
    supports_custom_fit: bool = True
    is_active: bool = True
    is_featured: bool = False
    is_new_arrival: bool = False
    collection: str = ""
    variants: list[VariantIn] = Field(min_length=1)


class AdminProductOut(ORM):
    id: str
    sku: str
    slug: str
    name: str
    description: str
    category: Category
    fabric: str
    craft: str
    occasion: str
    color: str
    color_hex: str
    price: int
    compare_at_price: int | None
    dispatch_type: DispatchType
    dispatch_days: int
    is_one_of_one: bool
    wash_care: str
    fabric_notes: str
    alteration_notes: str
    gst_rule: GstRule
    hsn_code: str
    weight_grams: int
    supports_custom_fit: bool
    is_active: bool
    is_featured: bool
    is_new_arrival: bool
    collection: str
    images: list[ImageOut]
    variants: list[VariantOut]


class ImageUpdateIn(BaseModel):
    alt: str | None = None
    sort_order: int | None = None
    kind: ImageKind | None = None


# ----------------------------------------------------------------- measurements
class Measurements(BaseModel):
    bust: float = Field(ge=1, le=80)
    waist: float = Field(ge=1, le=80)
    hip: float = Field(ge=1, le=80)
    shoulder: float = Field(ge=1, le=80)
    sleeve_length: float = Field(ge=1, le=80)
    front_neck_depth: float = Field(ge=1, le=80)
    back_neck_depth: float = Field(ge=1, le=80)
    outfit_length: float = Field(ge=1, le=80)


class MeasurementProfileIn(Measurements):
    name: str = Field(min_length=1, max_length=80)
    notes: str = ""


class MeasurementProfileOut(ORM, Measurements):
    id: str
    name: str
    notes: str
    updated_at: datetime


# ----------------------------------------------------------------- cart
class CartItemIn(BaseModel):
    product_id: str
    variant_id: str
    quantity: int = Field(default=1, ge=1, le=10)
    customization: dict = Field(default_factory=dict)


class CartItemUpdate(BaseModel):
    quantity: int = Field(ge=1, le=10)


class CartLine(BaseModel):
    id: str
    product: ProductCard
    variant_id: str
    size: str
    quantity: int
    customization: dict
    unit_price: int
    addon_unit_price: int
    line_total: int
    gst_rate: float
    reserved_seconds: int | None
    available: bool


class CartOut(BaseModel):
    id: str
    items: list[CartLine]
    totals: dict
    cod: dict


# ----------------------------------------------------------------- checkout
class AddressIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    phone: str
    email: EmailStr | None = None
    line1: str = Field(min_length=3, max_length=255)
    line2: str = ""
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    pincode: str


class QuoteIn(BaseModel):
    cart_id: str
    state: str | None = None
    pincode: str | None = None
    payment_method: PaymentMethod | None = None


class CheckoutIn(BaseModel):
    cart_id: str
    address: AddressIn
    payment_method: PaymentMethod
    cod_token: str | None = None
    accept_policies: bool

    @field_validator("accept_policies")
    @classmethod
    def must_accept(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Please accept the return and privacy policies")
        return v


class PaymentVerifyIn(BaseModel):
    order_number: str
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class MockPaymentIn(BaseModel):
    order_number: str
    access_token: str
    succeed: bool = True


class CodOtpVerifyIn(BaseModel):
    phone: str
    code: str


# ----------------------------------------------------------------- orders
class OrderItemOut(ORM):
    id: str
    product_id: str | None
    product_name: str
    sku: str
    size: str
    image_url: str
    quantity: int
    unit_price: int
    addon_unit_price: int
    customization: dict
    gst_rate: float
    line_total: int


class OrderEventOut(ORM):
    status: str
    note: str
    created_at: datetime


class OrderOut(ORM):
    id: str
    order_number: str
    access_token: str
    customer_name: str
    customer_phone: str
    customer_email: str
    ship_line1: str
    ship_line2: str
    ship_city: str
    ship_state: str
    ship_pincode: str
    payment_method: str
    payment_status: str
    status: str
    subtotal: int
    shipping_fee: int
    cod_fee: int
    taxable_value: int
    cgst: int
    sgst: int
    igst: int
    total: int
    courier_name: str
    awb_code: str
    tracking_url: str
    invoice_number: str | None
    expected_dispatch_date: date | None
    created_at: datetime
    items: list[OrderItemOut]
    events: list[OrderEventOut]


class OrderSummary(ORM):
    id: str
    order_number: str
    customer_name: str
    customer_phone: str
    ship_pincode: str
    payment_method: str
    payment_status: str
    status: str
    total: int
    created_at: datetime
    item_count: int = 0
    needs_tailoring: bool = False


class StatusUpdateIn(BaseModel):
    status: str
    note: str = ""


class CheckoutOut(BaseModel):
    order: OrderOut
    payment: dict | None


# ----------------------------------------------------------------- consultations
class ConsultationIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str
    slot_date: date
    slot_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    language: str = Field(min_length=2, max_length=30)
    channel: ConsultationChannel = ConsultationChannel.WHATSAPP
    product_ids: list[str] = Field(default_factory=list, max_length=10)
    notes: str = Field(default="", max_length=1000)


class ConsultationOut(ORM):
    id: str
    name: str
    phone: str
    slot_date: date
    slot_time: str
    language: str
    channel: str
    product_ids: list
    notes: str
    status: str
    meeting_link: str
    created_at: datetime


class ConsultationUpdateIn(BaseModel):
    status: str | None = None
    meeting_link: str | None = Field(default=None, max_length=255)


# ----------------------------------------------------------------- admin
class CodPincodeIn(BaseModel):
    pincode: str
    reason: str = "High RTO"


class CodPincodeOut(ORM):
    pincode: str
    reason: str
    created_at: datetime


class SettingsUpdateIn(BaseModel):
    values: dict[str, int | bool]


class StudioGenerateIn(BaseModel):
    preset: StudioPreset
    count: int = Field(default=2, ge=1, le=4)


class StudioApproveIn(BaseModel):
    product_id: str
    make_primary: bool = True
    alt: str = ""


class StudioCandidateOut(ORM):
    id: str
    preset: str
    prompt: str
    image_url: str
    provider: str
    fidelity: dict
    status: str
    published_product_id: str | None
    created_at: datetime


class StudioJobOut(ORM):
    id: str
    product_id: str | None
    raw_image_url: str
    analysis: dict
    analysis_source: str
    created_at: datetime
    candidates: list[StudioCandidateOut]
    warning: str = ""


class NotificationOut(ORM):
    id: str
    channel: str
    recipient: str
    template: str
    payload: dict
    status: str
    error: str
    order_id: str | None
    created_at: datetime


# ----------------------------------------------------------------- reviews / newsletter
class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    title: str = Field(default="", max_length=120)
    body: str = Field(default="", max_length=2000)


class ReviewOut(ORM):
    id: str
    author_name: str
    rating: int
    title: str
    body: str
    verified_buyer: bool
    created_at: datetime


class ReviewSummary(BaseModel):
    average: float
    count: int
    distribution: dict[int, int]  # stars -> number of reviews
    items: list[ReviewOut]
    can_review: bool
    already_reviewed: bool


class Testimonial(ReviewOut):
    product_name: str
    product_slug: str


class AdminReviewOut(ReviewOut):
    product_name: str
    product_slug: str
    is_visible: bool


class ReviewVisibilityIn(BaseModel):
    is_visible: bool


class NewsletterIn(BaseModel):
    email: EmailStr
    source: str = Field(default="footer", max_length=40)


class SubscriberOut(ORM):
    email: str
    source: str
    is_active: bool
    created_at: datetime
