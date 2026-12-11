import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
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
  craft: 'Craft / Work',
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

  const filterPanel = facets.data && (
    <div className="space-y-6">
      {MULTI.map((k) => {
        const values = facets.data[k]
        if (!values.length) return null
        return (
          <fieldset key={k}>
            <legend className="label">{FACET_TITLES[k]}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {values.map((f) => {
                const on = selected(k).includes(f.value)
                return (
                  <button
                    key={f.value}
                    onClick={() => toggle(k, f.value)}
                    className={`chip ${on ? 'border-maroon-700 bg-maroon-700 text-white' : 'hover:border-maroon-700'}`}
                    aria-pressed={on}
                  >
                    {labelFor(k, f.value)} <span className={on ? 'text-white/70' : 'text-muted'}>{f.count}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>
        )
      })}
      <fieldset>
        <legend className="label">Price</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {PRICE_BANDS.map((b) => {
            const on = params.get('price_min') === (b.min?.toString() ?? null) && params.get('price_max') === (b.max?.toString() ?? null)
            return (
              <button key={b.label} onClick={() => setBand(b.min, b.max)} className={`chip ${on ? 'border-maroon-700 bg-maroon-700 text-white' : 'hover:border-maroon-700'}`} aria-pressed={on}>
                {b.label}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-muted">
          Range in this edit: {rupees(facets.data.price_min)} – {rupees(facets.data.price_max)}
        </p>
      </fieldset>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={params.get('in_stock') === 'true'}
          onChange={(e) => update((p) => (e.target.checked ? p.set('in_stock', 'true') : p.delete('in_stock')))}
          className="accent-maroon-700"
        />
        In stock only
      </label>
    </div>
  )

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Shop</p>
          <h1 className="text-4xl text-maroon-700 md:text-5xl">{title}</h1>
          <p className="mt-1 text-sm text-muted">{products.data?.total ?? '…'} pieces</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-outline lg:hidden" onClick={() => setShowFilters(true)}>
            <SlidersHorizontal size={16} /> Filters {active.length > 0 && `(${active.length})`}
          </button>
          <select
            className="input w-auto rounded-full"
            value={params.get('sort') ?? 'newest'}
            onChange={(e) => update((p) => p.set('sort', e.target.value))}
            aria-label="Sort"
          >
            <option value="newest">Newest</option>
            <option value="featured">Featured</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
        </div>
      </div>

      {active.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {active.map(({ k, v }) => (
            <button key={k + v} className="chip border-maroon-200 bg-maroon-50 text-maroon-700" onClick={() => toggle(k, v)}>
              {labelFor(k, v)} <X size={12} />
            </button>
          ))}
          <button className="text-xs text-muted underline" onClick={() => setParams(new URLSearchParams(params.get('q') ? { q: params.get('q')! } : {}))}>
            Clear all
          </button>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block">{filterPanel}</aside>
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
            <h2 className="text-2xl text-maroon-700">Filters</h2>
            <button onClick={() => setShowFilters(false)} aria-label="Close filters"><X /></button>
          </div>
          {filterPanel}
          <button className="btn-primary mt-6 w-full" onClick={() => setShowFilters(false)}>
            Show {products.data?.total ?? ''} pieces
          </button>
        </div>
      )}
    </div>
  )
}
