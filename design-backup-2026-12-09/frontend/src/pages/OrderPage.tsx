import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, FileText, PartyPopper, Truck } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { MockPaymentModal, openRazorpay } from '../components/Payment'
import { ErrorNote, Notice, PageLoader } from '../components/ui'
import { api, openPdf } from '../lib/api'
import { describeCustomization, formatDate, PIPELINE, rupees, STATUS_LABELS } from '../lib/format'
import type { Order, OrderStatus, PaymentInfo } from '../lib/types'

export function OrderTracker({ order }: { order: Order }) {
  if (order.status === 'CANCELLED') return <Notice tone="warn">This order was cancelled.</Notice>
  if (order.status === 'PENDING_PAYMENT') return <Notice tone="warn">We're waiting for your payment to confirm this order.</Notice>
  const current = PIPELINE.indexOf(order.status)
  const when = (s: OrderStatus) => order.events.find((e) => e.status === s)?.created_at
  return (
    <ol className="grid gap-4 sm:grid-cols-6">
      {PIPELINE.map((s, i) => {
        const done = i <= current
        const at = when(s)
        return (
          <li key={s} className="relative flex gap-3 sm:flex-col sm:items-center sm:text-center">
            {i < PIPELINE.length - 1 && (
              <span className={`absolute top-4 left-4 hidden h-0.5 w-full sm:block ${i < current ? 'bg-maroon-700' : 'bg-ink/10'}`} />
            )}
            <span className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${done ? 'border-maroon-700 bg-maroon-700 text-white' : 'border-ink/20 bg-ivory text-muted'}`}>
              {done ? <Check size={16} /> : i + 1}
            </span>
            <div>
              <p className={`text-sm ${i === current ? 'font-semibold text-maroon-700' : done ? '' : 'text-muted'}`}>{STATUS_LABELS[s]}</p>
              {at && <p className="text-[11px] text-muted">{formatDate(at, true)}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export default function OrderPage() {
  const { orderNumber } = useParams()
  const [params] = useSearchParams()
  const token = params.get('token') ?? undefined
  const qc = useQueryClient()
  const [payError, setPayError] = useState<unknown>(null)
  const [mock, setMock] = useState<PaymentInfo | null>(null)
  const { data: order, isLoading, error } = useQuery({
    queryKey: ['order', orderNumber, token],
    queryFn: () => api.get<Order>(`/api/orders/${orderNumber}`, { token }),
    refetchInterval: (q) => (q.state.data?.status === 'PENDING_PAYMENT' ? 5000 : 60_000),
  })

  if (isLoading) return <PageLoader />
  if (error || !order) return <div className="mx-auto max-w-xl px-4 py-20"><ErrorNote error={error ?? 'Order not found'} /></div>

  const refresh = (o: Order | null) => {
    setMock(null)
    if (o) qc.setQueryData(['order', orderNumber, token], o)
    else qc.invalidateQueries({ queryKey: ['order', orderNumber] })
  }
  const pay = async () => {
    setPayError(null)
    try {
      const payment = await api.post<PaymentInfo>(`/api/orders/${order.order_number}/payment${token ? `?token=${token}` : ''}`)
      if (payment.mock) return setMock(payment)
      refresh(await openRazorpay(order, payment))
    } catch (e) {
      setPayError(e)
    }
  }
  const invoice = () =>
    openPdf(`/api/orders/${order.order_number}/invoice.pdf${token ? `?token=${token}` : ''}`).catch(setPayError)

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      {params.get('placed') && order.status !== 'PENDING_PAYMENT' && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl bg-maroon-700 p-5 text-ivory">
          <PartyPopper className="text-gold-300" />
          <div>
            <p className="font-display text-2xl">Thank you, {order.customer_name.split(' ')[0]}!</p>
            <p className="text-sm text-ivory/80">Your order is confirmed. We'll send updates on WhatsApp at every stage. Bookmark this page to track it.</p>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Order {order.order_number}</p>
          <h1 className="text-4xl text-maroon-700">{STATUS_LABELS[order.status]}</h1>
          <p className="text-sm text-muted">
            Placed {formatDate(order.created_at, true)}
            {order.expected_dispatch_date && order.status !== 'DELIVERED' && order.status !== 'CANCELLED' && <> · Expected dispatch by {formatDate(order.expected_dispatch_date)}</>}
          </p>
        </div>
        <div className="flex gap-2">
          {order.status === 'PENDING_PAYMENT' && order.payment_method === 'PREPAID' && (
            <button className="btn-primary" onClick={pay}>Pay {rupees(order.total)}</button>
          )}
          {order.invoice_number && (
            <button className="btn-outline" onClick={invoice}><FileText size={16} /> GST invoice</button>
          )}
        </div>
      </div>
      <div className="mt-2"><ErrorNote error={payError} /></div>

      <section className="card mt-8 p-6">
        <OrderTracker order={order} />
        {order.awb_code && (
          <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl bg-sand/60 p-4 text-sm">
            <Truck size={18} className="text-maroon-700" />
            <span>{order.courier_name} · AWB <b>{order.awb_code}</b></span>
            {order.tracking_url && <a href={order.tracking_url} target="_blank" rel="noreferrer" className="text-maroon-700 underline">Track shipment</a>}
          </div>
        )}
      </section>

      <div className="mt-8 grid gap-8 md:grid-cols-[1fr_300px]">
        <section className="card divide-y divide-ink/10 p-5">
          {order.items.map((it) => (
            <div key={it.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
              <div className="h-24 w-18 shrink-0 overflow-hidden rounded-lg bg-sand">{it.image_url && <img src={it.image_url} alt="" className="h-full w-full object-cover" />}</div>
              <div className="flex-1 text-sm">
                <p className="font-medium">{it.product_name}</p>
                <p className="text-xs text-muted">{it.size === 'FREE' ? 'Free size' : `Size ${it.size}`} × {it.quantity} · GST {it.gst_rate}%</p>
                {describeCustomization(it.customization as Record<string, unknown>).map((d) => <p key={d} className="text-xs text-muted">{d}</p>)}
              </div>
              <span className="text-sm font-medium">{rupees(it.line_total)}</span>
            </div>
          ))}
        </section>
        <aside className="space-y-4">
          <div className="card space-y-1 p-5 text-sm">
            <p className="label">Deliver to</p>
            <p className="font-medium">{order.customer_name}</p>
            <p>{order.ship_line1}{order.ship_line2 && `, ${order.ship_line2}`}</p>
            <p>{order.ship_city}, {order.ship_state} {order.ship_pincode}</p>
            <p className="text-muted">{order.customer_phone}</p>
          </div>
          <div className="card space-y-1 p-5 text-sm">
            <p className="label">Payment</p>
            <p>{order.payment_method === 'COD' ? 'Cash on Delivery' : 'Paid online'} · {order.payment_status.replace('_', ' ').toLowerCase()}</p>
            <div className="mt-2 space-y-1 border-t border-ink/10 pt-2">
              <div className="flex justify-between"><span>Items</span><span>{rupees(order.subtotal, true)}</span></div>
              <div className="flex justify-between"><span>Shipping</span><span>{rupees(order.shipping_fee, true)}</span></div>
              {order.cod_fee > 0 && <div className="flex justify-between"><span>COD fee</span><span>{rupees(order.cod_fee, true)}</span></div>}
              <div className="flex justify-between font-semibold"><span>Total</span><span>{rupees(order.total, true)}</span></div>
              <p className="text-xs text-muted">Includes {order.igst ? `IGST ${rupees(order.igst, true)}` : `CGST ${rupees(order.cgst, true)} + SGST ${rupees(order.sgst, true)}`}</p>
            </div>
          </div>
          <Link to="/shop" className="btn-ghost w-full">Continue shopping</Link>
        </aside>
      </div>
      <MockPaymentModal order={mock ? order : null} payment={mock} onDone={refresh} />
    </div>
  )
}
