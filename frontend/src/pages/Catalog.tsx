import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import { PageLoader } from '../components/ui'
import { api } from '../lib/api'
import { CATEGORY_LABELS, DISPATCH_LABELS, rupees } from '../lib/format'
import type { Category, Facets, ProductPage } from '../lib/types'

const MULTI = ['category', 'fabric', 'craft', 'occasion', 'color', 'dispatch_type'] as const
type MultiKey = (typeof MULTI)[number]
const FACET_TITLES: Record<MultiKey, string> = {
  category: 'Category',
  fabric: 'Fabric',
  craft: 'Craft',
  occasion: 'Occasion',
  color: 'Colour',
  dispatch_type: 'Dispatch',
}

const PRICE_BANDS = [
  { label: 'Under ₹3,000', min: undefined, max: 300000 },
  { label: '₹3,000 – ₹10,000', min: 300000, max: 1000000 },
  { label: '₹10,000 – ₹30,000', min: 1000000, max: 3000000 },
  { label: 'Above ₹30,000', min: 3000000, max: undefined },
]

function labelFor(key: MultiKey, value: string) {
  if (key === 'category') return CATEGORY_LABELS[value as Category] ?? value
  if (key === 'dispatch_type') return DISPATCH_LABELS[value] ?? value
  return value
}

export default function Catalog() {
  const [params, setParams] = useSearchParams()
  const [showFilters, setShowFilters] = useState(false)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const selected = (k: MultiKey) => params.getAll(k)
  const page = Number(params.get('page') ?? 1)

  const query: Record<string, unknown> = {
    q: params.get('q') ?? undefined,
    sort: params.get('sort') ?? 'newest',
    price_min: params.get('price_min') ?? undefined,
    price_max: params.get('price_max') ?? undefined,
    collection: params.get('collection') ?? undefined,
    new_arrivals: params.get('new_arrivals') ?? undefined,
    in_stock: params.get('in_stock') ?? undefined,
    page,
    page_size: 24,
  }
  MULTI.forEach((k) => (query[k] = selected(k)))

  const products = useQuery({
    queryKey: ['products', 'list', params.toString()],
    queryFn: () => api.get<ProductPage>('/api/products', query),
    placeholderData: keepPreviousData,
  })
  const facets = useQuery({
    queryKey: ['products', 'facets', selected('category').join(',')],
    queryFn: () => api.get<Facets>('/api/products/facets', { category: selected('category') }),
  })

  const update = (mutate: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(params)
    mutate(next)
    next.delete('page')
    setParams(next)
  }
  const toggle = (k: MultiKey, v: string) =>
    update((p) => {
      const cur = p.getAll(k)
      p.delete(k)
      ;(cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]).forEach((x) => p.append(k, x))
    })
  const setBand = (min?: number, max?: number) =>
    update((p) => {
      const same = p.get('price_min') === (min?.toString() ?? null) && p.get('price_max') === (max?.toString() ?? null)
      p.delete('price_min')
      p.delete('price_max')
      if (!same) {
        if (min) p.set('price_min', String(min))
        if (max) p.set('price_max', String(max))
      }
    })

  const active = MULTI.flatMap((k) => selected(k).map((v) => ({ k, v })))
  const title =
    params.get('q') ? `Results for “${params.get('q')}”`
    : params.get('collection') ? `${params.get('collection')} collection`
    : selected('category').length === 1 ? CATEGORY_LABELS[selected('category')[0] as Category]
    : params.get('new_arrivals') ? 'New arrivals'
    : 'All collections'

  const priceOn = (b: (typeof PRICE_BANDS)[number]) =>
    params.get('price_min') === (b.min?.toString() ?? null) && params.get('price_max') === (b.max?.toString() ?? null)
  const activePrice = PRICE_BANDS.find(priceOn)
  const activeCount = active.length + (activePrice ? 1 : 0) + (params.get('in_stock') === 'true' ? 1 : 0)
  const isOpen = (key: string) => open[key] ?? (key === 'category' || (MULTI as readonly string[]).includes(key) && selected(key as MultiKey).length > 0 || (key === 'price' && !!activePrice))
  const flip = (key: string) => setOpen((o) => ({ ...o, [key]: !isOpen(key) }))

  const Group = ({ id, title, count, children }: { id: string; title: string; count?: number; children: React.ReactNode }) => (
    <div className="border-b border-line">
      <button className="flex w-full items-center justify-between py-4 text-left text-[11px] tracking-[0.16em] uppercase" onClick={() => flip(id)} aria-expanded={isOpen(id)}>
        <span>
          {title}
          {!!count && <span className="ml-2 text-gold-700">· {count}</span>}
        </span>
        <ChevronDown size={14} className={`text-muted transition ${isOpen(id) ? 'rotate-180' : ''}`} />
      </button>
      {isOpen(id) && <div className="pb-5">{children}</div>}
    </div>
  )
  const CheckRow = ({ on, onChange, label, count }: { on: boolean; onChange: () => void; label: string; count?: number }) => (
    <label className="flex cursor-pointer items-center gap-3 py-1.5 text-sm text-ink/85 hover:text-maroon-700">
      <input type="checkbox" checked={on} onChange={onChange} className="h-3.5 w-3.5 accent-maroon-700" />
      <span className="flex-1">{label}</span>
      {count !== undefined && <span className="text-xs text-muted">{count}</span>}
    </label>
  )

  const filterPanel = facets.data && (
    <div className="border-t border-line">
      {MULTI.map((k) => {
        const values = facets.data[k]
        if (!values.length) return null
        return (
          <Group key={k} id={k} title={FACET_TITLES[k]} count={selected(k).length}>
            {values.map((f) => (
              <CheckRow key={f.value} on={selected(k).includes(f.value)} onChange={() => toggle(k, f.value)} label={labelFor(k, f.value)} count={f.count} />
            ))}
          </Group>
        )
      })}
      <Group id="price" title="Price" count={activePrice ? 1 : 0}>
        {PRICE_BANDS.map((b) => (
          <CheckRow key={b.label} on={priceOn(b)} onChange={() => setBand(b.min, b.max)} label={b.label} />
        ))}
        <p className="mt-2 text-xs text-muted">
          In this edit: {rupees(facets.data.price_min)} – {rupees(facets.data.price_max)}
        </p>
      </Group>
      <div className="py-4">
        <CheckRow
          on={params.get('in_stock') === 'true'}
          onChange={() => update((p) => (params.get('in_stock') === 'true' ? p.delete('in_stock') : p.set('in_stock', 'true')))}
          label="In stock only"
        />
      </div>
    </div>
  )

  const clearAll = () => setParams(new URLSearchParams(params.get('q') ? { q: params.get('q')! } : {}))

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
      <nav className="mb-4 text-[11px] tracking-[0.14em] text-muted uppercase" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-maroon-700">Home</Link> <span className="mx-1.5">/</span>{' '}
        <Link to="/shop" className="hover:text-maroon-700">Shop</Link>
        {title !== 'All collections' && (<> <span className="mx-1.5">/</span> <span className="text-ink">{title}</span></>)}
      </nav>
      <div className="mb-6 flex items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="font-display text-4xl text-maroon-700 md:text-5xl">{title}</h1>
          <p className="mt-2 text-sm text-muted">{products.data?.total ?? '…'} pieces</p>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <button className="btn-outline lg:hidden" onClick={() => setShowFilters(true)}>
          <SlidersHorizontal size={15} /> Filters {activeCount > 0 && `(${activeCount})`}
        </button>
        <div className="hidden flex-1 flex-wrap items-center gap-2 lg:flex">
          {active.map(({ k, v }) => (
            <button key={k + v} className="chip border-maroon-700/30 bg-white text-maroon-700 hover:border-maroon-700" onClick={() => toggle(k, v)}>
              {labelFor(k, v)} <X size={12} />
            </button>
          ))}
          {activePrice && (
            <button className="chip border-maroon-700/30 bg-white text-maroon-700 hover:border-maroon-700" onClick={() => setBand(activePrice.min, activePrice.max)}>
              {activePrice.label} <X size={12} />
            </button>
          )}
          {activeCount > 0 && (
            <button className="ml-1 text-[11px] tracking-[0.14em] text-muted uppercase underline-offset-4 hover:text-maroon-700 hover:underline" onClick={clearAll}>
              Clear all
            </button>
          )}
        </div>
        <label className="ml-auto flex items-center gap-2 text-[11px] tracking-[0.14em] text-muted uppercase">
          Sort
          <select
            className="border-0 border-b border-line bg-transparent py-1 pr-6 text-sm tracking-normal text-ink normal-case outline-none focus:border-maroon-700"
            value={params.get('sort') ?? 'newest'}
            onChange={(e) => update((p) => p.set('sort', e.target.value))}
          >
            <option value="newest">Newest</option>
            <option value="featured">Featured</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
        </label>
      </div>

      <div className="grid gap-10 lg:grid-cols-[240px_1fr]">
        <aside className="hidden lg:block"><div className="sticky top-32">{filterPanel}</div></aside>
        <div>
          {products.isLoading ? (
            <PageLoader />
          ) : products.data && products.data.items.length > 0 ? (
            <>
              <div className={`grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 ${products.isFetching ? 'opacity-60' : ''}`}>
                {products.data.items.map((p) => (
                  <ProductCard key={p.id} p={p} />
                ))}
              </div>
              {products.data.total > products.data.page_size && (
                <div className="mt-10 flex justify-center gap-2">
                  <button className="btn-outline" disabled={page <= 1} onClick={() => { const n = new URLSearchParams(params); n.set('page', String(page - 1)); setParams(n) }}>
                    Previous
                  </button>
                  <button
                    className="btn-outline"
                    disabled={page * products.data.page_size >= products.data.total}
                    onClick={() => { const n = new URLSearchParams(params); n.set('page', String(page + 1)); setParams(n) }}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="py-20 text-center text-muted">No pieces match these filters yet. Try removing one.</div>
          )}
        </div>
      </div>

      {showFilters && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-ivory p-5 lg:hidden">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-2xl text-maroon-700">Filters</h2>
            <button onClick={() => setShowFilters(false)} aria-label="Close filters"><X /></button>
          </div>
          {filterPanel}
          {activeCount > 0 && <button className="btn-ghost mt-4 w-full" onClick={clearAll}>Clear all</button>}
          <button className="btn-primary mt-4 w-full" onClick={() => setShowFilters(false)}>
            Show {products.data?.total ?? ''} pieces
          </button>
        </div>
      )}
    </div>
  )
}
