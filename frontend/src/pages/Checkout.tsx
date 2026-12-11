import { useMutation, useQuery } from '@tanstack/react-query'
import { CreditCard, ShieldCheck, Wallet } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MockPaymentModal, openRazorpay } from '../components/Payment'
import TotalsBox from '../components/Totals'
import { Empty, ErrorNote, Field, Modal, Notice } from '../components/ui'
import { useAuth } from '../context/auth'
import { useCart } from '../context/cart'
import { api } from '../lib/api'
import { describeCustomization, INDIAN_STATES, rupees } from '../lib/format'
import type { Cart, Order, PaymentInfo, PaymentMethod } from '../lib/types'

interface Address {
  full_name: string
  phone: string
  email: string
  line1: string
  line2: string
  city: string
  state: string
  pincode: string
}

const ADDRESS_KEY = 'rs.address'

export default function Checkout() {
  const { user } = useAuth()
  const { cart, cartId, reset } = useCart()
  const navigate = useNavigate()
  const [addr, setAddr] = useState<Address>(() => {
    const saved = localStorage.getItem(ADDRESS_KEY)
    return saved ? JSON.parse(saved) : { full_name: '', phone: '', email: '', line1: '', line2: '', city: '', state: '', pincode: '' }
  })
  const [method, setMethod] = useState<PaymentMethod>('PREPAID')
  const [accept, setAccept] = useState(false)
  const [codToken, setCodToken] = useState<string | null>(null)
  const [codPhone, setCodPhone] = useState<string>('')
  const [otpOpen, setOtpOpen] = useState(false)
  const [otp, setOtp] = useState('')
  const [devOtp, setDevOtp] = useState<string | null>(null)
  const [mockPay, setMockPay] = useState<{ order: Order; payment: PaymentInfo } | null>(null)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    if (user && !addr.full_name && !addr.phone) setAddr((a) => ({ ...a, full_name: user.name, phone: user.phone?.slice(-10) ?? '', email: user.email ?? '' }))
  }, [user]) // eslint-disable-line react-hooks/exhaustive-deps

  const quote = useQuery({
    queryKey: ['quote', cartId, addr.state, addr.pincode, method, cart?.items.length],
    enabled: !!cartId,
    queryFn: () =>
      api.post<Cart>('/api/cart/quote', {
        cart_id: cartId,
        state: addr.state || null,
        pincode: addr.pincode.length === 6 ? addr.pincode : null,
        payment_method: method,
      }),
  })
  const view = quote.data ?? cart
  const codAvailable = view?.cod.available ?? false

  useEffect(() => {
    if (method === 'COD' && view && !codAvailable) setMethod('PREPAID')
  }, [codAvailable, method, view])

  const sendOtp = useMutation({
    mutationFn: () => api.post<{ phone: string; dev_otp?: string }>('/api/checkout/cod/otp/send', { phone: addr.phone }),
    onSuccess: (r) => {
      setDevOtp(r.dev_otp ?? null)
      setOtp('')
      setOtpOpen(true)
    },
  })
  const verifyOtp = useMutation({
    mutationFn: () => api.post<{ cod_token: string; phone: string }>('/api/checkout/cod/otp/verify', { phone: addr.phone, code: otp }),
    onSuccess: (r) => {
      setCodToken(r.cod_token)
      setCodPhone(addr.phone)
      setOtpOpen(false)
    },
  })

  const finish = (order: Order) => {
    reset()
    localStorage.setItem(ADDRESS_KEY, JSON.stringify(addr))
    navigate(`/orders/${order.order_number}?token=${order.access_token}&placed=1`)
  }

  const place = useMutation({
    mutationFn: () =>
      api.post<{ order: Order; payment: PaymentInfo | null }>('/api/checkout', {
        cart_id: cartId,
        address: { ...addr, email: addr.email || null },
        payment_method: method,
        cod_token: method === 'COD' ? codToken : null,
        accept_policies: accept,
      }),
    onSuccess: async ({ order, payment }) => {
      if (!payment) return finish(order)
      if (payment.mock) return setMockPay({ order, payment })
      try {
        finish((await openRazorpay(order, payment)) ?? order)
      } catch (e) {
        setError(e)
      }
    },
    onError: setError,
  })

  if (!cart || cart.items.length === 0)
    return (
      <Empty title="Nothing to check out">
        <Link to="/shop" className="btn-primary mt-2">Continue shopping</Link>
      </Empty>
    )

  const set = (k: keyof Address) => (e: { target: { value: string } }) => setAddr({ ...addr, [k]: e.target.value })
  const phoneVerified = codToken && codPhone === addr.phone
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (method === 'COD' && !phoneVerified) return sendOtp.mutate()
    place.mutate()
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 lg:px-8">
      <ol className="mb-8 flex flex-wrap items-center gap-3 text-[11px] tracking-[0.18em] uppercase">
        <li className="text-emerald-800">1 Bag</li>
        <li aria-hidden className="h-px w-10 bg-gold-500" />
        <li className="font-semibold text-maroon-700">2 Delivery & payment</li>
        <li aria-hidden className="h-px w-10 bg-line" />
        <li className="text-muted">3 Confirmed</li>
      </ol>
      <h1 className="text-4xl md:text-5xl">
        Where shall we <span className="italic text-maroon-700">deliver</span>?
      </h1>
      {!user && (
        <p className="mt-1 text-sm text-muted">
          Checking out as a guest. <Link to="/login?next=/checkout" className="underline">Sign in</Link> to track orders and reuse measurements.
        </p>
      )}
      <form onSubmit={submit} className="mt-8 grid gap-10 lg:grid-cols-[1fr_420px]">
        <div className="space-y-8">
          <section className="card space-y-5 p-6 md:p-8">
            <h2 className="text-xs tracking-[0.24em] text-gold-700 uppercase">Delivery address</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name"><input className="input" required value={addr.full_name} onChange={set('full_name')} autoComplete="name" /></Field>
              <Field label="Mobile number" hint="Used for delivery updates on WhatsApp">
                <input className="input" required inputMode="tel" value={addr.phone} onChange={set('phone')} autoComplete="tel-national" placeholder="10-digit mobile" />
              </Field>
              <Field label="Email (optional, for invoice)"><input className="input" type="email" value={addr.email} onChange={set('email')} autoComplete="email" /></Field>
              <Field label="PIN code"><input className="input" required inputMode="numeric" maxLength={6} value={addr.pincode} onChange={(e) => setAddr({ ...addr, pincode: e.target.value.replace(/\D/g, '') })} autoComplete="postal-code" /></Field>
              <div className="sm:col-span-2"><Field label="House / street"><input className="input" required value={addr.line1} onChange={set('line1')} autoComplete="address-line1" /></Field></div>
              <div className="sm:col-span-2"><Field label="Area / landmark (optional)"><input className="input" value={addr.line2} onChange={set('line2')} autoComplete="address-line2" /></Field></div>
              <Field label="City"><input className="input" required value={addr.city} onChange={set('city')} autoComplete="address-level2" /></Field>
              <Field label="State">
                <select className="input" required value={addr.state} onChange={set('state')}>
                  <option value="">Select state</option>
                  {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
            </div>
          </section>

          <section className="card space-y-3 p-6 md:p-8">
            <h2 className="text-xs tracking-[0.24em] text-gold-700 uppercase">Payment</h2>
            <label className={`flex cursor-pointer items-start gap-3 border p-4 transition ${method === 'PREPAID' ? 'border-maroon-700 bg-ivory shadow-[inset_3px_0_0_var(--color-maroon-700)]' : 'border-line'}`}>
              <input type="radio" name="pm" className="mt-1 accent-maroon-700" checked={method === 'PREPAID'} onChange={() => setMethod('PREPAID')} />
              <div>
                <p className="flex items-center gap-2 font-medium"><CreditCard size={16} /> Pay online</p>
                <p className="text-xs text-muted">UPI, cards, net banking and wallets via Razorpay.</p>
              </div>
            </label>
            <label className={`flex items-start gap-3 border p-4 transition ${!codAvailable ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${method === 'COD' ? 'border-maroon-700 bg-ivory shadow-[inset_3px_0_0_var(--color-maroon-700)]' : 'border-line'}`}>
              <input type="radio" name="pm" className="mt-1 accent-maroon-700" disabled={!codAvailable} checked={method === 'COD'} onChange={() => setMethod('COD')} />
              <div>
                <p className="flex items-center gap-2 font-medium"><Wallet size={16} /> Cash on Delivery</p>
                <p className="text-xs text-muted">We'll verify your mobile number with a one-time code.</p>
                {!codAvailable && view?.cod.reasons.map((r) => <p key={r} className="mt-1 text-xs text-red-700">{r}</p>)}
                {method === 'COD' && phoneVerified && <p className="mt-1 flex items-center gap-1 text-xs text-emerald-800"><ShieldCheck size={12} /> Number verified</p>}
              </div>
            </label>
          </section>

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 accent-maroon-700" checked={accept} onChange={(e) => setAccept(e.target.checked)} required />
            <span>
              I agree to the <Link to="/policies/returns" target="_blank" className="underline">return & exchange policy</Link> (custom-tailored pieces are made for you and can't be returned unless faulty) and the{' '}
              <Link to="/policies/privacy" target="_blank" className="underline">privacy policy</Link>.
            </span>
          </label>
        </div>

        <aside className="card h-fit space-y-5 p-6 md:p-8 lg:sticky lg:top-32">
          <h2 className="text-3xl">Your <span className="italic">trousseau</span></h2>
          <div className="gold-rule-light" />
          <ul className="space-y-3">
            {cart.items.map((l) => (
              <li key={l.id} className="flex gap-4 text-sm">
                <div className="arch h-20 w-14 shrink-0 overflow-hidden bg-sand">{l.product.image && <img src={l.product.image} alt="" className="h-full w-full object-cover" />}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-base">{l.product.name}</p>
                  <p className="text-xs text-muted">{l.size === 'FREE' ? 'Free size' : `Size ${l.size}`} × {l.quantity}</p>
                  {describeCustomization(l.customization as Record<string, unknown>).slice(0, 2).map((d) => <p key={d} className="text-xs text-muted">{d}</p>)}
                </div>
                <span>{rupees(l.line_total)}</span>
              </li>
            ))}
          </ul>
          {view && <TotalsBox totals={view.totals} note={addr.state ? undefined : 'Select your state to see the CGST/SGST or IGST split.'} />}
          <ErrorNote error={error ?? sendOtp.error} />
          <button className="btn-primary w-full" disabled={place.isPending || sendOtp.isPending}>
            {place.isPending ? 'Placing order…' : method === 'COD' ? (phoneVerified ? `Place COD order · ${view ? rupees(view.totals.total) : ''}` : 'Verify number & place order') : `Pay ${view ? rupees(view.totals.total) : ''}`}
          </button>
        </aside>
      </form>

      <Modal open={otpOpen} onClose={() => setOtpOpen(false)} title="Verify your number">
        <p className="text-sm text-muted">Enter the 6-digit code sent to +91 {addr.phone.slice(-10)}.</p>
        {devOtp && <Notice tone="warn">Sandbox mode: no SMS/WhatsApp provider is connected. Your code is <b>{devOtp}</b>.</Notice>}
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            verifyOtp.mutate()
          }}
        >
          <input className="input text-center text-lg tracking-[0.4em]" inputMode="numeric" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} autoFocus aria-label="OTP" />
          <button className="btn-primary" disabled={otp.length !== 6 || verifyOtp.isPending}>Verify</button>
        </form>
        <div className="mt-2"><ErrorNote error={verifyOtp.error} /></div>
        <button className="mt-3 text-xs text-maroon-700 underline" onClick={() => sendOtp.mutate()}>Resend code</button>
      </Modal>

      <MockPaymentModal order={mockPay?.order ?? null} payment={mockPay?.payment ?? null} onDone={(o) => mockPay && finish(o ?? mockPay.order)} />
    </div>
  )
}
