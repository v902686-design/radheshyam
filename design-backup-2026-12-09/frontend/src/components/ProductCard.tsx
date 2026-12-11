import { Link } from 'react-router-dom'
import { DISPATCH_LABELS, rupees } from '../lib/format'
import type { ProductCard as Card } from '../lib/types'
import { Badge } from './ui'

export function Price({ price, compareAt, large = false }: { price: number; compareAt?: number | null; large?: boolean }) {
  const off = compareAt && compareAt > price ? Math.round((1 - price / compareAt) * 100) : 0
  return (
    <div className="flex items-baseline gap-2">
      <span className={large ? 'text-2xl font-semibold' : 'font-semibold'}>{rupees(price)}</span>
      {off > 0 && (
        <>
          <span className="text-sm text-muted line-through">{rupees(compareAt!)}</span>
          <span className="text-xs font-medium text-emerald-700">{off}% off</span>
        </>
      )}
    </div>
  )
}

export default function ProductCard({ p }: { p: Card }) {
  return (
    <Link to={`/p/${p.slug}`} className="group block">
      <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-sand">
        {p.image && (
          <img
            src={p.image}
            alt={p.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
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
        <div className="absolute top-2 left-2 flex flex-col gap-1">
          {p.is_one_of_one && <Badge tone="gold">One of a kind</Badge>}
          {p.is_new_arrival && <Badge tone="maroon">New</Badge>}
        </div>
        {!p.in_stock && (
          <div className="absolute inset-x-0 bottom-0 bg-ink/70 py-1.5 text-center text-xs font-medium text-white">Sold out</div>
        )}
      </div>
      <div className="mt-3 space-y-1">
        <p className="text-[11px] tracking-wide text-muted uppercase">
          {p.fabric} · {p.craft} · {DISPATCH_LABELS[p.dispatch_type]}
        </p>
        <h3 className="font-sans text-sm leading-snug font-medium text-ink group-hover:text-maroon-700">{p.name}</h3>
        <Price price={p.price} compareAt={p.compare_at_price} />
      </div>
    </Link>
  )
}
