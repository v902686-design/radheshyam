export type Role = 'CUSTOMER' | 'ADMIN' | 'TAILOR'
export type Category = 'SAREE' | 'LEHENGA' | 'KURTI' | 'ANARKALI' | 'SUIT_SET'
export type DispatchType = 'READY_TO_SHIP' | 'MADE_TO_ORDER'
export type PaymentMethod = 'PREPAID' | 'COD'
export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'ORDER_PLACED'
  | 'FABRIC_ALLOCATED'
  | 'STITCHING_IN_PROGRESS'
  | 'QUALITY_CHECK'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'CANCELLED'

export interface User {
  id: string
  name: string
  email: string | null
  phone: string | null
  role: Role
}

export interface TokenResponse {
  access_token: string
  refresh_token: string
  user: User
}

export interface ProductImage {
  id: string
  url: string
  kind: 'LOOKBOOK' | 'RAW' | 'DETAIL'
  alt: string
  sort_order: number
  is_ai_generated: boolean
}

export interface ProductCard {
  id: string
  slug: string
  sku: string
  name: string
  category: Category
  fabric: string
  craft: string
  occasion: string
  color: string
  color_hex: string
  price: number
  compare_at_price: number | null
  dispatch_type: DispatchType
  is_one_of_one: boolean
  is_new_arrival: boolean
  image: string | null
  hover_image: string | null
  in_stock: boolean
  rating_avg: number
  rating_count: number
}

export interface VariantPublic {
  id: string
  size: string
  in_stock: boolean
  low_stock: boolean
  reserved: boolean
}

export interface ProductDetail extends ProductCard {
  description: string
  wash_care: string
  fabric_notes: string
  alteration_notes: string
  dispatch_days: number
  supports_custom_fit: boolean
  collection: string
  images: ProductImage[]
  variants: VariantPublic[]
  whatsapp_link: string
}

export interface ProductPage {
  items: ProductCard[]
  total: number
  page: number
  page_size: number
}

export interface FacetValue {
  value: string
  count: number
}

export interface Facets {
  category: FacetValue[]
  fabric: FacetValue[]
  craft: FacetValue[]
  occasion: FacetValue[]
  color: FacetValue[]
  dispatch_type: FacetValue[]
  price_min: number
  price_max: number
}

export interface Measurements {
  bust: number
  waist: number
  hip: number
  shoulder: number
  sleeve_length: number
  front_neck_depth: number
  back_neck_depth: number
  outfit_length: number
}

export interface MeasurementProfile extends Measurements {
  id: string
  name: string
  notes: string
  updated_at: string
}

export interface Customization {
  fall_pico?: boolean
  blouse_option?: 'NONE' | 'UNSTITCHED' | 'STANDARD_SIZE' | 'CUSTOM_FIT'
  blouse_size?: string
  fit_type?: 'STANDARD' | 'CUSTOM'
  measurements?: Measurements
  profile_name?: string
  notes?: string
}

export interface CartLine {
  id: string
  product: ProductCard
  variant_id: string
  size: string
  quantity: number
  customization: Customization
  unit_price: number
  addon_unit_price: number
  line_total: number
  gst_rate: number
  reserved_seconds: number | null
  available: boolean
}

export interface Totals {
  subtotal: number
  shipping_fee: number
  cod_fee: number
  taxable_value: number
  cgst: number
  sgst: number
  igst: number
  tax_total: number
  total: number
  is_intra_state: boolean
}

export interface Cart {
  id: string
  items: CartLine[]
  totals: Totals
  cod: { available: boolean; reasons: string[]; otp_required: boolean }
}

export interface OrderItem {
  id: string
  product_id: string | null
  product_name: string
  sku: string
  size: string
  image_url: string
  quantity: number
  unit_price: number
  addon_unit_price: number
  customization: Customization
  gst_rate: number
  line_total: number
}

export interface OrderEvent {
  status: OrderStatus
  note: string
  created_at: string
}

export interface Order {
  id: string
  order_number: string
  access_token: string
  customer_name: string
  customer_phone: string
  customer_email: string
  ship_line1: string
  ship_line2: string
  ship_city: string
  ship_state: string
  ship_pincode: string
  payment_method: PaymentMethod
  payment_status: string
  status: OrderStatus
  subtotal: number
  shipping_fee: number
  cod_fee: number
  taxable_value: number
  cgst: number
  sgst: number
  igst: number
  total: number
  courier_name: string
  awb_code: string
  tracking_url: string
  invoice_number: string | null
  expected_dispatch_date: string | null
  created_at: string
  items: OrderItem[]
  events: OrderEvent[]
}

export interface OrderSummary {
  id: string
  order_number: string
  customer_name: string
  customer_phone: string
  ship_pincode: string
  payment_method: PaymentMethod
  payment_status: string
  status: OrderStatus
  total: number
  created_at: string
  item_count: number
  needs_tailoring: boolean
}

export interface PaymentInfo {
  provider: 'razorpay'
  mock: boolean
  key_id: string
  razorpay_order_id: string
  amount: number
  currency: string
  name: string
  prefill: { name: string; contact: string; email: string }
}

export interface PincodeResult {
  pincode: string
  serviceable: boolean
  cod_available: boolean
  estimated_days: number | null
  estimated_delivery_date?: string
  courier: string | null
}

export interface Consultation {
  id: string
  name: string
  phone: string
  slot_date: string
  slot_time: string
  language: string
  channel: 'WHATSAPP' | 'GOOGLE_MEET'
  product_ids: string[]
  notes: string
  status: string
  meeting_link: string
  created_at: string
}

export interface AdminProduct {
  id: string
  sku: string
  slug: string
  name: string
  description: string
  category: Category
  fabric: string
  craft: string
  occasion: string
  color: string
  color_hex: string
  price: number
  compare_at_price: number | null
  dispatch_type: DispatchType
  dispatch_days: number
  is_one_of_one: boolean
  wash_care: string
  fabric_notes: string
  alteration_notes: string
  gst_rule: 'APPAREL_SLAB' | 'FLAT_5' | 'FLAT_18'
  hsn_code: string
  weight_grams: number
  supports_custom_fit: boolean
  is_active: boolean
  is_featured: boolean
  is_new_arrival: boolean
  collection: string
  images: ProductImage[]
  variants: { id: string; size: string; stock: number }[]
}

export interface Fidelity {
  color_fidelity: number
  pattern_fidelity: number
  embroidery_fidelity: number
  overall: number
  issues: string[]
  recommendation: 'APPROVE' | 'REVIEW' | 'REJECT'
  source: string
}

export interface StudioCandidate {
  id: string
  preset: string
  prompt: string
  image_url: string
  provider: string
  fidelity: Fidelity
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  published_product_id: string | null
  created_at: string
}

export interface GarmentAnalysis {
  category: string
  fabric_type: string
  weave: string
  embroidery_details: string
  zari_details: string
  border_description: string
  motifs: string[]
  dominant_colors: { name: string; hex: string }[]
  neckline: string
  sleeve_style: string
  silhouette: string
  suggested_title: string
  suggested_description: string
  must_preserve: string[]
  photo_quality_notes: string
}

export interface StudioJob {
  id: string
  product_id: string | null
  raw_image_url: string
  analysis: GarmentAnalysis
  analysis_source: string
  created_at: string
  candidates: StudioCandidate[]
  warning: string
}

export interface PublicConfig {
  brand: string
  business_state: string
  whatsapp_number: string
  integrations: Record<'payments' | 'shipping' | 'whatsapp' | 'ai', string>
  dev_mode: boolean
  social?: Partial<Record<'instagram' | 'facebook' | 'youtube' | 'pinterest' | 'x', string>>
}

export interface Review {
  id: string
  author_name: string
  rating: number
  title: string
  body: string
  verified_buyer: boolean
  created_at: string
}

export interface ReviewSummary {
  average: number
  count: number
  distribution: Record<string, number>
  items: Review[]
  can_review: boolean
  already_reviewed: boolean
}

export interface Testimonial extends Review {
  product_name: string
  product_slug: string
}

export interface AdminReview extends Testimonial {
  is_visible: boolean
}

export interface Subscriber {
  email: string
  source: string
  is_active: boolean
  created_at: string
}
