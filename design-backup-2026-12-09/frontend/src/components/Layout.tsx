import { useQuery } from '@tanstack/react-query'
import { Menu, MessageCircle, Search, ShoppingBag, User, Video, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/auth'
import { useCart } from '../context/cart'
import { api } from '../lib/api'
import type { PublicConfig } from '../lib/types'
import CartDrawer from './CartDrawer'

const NAV = [
  { to: '/shop?category=SAREE', label: 'Sarees' },
  { to: '/shop?category=LEHENGA', label: 'Lehengas' },
  { to: '/shop?category=KURTI', label: 'Kurtis' },
  { to: '/shop?category=ANARKALI', label: 'Anarkalis' },
  { to: '/shop?category=SUIT_SET', label: 'Suit Sets' },
  { to: '/shop?collection=Bridal', label: 'Bridal' },
]

export function useConfig() {
  return useQuery({ queryKey: ['config'], queryFn: () => api.get<PublicConfig>('/api/config'), staleTime: Infinity })
}

function Header() {
  const { user } = useAuth()
  const { count, setDrawerOpen } = useCart()
  const [menu, setMenu] = useState(false)
  const [q, setQ] = useState('')
  const navigate = useNavigate()

  const search = (e: FormEvent) => {
    e.preventDefault()
    navigate(`/shop?q=${encodeURIComponent(q.trim())}`)
    setMenu(false)
  }

  return (
    <header className="sticky top-0 z-40 border-b border-ink/10 bg-ivory/95 backdrop-blur">
      <div className="bg-maroon-800 py-1.5 text-center text-xs text-gold-300">
        Free shipping above ₹1,999 · Custom tailoring on every outfit · Book a live video styling session
      </div>
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
        <button className="lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu">
          <Menu />
        </button>
        <Link to="/" className="shrink-0">
          <span className="block font-display text-2xl leading-none font-bold text-maroon-700 sm:text-3xl">Radheshyam</span>
          <span className="block text-[10px] tracking-[0.35em] text-gold-700 uppercase">Boutique</span>
        </Link>
        <nav className="ml-6 hidden gap-5 text-sm lg:flex">
          {NAV.map((n) => (
            <NavLink key={n.label} to={n.to} className="text-ink/80 hover:text-maroon-700">
              {n.label}
            </NavLink>
          ))}
        </nav>
        <form onSubmit={search} className="ml-auto hidden max-w-xs flex-1 md:block">
          <label className="relative block">
            <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" size={16} />
            <input
              className="input rounded-full pl-9"
              placeholder="Search Banarasi, chikankari…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search products"
            />
          </label>
        </form>
        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <Link to="/video-shopping" className="btn-ghost hidden px-3 sm:inline-flex" title="Live video shopping">
            <Video size={18} />
          </Link>
          <Link to={user ? (user.role === 'ADMIN' ? '/admin' : user.role === 'TAILOR' ? '/workshop' : '/account') : '/login'} className="btn-ghost px-3" title="Account">
            <User size={18} />
            <span className="hidden text-xs sm:inline">{user ? user.name.split(' ')[0] || 'Account' : 'Sign in'}</span>
          </Link>
          <button className="btn-ghost relative px-3" onClick={() => setDrawerOpen(true)} aria-label={`Bag, ${count} items`}>
            <ShoppingBag size={18} />
            {count > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-500 px-1 text-[10px] font-bold text-ink">
                {count}
              </span>
            )}
          </button>
        </div>
      </div>
      {menu && (
        <div className="fixed inset-0 z-50 bg-ivory p-5 lg:hidden">
          <div className="mb-6 flex items-center justify-between">
            <span className="font-display text-2xl text-maroon-700">Menu</span>
            <button onClick={() => setMenu(false)} aria-label="Close menu">
              <X />
            </button>
          </div>
          <form onSubmit={search} className="mb-6">
            <input className="input" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <nav className="flex flex-col gap-4 text-lg">
            {NAV.map((n) => (
              <Link key={n.label} to={n.to} onClick={() => setMenu(false)}>
                {n.label}
              </Link>
            ))}
            <Link to="/video-shopping" onClick={() => setMenu(false)}>
              Live video shopping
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
    <footer className="mt-20 bg-maroon-900 text-ivory/80">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="font-display text-3xl text-gold-300">Radheshyam</p>
          <p className="mt-2 text-sm">Handwoven sarees and made-to-measure ethnic wear, finished by our master tailors.</p>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold text-ivory">Shop</p>
          <ul className="space-y-2">
            {NAV.map((n) => (
              <li key={n.label}>
                <Link to={n.to} className="hover:text-gold-300">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold text-ivory">Help</p>
          <ul className="space-y-2">
            <li><Link to="/policies/returns" className="hover:text-gold-300">Returns & exchanges</Link></li>
            <li><Link to="/policies/shipping" className="hover:text-gold-300">Shipping & COD</Link></li>
            <li><Link to="/policies/privacy" className="hover:text-gold-300">Privacy policy</Link></li>
            <li><Link to="/measurement-guide" className="hover:text-gold-300">Measurement guide</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold text-ivory">Talk to a stylist</p>
          {data && (
            <a href={`https://wa.me/${data.whatsapp_number}`} target="_blank" rel="noreferrer" className="btn-gold">
              <MessageCircle size={16} /> WhatsApp us
            </a>
          )}
          <p className="mt-4 text-xs text-ivory/60">Prices include GST. Secure payments by Razorpay.</p>
        </div>
      </div>
    </footer>
  )
}

function SandboxBanner() {
  const { data } = useConfig()
  if (!data?.dev_mode) return null
  const sandboxed = Object.entries(data.integrations).filter(([, v]) => v === 'sandbox' || v === 'local-preview')
  if (!sandboxed.length) return null
  return (
    <div className="bg-gold-300/30 py-1 text-center text-[11px] text-ink/70">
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
