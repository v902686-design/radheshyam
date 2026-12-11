import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Scissors, Truck } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Badge, ErrorNote, Field, PageLoader } from '../../components/ui'
import { api, openPdf } from '../../lib/api'
import { describeCustomization, formatDate, MEASUREMENT_FIELDS, PIPELINE, rupees, STATUS_LABELS } from '../../lib/format'
import type { Measurements, Order, OrderStatus, OrderSummary } from '../../lib/types'
import { OrderTracker } from '../OrderPage'
import { AdminTitle } from './AdminLayout'

const STATUS_TONE: Partial<Record<OrderStatus, 'gold' | 'maroon' | 'green' | 'red' | 'neutral'>> = {
  PENDING_PAYMENT: 'gold',
  DELIVERED: 'green',
  CANCELLED: 'red',
  DISPATCHED: 'neutral',
}

export function AdminOrders() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const status = params.get('status') ?? ''
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin', 'orders', status, q],
    queryFn: () => api.get<OrderSummary[]>('/api/admin/orders', { status, q }),
  })
  return (
    <div>
      <AdminTitle title="Orders & tailoring" sub="Move orders through the workshop. Each step sends a WhatsApp update to the customer." />
      <div className="mb-4 flex flex-wrap gap-2">
        <input className="input max-w-xs" placeholder="Order no., name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={status} onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}>
          <option value="">All statuses</option>
          {(['PENDING_PAYMENT', ...PIPELINE, 'CANCELLED'] as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
      </div>
      <ErrorNote error={error} />
      {isLoading ? <PageLoader /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-sand/60 text-left text-xs text-muted uppercase">
              <tr>{['Order', 'Placed', 'Customer', 'PIN', 'Items', 'Payment', 'Status', 'Total'].map((h) => <th key={h} className="p-3">{h}</th>)}</tr>
            </thead>
            <tbody>
              {(data ?? []).map((o) => (
                <tr key={o.id} className="border-t border-ink/5 hover:bg-sand/30">
                  <td className="p-3"><Link to={`/admin/orders/${o.order_number}`} className="font-medium text-maroon-700 hover:underline">{o.order_number}</Link></td>
                  <td className="p-3 text-muted">{formatDate(o.created_at, true)}</td>
                  <td className="p-3">{o.customer_name}</td>
                  <td className="p-3">{o.ship_pincode}</td>
                  <td className="p-3">{o.item_count} {o.needs_tailoring && <Scissors size={12} className="inline text-gold-700" aria-label="Needs tailoring" />}</td>
                  <td className="p-3"><Badge tone={o.payment_method === 'COD' ? 'gold' : 'neutral'}>{o.payment_method}</Badge> <span className="text-xs text-muted">{o.payment_status.toLowerCase().replace('_', ' ')}</span></td>
                  <td className="p-3"><Badge tone={STATUS_TONE[o.status] ?? 'maroon'}>{STATUS_LABELS[o.status]}</Badge></td>
                  <td className="p-3 text-right font-semibold">{rupees(o.total)}</td>
                </tr>
              ))}
              {data?.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-muted">No orders.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function AdminOrderDetail() {
  const { orderNumber } = useParams()
  const qc = useQueryClient()
  const [note, setNote] = useState('')
  const [pdfError, setPdfError] = useState<unknown>(null)
  const key = ['admin', 'order', orderNumber]
  const { data: order, isLoading, error } = useQuery({ queryKey: key, queryFn: () => api.get<Order>(`/api/admin/orders/${orderNumber}`) })
  const onDone = (o: Order) => {
    qc.setQueryData(key, o)
    qc.invalidateQueries({ queryKey: ['admin', 'orders'] })
    setNote('')
  }
  const setStatus = useMutation({ mutationFn: (status: string) => api.post<Order>(`/api/admin/orders/${orderNumber}/status`, { status, note }), onSuccess: onDone })
  const ship = useMutation({ mutationFn: () => api.post<Order>(`/api/admin/orders/${orderNumber}/ship`), onSuccess: onDone })

  if (isLoading) return <PageLoader />
  if (error || !order) return <ErrorNote error={error} />

  const idx = PIPELINE.indexOf(order.status)
  const nextStatus = idx >= 0 && idx < PIPELINE.length - 1 ? PIPELINE[idx + 1] : null
  const closed = order.status === 'DELIVERED' || order.status === 'CANCELLED'
  const canShip = !order.awb_code && (order.status === 'QUALITY_CHECK' || order.status === 'ORDER_PLACED')
  const tailoring = order.items.some((i) => i.customization.measurements || i.customization.fall_pico || i.customization.blouse_option === 'STANDARD_SIZE')

  return (
    <div className="space-y-6">
      <AdminTitle title={order.order_number} sub={`Placed ${formatDate(order.created_at, true)} · ${order.payment_method} · ${order.payment_status.toLowerCase().replace('_', ' ')}`}>
        <div className="flex flex-wrap gap-2">
          {tailoring && <button className="btn-outline" onClick={() => openPdf(`/api/workshop/jobs/${order.order_number}/job-sheet.pdf`).catch(setPdfError)}><Scissors size={16} /> Tailor job sheet</button>}
          {order.invoice_number && <button className="btn-outline" onClick={() => openPdf(`/api/admin/orders/${order.order_number}/invoice.pdf`).catch(setPdfError)}><FileText size={16} /> Invoice {order.invoice_number}</button>}
        </div>
      </AdminTitle>
      <ErrorNote error={pdfError} />
      <div className="card p-6"><OrderTracker order={order} /></div>

      {!closed && order.status !== 'PENDING_PAYMENT' && (
        <div className="card space-y-3 p-5">
          <p className="font-medium">Update milestone</p>
          <Field label="Note for the customer (optional, sent on WhatsApp)">
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Blouse cut; embroidery touch-ups underway" />
          </Field>
          <div className="flex flex-wrap gap-2">
            {nextStatus && nextStatus !== 'DISPATCHED' && (
              <button className="btn-primary" disabled={setStatus.isPending} onClick={() => setStatus.mutate(nextStatus)}>Mark “{STATUS_LABELS[nextStatus]}”</button>
            )}
            {canShip && (
              <button className="btn-gold" disabled={ship.isPending} onClick={() => ship.mutate()}><Truck size={16} /> Create shipment & dispatch</button>
            )}
            {order.status === 'DISPATCHED' && (
              <button className="btn-primary" disabled={setStatus.isPending} onClick={() => setStatus.mutate('DELIVERED')}>Mark delivered</button>
            )}
            <button className="btn-ghost text-red-700" onClick={() => confirm('Cancel this order and return the stock?') && setStatus.mutate('CANCELLED')}>Cancel order</button>
          </div>
          <ErrorNote error={setStatus.error ?? ship.error} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="card divide-y divide-ink/10 p-5">
          {order.items.map((it) => (
            <div key={it.id} className="flex gap-4 py-4 first:pt-0">
              <div className="h-28 w-20 shrink-0 overflow-hidden rounded bg-sand">{it.image_url && <img src={it.image_url} alt="" className="h-full w-full object-cover" />}</div>
              <div className="flex-1 text-sm">
                <p className="font-medium">{it.product_name} <span className="text-muted">· {it.sku}</span></p>
                <p className="text-xs text-muted">{it.size} × {it.quantity} · GST {it.gst_rate}% · {rupees(it.line_total)}</p>
                {describeCustomization(it.customization as Record<string, unknown>).map((d) => <p key={d} className="text-xs">{d}</p>)}
                {it.customization.measurements && (
                  <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[11px]">
                    {MEASUREMENT_FIELDS.map((f) => (
                      <div key={f.key} className="rounded bg-sand/60 p-1"><span className="text-muted">{f.label}</span><br /><b>{(it.customization.measurements as Measurements)[f.key]}″</b></div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-4">
          <div className="card space-y-1 p-5 text-sm">
            <p className="label">Customer</p>
            <p className="font-medium">{order.customer_name}</p>
            <p>{order.customer_phone} {order.customer_email && `· ${order.customer_email}`}</p>
            <p>{order.ship_line1}{order.ship_line2 && `, ${order.ship_line2}`}, {order.ship_city}, {order.ship_state} {order.ship_pincode}</p>
          </div>
          <div className="card space-y-1 p-5 text-sm">
            <p className="label">Amounts</p>
            <div className="flex justify-between"><span>Items</span><span>{rupees(order.subtotal, true)}</span></div>
            <div className="flex justify-between"><span>Shipping</span><span>{rupees(order.shipping_fee, true)}</span></div>
            <div className="flex justify-between"><span>Taxable value</span><span>{rupees(order.taxable_value, true)}</span></div>
            {order.igst ? <div className="flex justify-between"><span>IGST</span><span>{rupees(order.igst, true)}</span></div> : <>
              <div className="flex justify-between"><span>CGST</span><span>{rupees(order.cgst, true)}</span></div>
              <div className="flex justify-between"><span>SGST</span><span>{rupees(order.sgst, true)}</span></div></>}
            <div className="flex justify-between font-semibold"><span>Total</span><span>{rupees(order.total, true)}</span></div>
          </div>
          {order.awb_code && (
            <div className="card p-5 text-sm"><p className="label">Shipment</p><p>{order.courier_name} · AWB {order.awb_code}</p></div>
          )}
          <div className="card p-5 text-sm">
            <p className="label">Timeline</p>
            <ul className="mt-2 space-y-2">
              {order.events.map((e, i) => (
                <li key={i}><p className="font-medium">{STATUS_LABELS[e.status]}</p><p className="text-xs text-muted">{formatDate(e.created_at, true)}{e.note && ` · ${e.note}`}</p></li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
