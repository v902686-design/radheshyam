import type { Category, OrderStatus } from './types'

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const inrExact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 })

/** Formats paise as rupees. */
export const rupees = (paise: number, exact = false) => (exact ? inrExact : inr).format(paise / 100)

export const CATEGORY_LABELS: Record<Category, string> = {
  SAREE: 'Sarees',
  LEHENGA: 'Lehengas',
  KURTI: 'Kurtis',
  ANARKALI: 'Anarkalis',
  SUIT_SET: 'Suit Sets',
}

export const CATEGORY_SINGULAR: Record<Category, string> = {
  SAREE: 'Saree',
  LEHENGA: 'Lehenga',
  KURTI: 'Kurti',
  ANARKALI: 'Anarkali',
  SUIT_SET: 'Suit Set',
}

export const DISPATCH_LABELS: Record<string, string> = {
  READY_TO_SHIP: 'Ready to ship',
  MADE_TO_ORDER: 'Made to order',
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'Awaiting payment',
  ORDER_PLACED: 'Order placed',
  FABRIC_ALLOCATED: 'Fabric allocated',
  STITCHING_IN_PROGRESS: 'Stitching in progress',
  QUALITY_CHECK: 'Quality check',
  DISPATCHED: 'Dispatched',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

export const PIPELINE: OrderStatus[] = [
  'ORDER_PLACED',
  'FABRIC_ALLOCATED',
  'STITCHING_IN_PROGRESS',
  'QUALITY_CHECK',
  'DISPATCHED',
  'DELIVERED',
]

export const MEASUREMENT_FIELDS = [
  { key: 'bust', label: 'Bust', hint: 'Around the fullest part of the bust' },
  { key: 'waist', label: 'Waist', hint: 'Around the natural waistline' },
  { key: 'hip', label: 'Hip', hint: 'Around the fullest part of the hips' },
  { key: 'shoulder', label: 'Shoulder', hint: 'Shoulder tip to shoulder tip across the back' },
  { key: 'sleeve_length', label: 'Sleeve length', hint: 'Shoulder tip to where the sleeve should end' },
  { key: 'front_neck_depth', label: 'Front neck depth', hint: 'Shoulder line down to the front neckline' },
  { key: 'back_neck_depth', label: 'Back neck depth', hint: 'Shoulder line down to the back neckline' },
  { key: 'outfit_length', label: 'Outfit length', hint: 'Shoulder down to where the garment should end' },
] as const

export const STANDARD_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']

export const INDIAN_STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh',
  'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand',
  'West Bengal',
]

export function formatDate(iso: string, withTime = false) {
  const d = new Date(iso.endsWith('Z') || iso.includes('+') || iso.length <= 10 ? iso : iso + 'Z')
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
    timeZone: 'Asia/Kolkata',
  })
}

export function describeCustomization(c: Record<string, unknown>): string[] {
  const out: string[] = []
  if (c.fall_pico) out.push('Fall & Pico')
  const blouse = c.blouse_option as string | undefined
  if (blouse === 'UNSTITCHED') out.push('Blouse: unstitched piece')
  if (blouse === 'STANDARD_SIZE') out.push(`Blouse: stitched, size ${c.blouse_size}`)
  if (blouse === 'CUSTOM_FIT') out.push('Blouse: custom fit')
  if (c.fit_type === 'CUSTOM') out.push('Custom fit')
  if (c.profile_name) out.push(`Measurements: ${c.profile_name}`)
  else if (c.measurements) out.push('Measurements provided')
  if (c.notes) out.push(`Note: ${c.notes}`)
  return out
}
