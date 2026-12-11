import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Ruler, Scissors, Sparkles, Video } from 'lucide-react'
import { Link } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import { api } from '../lib/api'
import { CATEGORY_LABELS, rupees } from '../lib/format'
import type { Category, ProductPage } from '../lib/types'

const SEASONS = [
  { title: 'The Bridal Edit', copy: 'Kanjeevaram, Banarasi and hand-zardozi lehengas for the big day.', to: '/shop?collection=Bridal', tone: 'from-maroon-800 to-maroon-500' },
  { title: 'Festive Season', copy: 'Chanderi, georgette and bandhani for pujas, sangeets and Diwali.', to: '/shop?collection=Festive', tone: 'from-gold-700 to-gold-500' },
  { title: 'Everyday Handloom', copy: 'Breathable mulmul, kalamkari and chikankari for every day.', to: '/shop?collection=Handloom', tone: 'from-emerald-900 to-emerald-700' },
]

const CATEGORY_ORDER: Category[] = ['SAREE', 'LEHENGA', 'KURTI', 'ANARKALI', 'SUIT_SET']

export default function Home() {
  const featured = useQuery({ queryKey: ['products', 'featured'], queryFn: () => api.get<ProductPage>('/api/products', { featured: true, page_size: 7 }) })
  const arrivals = useQuery({ queryKey: ['products', 'new'], queryFn: () => api.get<ProductPage>('/api/products', { new_arrivals: true, page_size: 8 }) })
  const byCategory = useQuery({ queryKey: ['products', 'category-covers'], queryFn: () => api.get<ProductPage>('/api/products', { page_size: 60 }) })

  const covers = CATEGORY_ORDER.map((c) => ({
    category: c,
    product: byCategory.data?.items.find((p) => p.category === c && p.image),
  }))
  const looks = featured.data?.items ?? []

  return (
    <div>
      {/* Editorial hero */}
      <section className="relative overflow-hidden bg-maroon-900 text-ivory">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, #c9a227 0, transparent 35%), radial-gradient(circle at 80% 60%, #a33447 0, transparent 40%)' }} />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div>
            <p className="eyebrow text-gold-300">Wedding season 2026–27</p>
            <h1 className="mt-4 text-5xl leading-[1.05] md:text-7xl">
              Woven by hand. <span className="text-gold-300 italic">Tailored</span> to you.
            </h1>
            <p className="mt-5 max-w-md text-ivory/80">
              Heirloom Banarasi and Kanjeevaram sarees, bridal lehengas and everyday handloom, finished with fall & pico and stitched to your measurements.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/shop?collection=Bridal" className="btn-gold">Shop the Bridal Edit <ArrowRight size={16} /></Link>
              <Link to="/video-shopping" className="btn border border-ivory/40 text-ivory hover:bg-ivory/10">
                <Video size={16} /> Book a video styling
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {looks.slice(0, 2).map((p, i) => (
              <Link key={p.id} to={`/p/${p.slug}`} className={`overflow-hidden rounded-2xl ${i === 1 ? 'mt-10' : ''}`}>
                {p.image && <img src={p.image} alt={p.name} className="aspect-[3/4] w-full object-cover" />}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Seasonal banners */}
      <section className="mx-auto grid max-w-7xl gap-4 px-4 py-12 md:grid-cols-3">
        {SEASONS.map((s) => (
          <Link key={s.title} to={s.to} className={`group rounded-2xl bg-gradient-to-br ${s.tone} p-6 text-ivory`}>
            <h2 className="text-3xl">{s.title}</h2>
            <p className="mt-2 text-sm text-ivory/85">{s.copy}</p>
            <span className="mt-6 inline-flex items-center gap-1 text-sm font-medium text-gold-300 group-hover:gap-2">
              Explore <ArrowRight size={14} />
            </span>
          </Link>
        ))}
      </section>

      {/* Category cards */}
      <section className="mx-auto max-w-7xl px-4">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <p className="eyebrow">Shop by category</p>
            <h2 className="text-4xl text-maroon-700">Find your silhouette</h2>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {covers.map(({ category, product }) => (
            <Link key={category} to={`/shop?category=${category}`} className="group relative overflow-hidden rounded-2xl bg-sand">
              {product?.image && <img src={product.image} alt="" className="aspect-[3/4] w-full object-cover transition duration-500 group-hover:scale-105" />}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 to-transparent p-4">
                <span className="font-display text-2xl text-ivory">{CATEGORY_LABELS[category]}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Shoppable lookbook grid */}
      {looks.length > 2 && (
        <section className="mx-auto max-w-7xl px-4 pt-16">
          <p className="eyebrow">The lookbook</p>
          <h2 className="text-4xl text-maroon-700">Shop the look</h2>
          <div className="mt-6 grid auto-rows-[220px] grid-cols-2 gap-4 md:grid-cols-4">
            {looks.slice(0, 7).map((p, i) => (
              <Link
                key={p.id}
                to={`/p/${p.slug}`}
                className={`group relative overflow-hidden rounded-2xl bg-sand ${i === 0 ? 'col-span-2 row-span-2' : ''} ${i === 3 ? 'row-span-2' : ''}`}
              >
                {p.image && <img src={p.image} alt={p.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />}
                <div className="absolute right-3 bottom-3 left-3 translate-y-2 rounded-xl bg-ivory/95 p-3 opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100">
                  <p className="text-sm font-medium">{p.name}</p>
                  <p className="text-sm text-maroon-700">{rupees(p.price)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Promise strip */}
      <section className="mx-auto mt-16 grid max-w-7xl gap-6 px-4 md:grid-cols-4">
        {[
          { icon: Scissors, title: 'Custom tailoring', copy: 'Blouses, kurtis and lehengas stitched to your measurements.' },
          { icon: Ruler, title: 'Saved profiles', copy: 'Save measurements for yourself and family and reuse them.' },
          { icon: Video, title: 'Live video shopping', copy: 'See fabrics up close with a stylist in your language.' },
          { icon: Sparkles, title: 'True-colour photos', copy: 'Every lookbook image is checked against the real garment.' },
        ].map(({ icon: Icon, title, copy }) => (
          <div key={title} className="card p-5">
            <Icon className="text-gold-700" />
            <h3 className="mt-3 text-xl text-maroon-700">{title}</h3>
            <p className="mt-1 text-sm text-muted">{copy}</p>
          </div>
        ))}
      </section>

      {/* New arrivals */}
      <section className="mx-auto max-w-7xl px-4 pt-16">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <p className="eyebrow">Just in</p>
            <h2 className="text-4xl text-maroon-700">New arrivals</h2>
          </div>
          <Link to="/shop?new_arrivals=true" className="btn-ghost">View all <ArrowRight size={14} /></Link>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
          {(arrivals.data?.items ?? []).map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>
      </section>
    </div>
  )
}
