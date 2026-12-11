import { useMutation, useQuery } from '@tanstack/react-query'
import { MessageCircle, Ruler, Scissors, Sparkles, Truck, Video } from 'lucide-react'
import { useEffect, useState, type FormEvent, type MouseEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import CustomizeDrawer from '../components/CustomizeDrawer'
import { Price } from '../components/ProductCard'
import Reviews from '../components/Reviews'
import { Badge, ErrorNote, PageLoader, Stars } from '../components/ui'
import { useCart } from '../context/cart'
import { api } from '../lib/api'
import { CATEGORY_SINGULAR, DISPATCH_LABELS, formatDate } from '../lib/format'
import type { PincodeResult, ProductDetail, ProductImage } from '../lib/types'

function ZoomImage({ image }: { image: ProductImage }) {
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null)
  const move = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 })
  }
  return (
    <div
      className="arch relative aspect-[3/4] cursor-zoom-in overflow-hidden bg-sand outline outline-1 -outline-offset-[14px] outline-gold-500/70"
      onMouseMove={move}
      onMouseLeave={() => setZoom(null)}
    >
      <img
        src={image.url}
        alt={image.alt}
        className="h-full w-full object-cover transition-transform duration-150"
        style={zoom ? { transform: 'scale(2.2)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
      />
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1">
        {image.kind === 'DETAIL' || image.kind === 'RAW' ? <Badge>Fabric close-up</Badge> : null}
        {image.is_ai_generated && <Badge tone="gold"><Sparkles size={10} className="mr-1" />Studio image, colour-checked</Badge>}
      </div>
    </div>
  )
}

function PincodeChecker() {
  const [pin, setPin] = useState(() => localStorage.getItem('rs.pin') ?? '')
  const check = useMutation({ mutationFn: (p: string) => api.get<PincodeResult>(`/api/pincode/${p}`) })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    localStorage.setItem('rs.pin', pin)
    check.mutate(pin)
  }
  return (
    <div className="border border-line bg-white p-5">
      <p className="flex items-center gap-2 text-xs tracking-[0.18em] text-gold-700 uppercase"><Truck size={16} strokeWidth={1.5} /> Check delivery</p>
      <form onSubmit={submit} className="mt-2 flex gap-2">
        <input className="input" inputMode="numeric" maxLength={6} placeholder="6-digit PIN code" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-label="PIN code" />
        <button className="btn-outline" disabled={pin.length !== 6 || check.isPending}>Check</button>
      </form>
      {check.error && <div className="mt-2"><ErrorNote error={check.error} /></div>}
      {check.data && (
        <div className="mt-2 text-sm">
          {check.data.serviceable ? (
            <>
              <p className="text-emerald-800">Delivers to {check.data.pincode}{check.data.estimated_delivery_date && <> by about <b>{formatDate(check.data.estimated_delivery_date)}</b> after dispatch</>}.</p>
              <p className="text-xs text-muted">{check.data.cod_available ? 'Cash on Delivery available (OTP verified).' : 'Prepaid only for this PIN code.'}</p>
            </>
          ) : (
            <p className="text-red-700">Sorry, we don't deliver to this PIN code yet.</p>
          )}
        </div>
      )}
    </div>
  )
}

export default function ProductPage() {
  const { slug } = useParams()
  const { cartId, addItem, setDrawerOpen } = useCart()
  const [active, setActive] = useState(0)
  const [variantId, setVariantId] = useState<string | null>(null)
  const [customize, setCustomize] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [adding, setAdding] = useState(false)

  const { data: p, isLoading, error: loadError } = useQuery({
    queryKey: ['products', 'detail', slug, cartId],
    queryFn: () => api.get<ProductDetail>(`/api/products/${slug}`, { cart_id: cartId }),
  })

  useEffect(() => {
    setActive(0)
    if (p) {
      const firstAvailable = p.variants.find((v) => v.in_stock && !v.reserved)
      setVariantId(p.variants.length === 1 ? (firstAvailable?.id ?? null) : null)
    }
  }, [p?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading) return <PageLoader />
  if (loadError || !p) return <div className="mx-auto max-w-xl px-4 py-20"><ErrorNote error={loadError ?? 'Not found'} /></div>

  const variant = p.variants.find((v) => v.id === variantId)
  const allReserved = p.variants.every((v) => !v.in_stock || v.reserved)
  const canCustomize = p.category === 'SAREE' || p.supports_custom_fit

  const quickAdd = async () => {
    if (!variantId) return setError(new Error('Choose a size'))
    setAdding(true)
    setError(null)
    try {
      await addItem({ product_id: p.id, variant_id: variantId, customization: p.category === 'SAREE' ? { blouse_option: 'UNSTITCHED' } : { fit_type: 'STANDARD' } })
      setDrawerOpen(true)
    } catch (e) {
      setError(e)
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
      <nav className="mb-6 text-[11px] tracking-[0.14em] text-muted uppercase">
        <Link to="/shop" className="hover:underline">Shop</Link> /{' '}
        <Link to={`/shop?category=${p.category}`} className="hover:underline">{CATEGORY_SINGULAR[p.category]}</Link> / {p.name}
      </nav>
      <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr]">
        <div className="grid gap-4 md:grid-cols-[84px_1fr]">
          <div className="order-2 flex gap-2 md:order-1 md:flex-col">
            {p.images.map((img, i) => (
              <button key={img.id} onClick={() => setActive(i)} className={`h-28 w-20 shrink-0 overflow-hidden border transition ${i === active ? 'border-maroon-700' : 'border-line opacity-70 hover:opacity-100'}`} aria-label={`Image ${i + 1}`}>
                <img src={img.url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
          <div className="order-1 md:order-2">{p.images[active] && <ZoomImage image={p.images[active]} />}</div>
        </div>

        <div className="space-y-7 lg:pl-6">
          <div>
            <div className="mb-2 flex flex-wrap gap-2">
              {p.is_one_of_one && <Badge tone="gold">One of a kind</Badge>}
              <Badge tone={p.dispatch_type === 'READY_TO_SHIP' ? 'green' : 'maroon'}>
                {DISPATCH_LABELS[p.dispatch_type]} · dispatch in {p.dispatch_days} {p.dispatch_days === 1 ? 'day' : 'days'}
              </Badge>
            </div>
            <h1 className="mt-3 text-4xl leading-[1.08] text-ink md:text-5xl">{p.name}</h1>
            <p className="mt-2 text-xs tracking-wide text-muted">SKU {p.sku} · {p.fabric} · {p.craft} · {p.occasion}</p>
            {p.rating_count > 0 && (
              <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-sm text-muted hover:text-maroon-700">
                <Stars value={p.rating_avg} /> {p.rating_avg.toFixed(1)} · {p.rating_count} review{p.rating_count > 1 ? 's' : ''}
              </a>
            )}
            <div className="mt-4"><Price price={p.price} compareAt={p.compare_at_price} large /></div>
            <p className="text-xs text-muted">Inclusive of all taxes</p>
            <div className="gold-rule-light mt-6" />
          </div>

          {p.variants.length > 1 || p.variants[0]?.size !== 'FREE' ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="label">Size</span>
                <Link to="/measurement-guide" className="inline-flex items-center gap-1 text-xs text-maroon-700 underline"><Ruler size={12} /> Size & measurement guide</Link>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.variants.map((v) => {
                  const disabled = !v.in_stock || v.reserved
                  return (
                    <button
                      key={v.id}
                      disabled={disabled}
                      onClick={() => setVariantId(v.id)}
                      className={`min-w-12 border px-4 py-2.5 text-sm transition ${variantId === v.id ? 'border-maroon-700 bg-maroon-700 text-ivory' : 'border-line bg-white hover:border-maroon-700'} disabled:cursor-not-allowed disabled:border-ink/10 disabled:text-ink/30 disabled:line-through`}
                    >
                      {v.size}
                    </button>
                  )
                })}
              </div>
              {variant?.low_stock && <p className="mt-2 text-xs text-gold-700">Only a few left in {variant.size}</p>}
            </div>
          ) : (
            <p className="text-sm text-muted">Free size · {p.alteration_notes}</p>
          )}

          {allReserved && p.variants.some((v) => v.in_stock) && (
            <div className="border-l-2 border-gold-500 bg-sand px-4 py-3 text-sm">Someone is checking out this piece right now. It will be released within 10 minutes if they don't complete payment.</div>
          )}

          <ErrorNote error={error} />
          <div className="flex flex-col gap-2 sm:flex-row">
            {canCustomize && (
              <button className="btn-primary flex-1" disabled={!variantId} onClick={() => (variantId ? setCustomize(true) : setError(new Error('Choose a size')))}>
                <Scissors size={16} /> {p.category === 'SAREE' ? 'Add with Fall & Pico / blouse' : 'Customise fit & add'}
              </button>
            )}
            <button className={canCustomize ? 'btn-outline flex-1' : 'btn-primary flex-1'} disabled={!variantId || adding} onClick={quickAdd}>
              {adding ? 'Adding…' : p.category === 'SAREE' ? 'Add saree only' : 'Add in standard size'}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={p.whatsapp_link} target="_blank" rel="noreferrer" className="btn-ghost border border-line text-emerald-800 hover:bg-white">
              <MessageCircle size={16} /> Ask a stylist on WhatsApp
            </a>
            <Link to={`/video-shopping?product=${p.id}`} className="btn-ghost border border-line hover:bg-white">
              <Video size={16} /> See it live on video
            </Link>
          </div>

          <PincodeChecker />

          <div className="divide-y divide-line border-y border-line">
            {[
              ['The story', p.description],
              ['Fabric notes', p.fabric_notes],
              ['Wash & care', p.wash_care],
              ['Fit & alterations', p.alteration_notes],
            ].map(([title, body], i) =>
              body ? (
                <details key={title} className="group py-5" open={i === 0}>
                  <summary className="flex cursor-pointer list-none items-center justify-between font-display text-xl text-ink">{title}<span className="text-gold-700 transition group-open:rotate-45">+</span></summary>
                  <p className="mt-2 text-sm leading-relaxed text-ink/80">{body}</p>
                </details>
              ) : null,
            )}
          </div>
        </div>
      </div>
      <Reviews slug={p.slug} />
      <CustomizeDrawer product={p} variantId={variantId} open={customize} onClose={() => setCustomize(false)} />
    </div>
  )
}
