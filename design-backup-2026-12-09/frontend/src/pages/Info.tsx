import { Link, useParams } from 'react-router-dom'
import { MeasurementGuide } from '../components/MeasurementForm'
import { MEASUREMENT_FIELDS } from '../lib/format'

// NOTE: placeholder policy copy. Have it reviewed (returns, privacy under the DPDP Act, shipping) before launch.
const POLICIES: Record<string, { title: string; body: string[] }> = {
  returns: {
    title: 'Returns & exchanges',
    body: [
      'Ready-to-ship pieces in their original condition with tags can be returned or exchanged within 7 days of delivery. Raise a request on WhatsApp with your order number.',
      'Custom-tailored items (custom-fit blouses, kurtis, lehengas and suits stitched to your measurements) and sarees with fall & pico are made for you and cannot be returned, except for manufacturing defects reported within 48 hours of delivery with an unboxing video.',
      'Every garment carries an inner alteration margin. We offer one free alteration within 15 days of delivery; you cover shipping to our studio.',
      'Refunds for prepaid orders go back to the original payment method within 7 working days of quality check. COD refunds are made by bank transfer.',
    ],
  },
  shipping: {
    title: 'Shipping & Cash on Delivery',
    body: [
      'Ready-to-ship orders leave our studio within 1–3 working days. Made-to-order and custom-tailored pieces take the time shown on each product, plus about 5 days for stitching.',
      'We ship across India with tracked courier partners. Delivery estimates are shown when you enter your PIN code.',
      'Cash on Delivery is available on eligible orders after verifying your mobile number with a one-time code. It may be unavailable for some PIN codes or high-value orders.',
      'Shipping is free above ₹1,999. Prices include GST.',
    ],
  },
  privacy: {
    title: 'Privacy policy',
    body: [
      'We collect the details needed to deliver your order and provide tailoring: name, phone, address, email and, if you share them, body measurements.',
      'Measurements are used only to stitch your garments. Our tailors see your first name, garment details and measurements, never your phone number, address or payment details.',
      'Payments are processed by Razorpay; we never see or store card details. Delivery partners receive the address and phone needed to deliver.',
      'We send order updates on WhatsApp. You can ask us to delete your account and saved measurements at any time.',
    ],
  },
}

export function Policy() {
  const { slug } = useParams()
  const p = POLICIES[slug ?? '']
  if (!p) return <div className="mx-auto max-w-2xl px-4 py-20">Page not found.</div>
  return (
    <article className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-5xl text-maroon-700">{p.title}</h1>
      <div className="mt-6 space-y-4 leading-relaxed text-ink/85">
        {p.body.map((para) => <p key={para}>{para}</p>)}
      </div>
    </article>
  )
}

export function MeasurementGuidePage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <p className="eyebrow">Fit</p>
      <h1 className="text-5xl text-maroon-700">How to measure</h1>
      <p className="mt-2 max-w-2xl text-muted">Use a soft tape, measure over a well-fitting blouse or kurti, and keep the tape snug but not tight. All measurements are in inches.</p>
      <div className="mt-8 grid gap-10 md:grid-cols-[280px_1fr]">
        <div className="h-96 rounded-2xl bg-white p-4"><MeasurementGuide /></div>
        <ol className="space-y-4">
          {MEASUREMENT_FIELDS.map((f, i) => (
            <li key={f.key} className="flex gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-maroon-700 text-sm text-white">{i + 1}</span>
              <div>
                <p className="font-medium">{f.label}</p>
                <p className="text-sm text-muted">{f.hint}.</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-10 overflow-x-auto">
        <h2 className="text-3xl text-maroon-700">Standard size chart (inches)</h2>
        <table className="mt-4 w-full min-w-[520px] text-sm">
          <thead>
            <tr className="bg-maroon-700 text-left text-white">
              {['Size', 'Bust', 'Waist', 'Hip', 'Shoulder'].map((h) => <th key={h} className="p-2">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {[
              ['XS', 32, 26, 35, 13.5], ['S', 34, 28, 37, 14], ['M', 36, 30, 39, 14.5], ['L', 38, 32, 41, 15],
              ['XL', 40, 34, 43, 15.5], ['XXL', 42, 36, 45, 16], ['3XL', 44, 38, 47, 16.5],
            ].map((r) => (
              <tr key={r[0]} className="border-b border-ink/10">{r.map((c, i) => <td key={i} className="p-2">{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-6xl text-maroon-700">Lost the thread?</h1>
      <p className="mt-3 text-muted">That page doesn't exist.</p>
      <Link to="/" className="btn-primary mt-6">Back to the boutique</Link>
    </div>
  )
}
