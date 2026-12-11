import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Ruler, Scissors, Sparkles, Video } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import { api } from '../lib/api'
import { CATEGORY_LABELS, rupees } from '../lib/format'
import { Stars } from '../components/ui'
import type { Category, ProductCard as Card, ProductPage, Testimonial } from '../lib/types'

const HERO_SLIDES = [
  { eyebrow: 'Wedding season 2026–27', title: ['Woven by hand.', 'Tailored', 'to you.'], copy: 'Heirloom Banarasi and Kanjeevaram sarees, bridal lehengas and everyday handloom, stitched to your measurements.', to: '/shop?collection=Bridal', cta: 'Shop the Bridal Edit' },
  { eyebrow: 'The festive edit', title: ['Colour for', 'every', 'celebration.'], copy: 'Chanderi, georgette and bandhani for pujas, sangeets and Diwali, finished in our atelier.', to: '/shop?collection=Festive', cta: 'Shop Festive' },
  { eyebrow: 'Everyday handloom', title: ['Breathable,', 'beautiful,', 'yours.'], copy: 'Mulmul, kalamkari and chikankari made for long days and warm evenings.', to: '/shop?collection=Handloom', cta: 'Shop Handloom' },
]

const COLLECTIONS: { label: string; to: string; category: Category }[] = [
  { label: 'The Bridal Edit', to: '/shop?collection=Bridal', category: 'LEHENGA' },
  { label: 'Festive Season', to: '/shop?collection=Festive', category: 'ANARKALI' },
  { label: 'Everyday Handloom', to: '/shop?collection=Handloom', category: 'KURTI' },
]

const CATEGORY_ORDER: Category[] = ['SAREE', 'LEHENGA', 'KURTI', 'ANARKALI', 'SUIT_SET']

const discount = (p: Card) => (p.compare_at_price && p.compare_at_price > p.price ? Math.round((1 - p.price / p.compare_at_price) * 100) : 0)

/** Arched frame tinted with the garment's own colour, so the arch reads even on light studio shots. */
function ArchImage({ p, className = '', imgClass = '', delay = 0 }: { p: Card; className?: string; imgClass?: string; delay?: number }) {
  return (
    <Link
      to={`/p/${p.slug}`}
      className={`arch group relative block animate-rise overflow-hidden ${className}`}
      style={{ backgroundColor: `${p.color_hex}4d`, animationDelay: `${delay}ms` }}
    >
      {p.image && <img src={p.image} alt={p.name} className={`h-full w-full object-cover mix-blend-multiply transition duration-700 group-hover:scale-105 ${imgClass}`} />}
    </Link>
  )
}

function HeroCarousel({ looks }: { looks: Card[] }) {
  const [i, setI] = useState(0)
  const n = HERO_SLIDES.length
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % n), 7000)
    return () => clearInterval(t)
  }, [n, i])
  const slide = HERO_SLIDES[i]
  const pick = (k: number) => looks.length ? looks[(i * 3 + k) % looks.length] : undefined
  const [left, center, right] = [pick(0), pick(1), pick(2)]
  return (
    <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-14 pb-16 lg:grid-cols-[5fr_6fr] lg:px-8 lg:pt-20" aria-roledescription="carousel" aria-label="Featured collections">
      <div key={`t${i}`} className="animate-rise">
        <p className="eyebrow">{slide.eyebrow}</p>
        <div className="gold-rule mt-5 mb-7 w-16" />
        <h1 className="text-5xl leading-[1.03] text-ink md:text-7xl">
          {slide.title[0]} <span className="text-maroon-700 italic">{slide.title[1]}</span> {slide.title[2]}
        </h1>
        <p className="mt-7 max-w-md text-[17px] leading-relaxed text-ink/75">{slide.copy}</p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link to={slide.to} className="btn-primary">{slide.cta} <ArrowRight size={14} /></Link>
          <Link to="/video-shopping" className="btn-outline"><Video size={14} /> Book video styling</Link>
        </div>
        <div className="mt-12 flex items-center gap-6">
          <div className="flex items-center gap-3">
            {HERO_SLIDES.map((s, k) => (
              <button key={s.eyebrow} onClick={() => setI(k)} aria-label={`Show slide ${k + 1}`} aria-current={k === i} className={`h-0.5 transition-all duration-500 ${k === i ? 'w-10 bg-maroon-700' : 'w-5 bg-ink/25 hover:bg-ink/50'}`} />
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={() => setI((i - 1 + n) % n)} aria-label="Previous slide" className="flex h-10 w-10 items-center justify-center border border-line transition hover:border-maroon-700"><ArrowLeft size={15} /></button>
            <button onClick={() => setI((i + 1) % n)} aria-label="Next slide" className="flex h-10 w-10 items-center justify-center border border-line transition hover:border-maroon-700"><ArrowRight size={15} /></button>
          </div>
        </div>
      </div>
      <div key={`a${i}`} className="flex items-end justify-center gap-4 sm:gap-5 lg:justify-end">
        {left && <ArchImage p={left} className="hidden aspect-[25/38] w-[29%] sm:block" />}
        {center && <ArchImage p={center} delay={120} className="aspect-[30/52] w-[44%] outline outline-1 outline-offset-8 outline-gold-500 sm:w-[36%]" />}
        {right && <ArchImage p={right} delay={240} className="aspect-[25/44] w-[40%] sm:w-[29%]" />}
      </div>
    </section>
  )
}

function SectionTitle({ eyebrow, title, em, center = false }: { eyebrow: string; title: string; em: string; center?: boolean }) {
  return (
    <div className={center ? 'text-center' : ''}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-3 text-4xl md:text-5xl">
        {title} <span className="italic">{em}</span>
      </h2>
    </div>
  )
}

export default function Home() {
  const featured = useQuery({ queryKey: ['products', 'featured'], queryFn: () => api.get<ProductPage>('/api/products', { featured: true, page_size: 7 }) })
  const arrivals = useQuery({ queryKey: ['products', 'new'], queryFn: () => api.get<ProductPage>('/api/products', { new_arrivals: true, page_size: 8 }) })
  const byCategory = useQuery({ queryKey: ['products', 'category-covers'], queryFn: () => api.get<ProductPage>('/api/products', { page_size: 60 }) })
  const testimonials = useQuery({ queryKey: ['testimonials'], queryFn: () => api.get<Testimonial[]>('/api/testimonials', { limit: 3 }) })

  const all = byCategory.data?.items ?? []
  const coverFor = (c: Category, skip?: string) => all.find((p) => p.category === c && p.image && p.id !== skip)
  const covers = CATEGORY_ORDER.map((c) => ({ category: c, product: coverFor(c) }))
  const looks = (featured.data?.items ?? []).filter((p) => p.image)
  const offers = all.filter((p) => discount(p) > 0 && p.image && p.in_stock).sort((a, b) => discount(b) - discount(a)).slice(0, 6)
  const editorial = all.find((p) => p.category === 'SAREE' && p.image && p.id !== covers[0].product?.id) ?? looks[0]

  return (
    <div>
      <HeroCarousel looks={looks} />

      {/* Three collection tiles */}
      <section className="mx-auto grid max-w-7xl gap-5 px-4 md:grid-cols-3 lg:px-8">
        {COLLECTIONS.map((c) => {
          const p = coverFor(c.category, covers.find((x) => x.category === c.category)?.product?.id) ?? coverFor(c.category)
          return (
            <Link key={c.label} to={c.to} className="group relative block aspect-[4/5] overflow-hidden bg-sand" style={p ? { backgroundColor: `${p.color_hex}40` } : undefined}>
              {p?.image && <img src={p.image} alt="" className="h-full w-full object-cover mix-blend-multiply transition duration-700 group-hover:scale-105" />}
              <div className="absolute inset-x-0 bottom-0 flex justify-center pb-6">
                <span className="inline-flex items-center gap-2 bg-ivory/95 px-5 py-3 text-xs tracking-[0.18em] text-ink uppercase transition group-hover:bg-maroon-700 group-hover:text-ivory">
                  {c.label} <ArrowRight size={13} />
                </span>
              </div>
            </Link>
          )
        })}
      </section>

      {/* Category arches */}
      <section className="mt-24 bg-sand">
        <div className="mx-auto max-w-7xl px-4 py-16 lg:px-8">
          <SectionTitle eyebrow="The collections" title="Shop by" em="silhouette" center />
          <div className="mt-11 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
            {covers.map(({ category, product }) => (
              <Link key={category} to={`/shop?category=${category}`} className="group text-center">
                <div className="arch overflow-hidden bg-ivory" style={product ? { backgroundColor: `${product.color_hex}4d` } : undefined}>
                  {product?.image && <img src={product.image} alt="" className="aspect-[3/4] w-full object-cover mix-blend-multiply transition duration-700 group-hover:scale-105" />}
                </div>
                <span className="mt-4 inline-block font-display text-2xl text-ink transition group-hover:text-maroon-700">{CATEGORY_LABELS[category]}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Offers zone */}
      {offers.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-24 lg:px-8">
          <div className="flex items-end justify-between">
            <SectionTitle eyebrow="Atelier offers" title="Special" em="prices" />
            <Link to="/shop" className="btn-ghost text-xs tracking-[0.16em] uppercase">Shop all <ArrowRight size={14} /></Link>
          </div>
          <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((p) => (
              <Link key={p.id} to={`/p/${p.slug}`} className="group grid grid-cols-[42%_1fr] overflow-hidden bg-white shadow-[0_1px_0_var(--color-line)] transition hover:shadow-[0_12px_32px_-16px_rgba(42,15,26,0.25)]">
                <div className="relative overflow-hidden bg-sand">
                  <img src={p.image!} alt={p.name} className="h-full min-h-52 w-full object-cover transition duration-700 group-hover:scale-105" />
                  <span className="absolute top-3 left-3 bg-maroon-700 px-2 py-1 text-[11px] font-medium tracking-wider text-ivory">{discount(p)}% OFF</span>
                </div>
                <div className="flex flex-col justify-center p-5">
                  <p className="text-[11px] tracking-[0.14em] text-muted uppercase">{p.fabric} · {p.craft}</p>
                  <h3 className="mt-2 text-xl leading-snug">{p.name}</h3>
                  <p className="mt-3 text-[15px]">
                    {rupees(p.price)} <span className="ml-1 text-sm text-muted line-through">{rupees(p.compare_at_price!)}</span>
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs tracking-[0.16em] text-maroon-700 uppercase transition-all group-hover:gap-3">
                    Shop now <ArrowRight size={13} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Editorial banner */}
      <section className="mx-auto mt-24 max-w-7xl px-4 lg:px-8">
        <div className="grid overflow-hidden bg-maroon-900 text-ivory md:grid-cols-2">
          <div className="flex flex-col justify-center p-10 md:p-16">
            <p className="text-xs tracking-[0.3em] text-gold-300 uppercase">From our master tailors</p>
            <h2 className="mt-5 text-4xl leading-tight md:text-5xl">
              Heirlooms, made for your <span className="text-gold-300 italic">everyday</span>.
            </h2>
            <p className="mt-5 max-w-md leading-relaxed text-ivory/75">
              Every saree can leave with fall and pico, and every blouse can be stitched to your measurements. See any piece up close on a live video call first.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/video-shopping" className="btn-gold"><Video size={14} /> Book video styling</Link>
              <Link to="/measurement-guide" className="btn border border-ivory/40 text-ivory hover:bg-ivory/10">Measurement guide</Link>
            </div>
          </div>
          <div className="relative min-h-80 bg-maroon-800">
            {editorial?.image && <img src={editorial.image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-90" />}
          </div>
        </div>
      </section>

      {/* Shoppable lookbook grid */}
      {looks.length > 2 && (
        <section className="mx-auto max-w-7xl px-4 pt-24 lg:px-8">
          <SectionTitle eyebrow="The lookbook" title="Shop the" em="look" />
          <div className="mt-8 grid auto-rows-[220px] grid-cols-2 gap-4 md:grid-cols-4">
            {looks.slice(0, 7).map((p, i) => (
              <Link key={p.id} to={`/p/${p.slug}`} className={`group relative overflow-hidden bg-sand ${i === 0 ? 'col-span-2 row-span-2' : ''} ${i === 3 ? 'row-span-2' : ''}`}>
                {p.image && <img src={p.image} alt={p.name} className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />}
                <div className="absolute right-3 bottom-3 left-3 translate-y-2 border-t-2 border-gold-500 bg-ivory/95 p-3 opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                  <p className="font-display text-base">{p.name}</p>
                  <p className="text-sm text-maroon-700">{rupees(p.price)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* New arrivals */}
      <section className="mx-auto max-w-7xl px-4 pt-24 lg:px-8">
        <div className="mb-9 flex items-end justify-between">
          <SectionTitle eyebrow="Just arrived" title="New in the" em="atelier" />
          <Link to="/shop?new_arrivals=true" className="btn-ghost text-xs tracking-[0.16em] uppercase">View all <ArrowRight size={14} /></Link>
        </div>
        <div className="grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-4">
          {(arrivals.data?.items ?? []).map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>
      </section>

      {/* Testimonials */}
      {(testimonials.data?.length ?? 0) > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-24 lg:px-8">
          <SectionTitle eyebrow="Kind words" title="Loved by our" em="patrons" center />
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {testimonials.data!.map((t) => (
              <figure key={t.id} className="flex flex-col bg-white p-8 shadow-[0_1px_0_var(--color-line)]">
                <Stars value={t.rating} />
                <blockquote className="mt-4 flex-1 font-display text-lg leading-relaxed text-ink/90">“{t.body}”</blockquote>
                <figcaption className="mt-6 text-xs tracking-wide text-muted">
                  <span className="font-medium text-ink">{t.author_name}</span>
                  {t.verified_buyer && ' · Verified buyer'} · <Link to={`/p/${t.product_slug}`} className="hover:text-maroon-700">{t.product_name}</Link>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {/* Atelier promises */}
      <section className="mx-auto mt-24 max-w-7xl px-4 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          {[
            { icon: Scissors, title: 'Custom tailoring', copy: 'Blouses, kurtis and lehengas stitched to your measurements.' },
            { icon: Ruler, title: 'Saved profiles', copy: 'Save measurements for yourself and family and reuse them.' },
            { icon: Video, title: 'Live video shopping', copy: 'See fabrics up close with a stylist in your language.' },
            { icon: Sparkles, title: 'True-colour photos', copy: 'Every lookbook image is checked against the real garment.' },
          ].map(({ icon: Icon, title, copy }) => (
            <div key={title} className="text-center md:text-left">
              <Icon className="mx-auto text-gold-700 md:mx-0" size={24} strokeWidth={1.3} />
              <h3 className="mt-4 text-xl text-maroon-700">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{copy}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
