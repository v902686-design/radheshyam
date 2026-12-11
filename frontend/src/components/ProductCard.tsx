import { Link } from 'react-router-dom'
import { DISPATCH_LABELS, rupees } from '../lib/format'
import type { ProductCard as Card } from '../lib/types'
import { Badge, Stars } from './ui'

export function Price({ price, compareAt, large = false }: { price: number; compareAt?: number | null; large?: boolean }) {
  const off = compareAt && compareAt > price ? Math.round((1 - price / compareAt) * 100) : 0
  return (
    <div className="flex items-baseline gap-2">
      <span className={large ? 'font-display text-3xl' : 'text-[15px]'}>{rupees(price)}</span>
      {off > 0 && (
        <>
          <span className="text-sm text-muted line-through">{rupees(compareAt!)}</span>
          <span className="text-xs font-medium text-emerald-800">{off}% off</span>
        </>
      )}
    </div>
  )
}

export default function ProductCard({ p }: { p: Card }) {
  return (
    <Link to={`/p/${p.slug}`} className="group block">
      <div className="relative aspect-[3/4] overflow-hidden bg-sand" style={{ backgroundColor: `${p.color_hex}33` }}>
        {p.image && (
          <img
            src={p.image}
            alt={p.name}
            loading="lazy"
            className="h-full w-full object-cover mix-blend-multiply transition duration-700 group-hover:scale-[1.04]"
          />
        )}
        {p.hover_image && (
          <img
            src={p.hover_image}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover opacity-0 transition duration-500 group-hover:opacity-100"
          />
        )}
        <div className="absolute top-3 left-3 flex flex-col items-start gap-1">
          {p.is_one_of_one && <Badge tone="gold">One of a kind</Badge>}
          {p.is_new_arrival && <Badge tone="maroon">New</Badge>}
        </div>
        {!p.in_stock && (
          <div className="absolute inset-x-0 bottom-0 bg-maroon-900/80 py-2 text-center text-[11px] tracking-[0.18em] text-ivory uppercase">Sold out</div>
        )}
      </div>
      <div className="mt-4 space-y-1.5">
        <p className="text-[11px] tracking-[0.14em] text-muted uppercase">
          {p.fabric} · {p.craft} · {DISPATCH_LABELS[p.dispatch_type]}
        </p>
        <h3 className="font-display text-lg leading-snug text-ink transition group-hover:text-maroon-700">{p.name}</h3>
        <Price price={p.price} compareAt={p.compare_at_price} />
        {p.rating_count > 0 && (
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <Stars value={p.rating_avg} size={12} /> {p.rating_avg.toFixed(1)} ({p.rating_count})
          </p>
        )}
      </div>
    </Link>
  )
}
