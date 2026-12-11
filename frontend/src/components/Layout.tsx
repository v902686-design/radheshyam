import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronDown, Menu, MessageCircle, Search, ShoppingBag, User, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/auth'
import { useCart } from '../context/cart'
import { api } from '../lib/api'
import type { ProductPage, PublicConfig } from '../lib/types'
import CartDrawer from './CartDrawer'
import { NewsletterSignup, SocialLinks } from './Social'

const CATEGORIES = [
  { to: '/shop?category=SAREE', label: 'Sarees' },
  { to: '/shop?category=LEHENGA', label: 'Lehengas' },
  { to: '/shop?category=KURTI', label: 'Kurtis' },
  { to: '/shop?category=ANARKALI', label: 'Anarkalis' },
  { to: '/shop?category=SUIT_SET', label: 'Suit sets' },
]
const OCCASIONS = [
  { to: '/shop?occasion=Bridal', label: 'Bridal' },
  { to: '/shop?occasion=Wedding', label: 'Wedding guest' },
  { to: '/shop?occasion=Festive', label: 'Festive' },
  { to: '/shop?occasion=Everyday', label: 'Everyday' },
]
const CRAFTS = [
  { to: '/shop?craft=Zari', label: 'Banarasi zari' },
  { to: '/shop?craft=Chikankari', label: 'Chikankari' },
  { to: '/shop?craft=Bandhani', label: 'Bandhani' },
  { to: '/shop?craft=Kalamkari', label: 'Kalamkari' },
]
const SHOP_GROUPS = [
  { title: 'Category', links: [...CATEGORIES, { to: '/shop', label: 'Shop all' }] },
  { title: 'Occasion', links: OCCASIONS },
  { title: 'Craft', links: CRAFTS },
]
const TOP = [
  { to: '/shop?collection=Bridal', label: 'Bridal' },
  { to: '/shop?new_arrivals=true', label: 'New in' },
  { to: '/video-shopping', label: 'Video styling' },
]

export function useConfig() {
  return useQuery({ queryKey: ['config'], queryFn: () => api.get<PublicConfig>('/api/config'), staleTime: Infinity })
}

const navItem =
  'relative py-2 text-[11px] tracking-[0.16em] uppercase transition hover:text-maroon-700 focus:outline-none focus-visible:text-maroon-700 after:absolute after:inset-x-0 after:bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-gold-500 after:transition-transform after:duration-300 hover:after:scale-x-100'

function ShopPanel({ onClose }: { onClose: () => void }) {
  const featured = useQuery({
    queryKey: ['products', 'list', 'mega-bridal'],
    queryFn: () => api.get<ProductPage>('/api/products', { collection: 'Bridal', sort: 'featured', page_size: 1 }),
    staleTime: 5 * 60_000,
  })
  const p = featured.data?.items[0]
  return (
    <div className="absolute inset-x-0 top-full border-t border-line bg-white shadow-[0_24px_40px_-24px_rgba(42,15,26,0.25)]">
      <div className="mx-auto grid max-w-7xl grid-cols-[1fr_1fr_1fr_1.3fr] gap-10 px-8 py-10">
        {SHOP_GROUPS.map((g) => (
          <div key={g.title}>
            <p className="eyebrow mb-4">{g.title}</p>
            <ul className="space-y-2.5">
              {g.links.map((l) => (
                <li key={l.label}>
                  <Link
                    to={l.to}
                    onClick={onClose}
                    className={`transition hover:text-maroon-700 ${g.title === 'Category' ? 'font-display text-lg text-ink' : 'text-sm text-ink/80'} ${l.label === 'Shop all' ? '!font-sans !text-xs tracking-[0.14em] text-gold-700 uppercase' : ''}`}
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <Link to="/shop?collection=Bridal" onClick={onClose} className="group grid grid-cols-[120px_1fr] items-end gap-5 bg-sand p-5">
          <div className="arch aspect-[3/4] overflow-hidden" style={{ backgroundColor: p ? `${p.color_hex}4d` : undefined }}>
            {p?.image && <img src={p.image} alt="" className="h-full w-full object-cover mix-blend-multiply transition duration-700 group-hover:scale-105" />}
          </div>
          <div className="pb-1">
            <p className="eyebrow">Featured</p>
            <p className="mt-1 font-display text-2xl leading-tight text-maroon-700">The Bridal Edit</p>
            <p className="mt-2 text-xs text-muted">Banarasi, Kanjeevaram and zardozi pieces for the big day.</p>
            <span className="mt-3 inline-flex items-center gap-1 text-[11px] tracking-[0.14em] text-maroon-700 uppercase">
              Explore <ArrowRight size={12} className="transition group-hover:translate-x-1" />
            </span>
          </div>
        </Link>
      </div>
    </div>
  )
}

function Header() {
  const { user } = useAuth()
  const { count, setDrawerOpen } = useCart()
  const [menu, setMenu] = useState(false)
  const [shopOpen, setShopOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [mobileGroup, setMobileGroup] = useState<string | null>('Category')
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const headerRef = useRef<HTMLElement>(null)

  useEffect(() => {
    setShopOpen(false)
    setMenu(false)
    setSearchOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    if (!shopOpen && !searchOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (setShopOpen(false), setSearchOpen(false))
    const onClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setShopOpen(false)
        setSearchOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [shopOpen, searchOpen])

  const search = (e: FormEvent) => {
    e.preventDefault()
    navigate(`/shop?q=${encodeURIComponent(q.trim())}`)
  }
  const accountTo = user ? (user.role === 'ADMIN' ? '/admin' : user.role === 'TAILOR' ? '/workshop' : '/account') : '/login'
  const onShop = location.pathname === '/shop' && !location.search.includes('collection=') && !location.search.includes('new_arrivals')
  const isActive = (to: string) => location.pathname + location.search === to || (to === '/video-shopping' && location.pathname === to)

  return (
    <header ref={headerRef} className="sticky top-0 z-40 bg-ivory/95 backdrop-blur">
      <div className="bg-maroon-900 py-2 text-center text-[10px] tracking-[0.2em] text-gold-300 uppercase sm:text-[11px]">
        Complimentary shipping above ₹1,999 · Made to your measurements
      </div>
      <div className="relative border-b border-line">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center gap-4 px-4 lg:px-8">
          <button className="-ml-2 p-2 lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu">
            <Menu size={22} strokeWidth={1.5} />
          </button>

          <Link to="/" className="shrink-0 leading-none focus:outline-none focus-visible:opacity-80" aria-label="Radheshyam home">
            <span className="block font-display text-[26px] font-medium text-maroon-700 sm:text-[30px]">Radheshyam</span>
            <span className="mt-1 hidden text-[9px] tracking-[0.45em] text-gold-700 uppercase sm:block">Boutique · Atelier</span>
          </Link>

          <nav className="ml-10 hidden items-center gap-8 lg:flex" aria-label="Main">
            <button
              className={`${navItem} inline-flex items-center gap-1 ${shopOpen || onShop ? 'text-maroon-700 after:scale-x-100' : 'text-ink/85'}`}
              aria-expanded={shopOpen}
              aria-haspopup="true"
              onClick={() => (setShopOpen((o) => !o), setSearchOpen(false))}
            >
              Shop <ChevronDown size={13} className={`transition ${shopOpen ? 'rotate-180' : ''}`} />
            </button>
            {TOP.map((n) => (
              <Link
                key={n.label}
                to={n.to}
                className={`${navItem} ${isActive(n.to) ? 'text-maroon-700 after:scale-x-100' : n.label === 'Bridal' ? 'font-semibold text-maroon-700' : 'text-ink/85'}`}
              >
                {n.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <button className="btn-ghost px-2.5" onClick={() => (setSearchOpen((o) => !o), setShopOpen(false))} aria-label="Search" aria-expanded={searchOpen}>
              <Search size={18} strokeWidth={1.5} />
            </button>
            <Link to={accountTo} className="btn-ghost px-2.5" title="Account">
              <User size={18} strokeWidth={1.5} />
              <span className="hidden text-[11px] lg:inline">{user ? user.name.split(' ')[0] || 'Account' : 'Sign in'}</span>
            </Link>
            <button className="btn-ghost relative px-2.5" onClick={() => setDrawerOpen(true)} aria-label={`Bag, ${count} items`}>
              <ShoppingBag size={18} strokeWidth={1.5} />
              {count > 0 && (
                <span className="absolute top-0.5 right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-maroon-700 px-1 text-[10px] font-medium text-ivory">
                  {count}
                </span>
              )}
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="absolute inset-x-0 top-full border-t border-line bg-white shadow-[0_24px_40px_-24px_rgba(42,15,26,0.25)]">
            <form onSubmit={search} className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-6">
              <Search size={20} strokeWidth={1.5} className="text-muted" />
              <input
                autoFocus
                className="flex-1 border-0 bg-transparent font-display text-2xl outline-none placeholder:text-muted/60"
                placeholder="Search Banarasi, chikankari, lehengas…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search products"
              />
              <button className="btn-primary">Search</button>
            </form>
          </div>
        )}
        {shopOpen && <div className="hidden lg:block"><ShopPanel onClose={() => setShopOpen(false)} /></div>}
      </div>

      {menu && (
        <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-ivory lg:hidden">
          <div className="flex h-[72px] items-center justify-between border-b border-line px-4">
            <span className="font-display text-[26px] text-maroon-700">Radheshyam</span>
            <button className="p-2" onClick={() => setMenu(false)} aria-label="Close menu">
              <X size={22} strokeWidth={1.5} />
            </button>
          </div>
          <form onSubmit={search} className="border-b border-line px-4 py-4">
            <label className="relative block">
              <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" size={16} />
              <input className="input pl-9" placeholder="Search the atelier" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
          </form>
          <nav className="px-4" aria-label="Mobile">
            {SHOP_GROUPS.map((g) => (
              <div key={g.title} className="border-b border-line">
                <button
                  className="flex w-full items-center justify-between py-4 text-[11px] tracking-[0.16em] uppercase"
                  onClick={() => setMobileGroup((cur) => (cur === g.title ? null : g.title))}
                  aria-expanded={mobileGroup === g.title}
                >
                  Shop by {g.title.toLowerCase()}
                  <ChevronDown size={14} className={`transition ${mobileGroup === g.title ? 'rotate-180' : ''}`} />
                </button>
                {mobileGroup === g.title && (
                  <ul className="space-y-3 pb-5 pl-1">
                    {g.links.map((l) => (
                      <li key={l.label}>
                        <Link to={l.to} className="font-display text-xl text-ink">
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
            {TOP.map((n) => (
              <Link
                key={n.label}
                to={n.to}
                className={`block border-b border-line py-4 text-[11px] tracking-[0.16em] uppercase ${n.label === 'Bridal' ? 'font-semibold text-maroon-700' : ''}`}
              >
                {n.label}
              </Link>
            ))}
            <Link to={accountTo} className="block py-4 text-[11px] tracking-[0.16em] uppercase">
              {user ? 'My account' : 'Sign in'}
            </Link>
          </nav>
        </div>
      )}
    </header>
  )
}

function Footer() {
  const { data } = useConfig()
  return (
    <>
    <div className="mt-24"><NewsletterSignup /></div>
    <footer className="bg-maroon-900 text-ivory/80">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1.4fr] lg:px-8">
        <div>
          <p className="font-display text-3xl text-gold-300">Radheshyam</p>
          <p className="mt-1 text-[10px] tracking-[0.5em] text-ivory/60 uppercase">Boutique · Atelier</p>
          <p className="mt-4 max-w-xs text-sm leading-relaxed">Handwoven sarees and made-to-measure ethnic wear, finished by our master tailors.</p>
          <p className="mt-6 mb-3 text-xs tracking-[0.18em] text-gold-300 uppercase">Follow us</p>
          <SocialLinks config={data} />
        </div>
        <div className="text-sm">
          <p className="mb-4 text-xs tracking-[0.18em] text-gold-300 uppercase">Shop</p>
          <ul className="space-y-2.5">
            {[...CATEGORIES, TOP[0]].map((n) => (
              <li key={n.label}>
                <Link to={n.to} className="transition hover:text-gold-300">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="text-sm">
          <p className="mb-4 text-xs tracking-[0.18em] text-gold-300 uppercase">Help</p>
          <ul className="space-y-2.5">
            <li><Link to="/policies/returns" className="transition hover:text-gold-300">Returns & exchanges</Link></li>
            <li><Link to="/policies/shipping" className="transition hover:text-gold-300">Shipping & COD</Link></li>
            <li><Link to="/policies/privacy" className="transition hover:text-gold-300">Privacy policy</Link></li>
            <li><Link to="/measurement-guide" className="transition hover:text-gold-300">Measurement guide</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="mb-4 text-xs tracking-[0.18em] text-gold-300 uppercase">Talk to a stylist</p>
          {data && (
            <a href={`https://wa.me/${data.whatsapp_number}`} target="_blank" rel="noreferrer" className="btn border border-gold-300 text-gold-300 hover:bg-gold-300 hover:text-ink">
              <MessageCircle size={16} /> WhatsApp us
            </a>
          )}
          <p className="mt-5 text-xs text-ivory/60">Prices include GST. Secure payments by Razorpay.</p>
        </div>
      </div>
      <div className="border-t border-ivory/10">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 px-4 py-5 text-xs text-ivory/50 lg:px-8">
          <span>© {new Date().getFullYear()} Radheshyam Boutique. All rights reserved.</span>
          <span>Handcrafted in India</span>
        </div>
      </div>
    </footer>
    </>
  )
}

function SandboxBanner() {
  const { data } = useConfig()
  if (!data?.dev_mode) return null
  const sandboxed = Object.entries(data.integrations).filter(([, v]) => v === 'sandbox' || v === 'local-preview')
  if (!sandboxed.length) return null
  return (
    <div className="bg-sand py-1 text-center text-[11px] text-ink/70">
      Development mode · sandbox for {sandboxed.map(([k]) => k).join(', ')}
    </div>
  )
}

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <SandboxBanner />
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <CartDrawer />
    </div>
  )
}
