import { Clock, Minus, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCart } from '../context/cart'
import { describeCustomization, rupees } from '../lib/format'
import type { CartLine } from '../lib/types'
import { Drawer, ErrorNote } from './ui'

export function ReservationTimer({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    setLeft(seconds)
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [seconds])
  const mm = Math.floor(left / 60)
  const ss = String(left % 60).padStart(2, '0')
  return (
    <span className="inline-flex items-center gap-1 text-xs text-gold-700">
      <Clock size={12} /> {left > 0 ? `Held for you · ${mm}:${ss}` : 'Hold expired, refresh your bag'}
    </span>
  )
}

export function CartLineRow({ line, compact = false }: { line: CartLine; compact?: boolean }) {
  const { updateQty, removeItem } = useCart()
  const [error, setError] = useState<unknown>(null)
  const run = (fn: () => Promise<void>) => fn().then(() => setError(null)).catch(setError)
  return (
    <div className="flex gap-3 py-4">
      <Link to={`/p/${line.product.slug}`} className="arch h-28 w-20 shrink-0 overflow-hidden bg-sand">
        {line.product.image && <img src={line.product.image} alt="" className="h-full w-full object-cover" />}
      </Link>
      <div className="min-w-0 flex-1 text-sm">
        <div className="flex justify-between gap-2">
          <Link to={`/p/${line.product.slug}`} className="font-display text-base hover:text-maroon-700">
            {line.product.name}
          </Link>
          <span className="shrink-0 font-semibold">{rupees(line.line_total)}</span>
        </div>
        <p className="mt-0.5 text-xs text-muted">Size {line.size === 'FREE' ? 'Free size' : line.size}</p>
        {describeCustomization(line.customization as Record<string, unknown>).map((d) => (
          <p key={d} className="text-xs text-muted">{d}</p>
        ))}
        {line.addon_unit_price > 0 && <p className="text-xs text-muted">Includes add-ons of {rupees(line.addon_unit_price)} each</p>}
        {line.reserved_seconds != null && <ReservationTimer seconds={line.reserved_seconds} />}
        {!line.available && <p className="text-xs font-medium text-red-700">No longer available. Please remove it.</p>}
        <div className="mt-2 flex items-center gap-3">
          {!compact && !line.product.is_one_of_one && (
            <div className="flex items-center border border-line">
              <button className="p-1.5" aria-label="Decrease" disabled={line.quantity <= 1} onClick={() => run(() => updateQty(line.id, line.quantity - 1))}>
                <Minus size={14} />
              </button>
              <span className="w-6 text-center text-xs">{line.quantity}</span>
              <button className="p-1.5" aria-label="Increase" onClick={() => run(() => updateQty(line.id, line.quantity + 1))}>
                <Plus size={14} />
              </button>
            </div>
          )}
          <button className="inline-flex items-center gap-1 text-xs text-muted hover:text-red-700" onClick={() => run(() => removeItem(line.id))}>
            <Trash2 size={13} /> Remove
          </button>
        </div>
        {error != null && <div className="mt-2"><ErrorNote error={error} /></div>}
      </div>
    </div>
  )
}

export default function CartDrawer() {
  const { cart, drawerOpen, setDrawerOpen } = useCart()
  const navigate = useNavigate()
  const items = cart?.items ?? []
  return (
    <Drawer
      open={drawerOpen}
      onClose={() => setDrawerOpen(false)}
      title="Your bag"
      footer={
        items.length > 0 && cart ? (
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span>Subtotal (incl. GST)</span>
              <span className="font-semibold">{rupees(cart.totals.subtotal)}</span>
            </div>
            <button
              className="btn-primary w-full"
              onClick={() => {
                setDrawerOpen(false)
                navigate('/checkout')
              }}
            >
              Checkout
            </button>
            <button className="btn-ghost w-full" onClick={() => { setDrawerOpen(false); navigate('/bag') }}>
              View bag
            </button>
          </div>
        ) : undefined
      }
    >
      {items.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-display text-3xl text-maroon-700">Your bag is <span className="italic">empty</span></p>
          <Link to="/shop" className="btn-outline mt-4" onClick={() => setDrawerOpen(false)}>
            Explore the collection
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-line">
          {items.map((l) => (
            <CartLineRow key={l.id} line={l} compact />
          ))}
        </div>
      )}
    </Drawer>
  )
}
