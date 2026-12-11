import { BarChart3, Bell, CalendarClock, LogOut, MessageSquareQuote, Package, Settings, ShoppingCart, Sparkles, Store } from 'lucide-react'
import { Link, Navigate, NavLink, Outlet } from 'react-router-dom'
import { PageLoader } from '../../components/ui'
import { useAuth } from '../../context/auth'

const LINKS = [
  { to: '/admin', label: 'Dashboard', icon: BarChart3, end: true },
  { to: '/admin/orders', label: 'Orders & tailoring', icon: ShoppingCart },
  { to: '/admin/products', label: 'Catalog & inventory', icon: Package },
  { to: '/admin/studio', label: 'AI Catalog Studio', icon: Sparkles },
  { to: '/admin/consultations', label: 'Video consultations', icon: CalendarClock },
  { to: '/admin/engagement', label: 'Reviews & newsletter', icon: MessageSquareQuote },
  { to: '/admin/settings', label: 'COD rules & settings', icon: Settings },
  { to: '/admin/notifications', label: 'WhatsApp log', icon: Bell },
]

export default function AdminLayout() {
  const { user, loading, signOut } = useAuth()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login?next=/admin" replace />
  if (user.role !== 'ADMIN') return <Navigate to="/" replace />
  return (
    <div className="flex min-h-screen bg-ivory">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-maroon-900 px-4 py-7 text-ivory md:flex">
        <Link to="/admin" className="mb-8 block px-2">
          <span className="font-display text-3xl text-gold-300">Radheshyam</span>
          <span className="mt-1 block text-[10px] tracking-[0.4em] text-ivory/60 uppercase">Atelier console</span>
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {LINKS.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex items-center gap-3 px-3 py-2.5 text-sm transition ${isActive ? 'bg-gold-300 font-medium text-ink' : 'text-ivory/80 hover:bg-ivory/5 hover:text-gold-300'}`}>
              <Icon size={16} /> {label}
            </NavLink>
          ))}
        </nav>
        <Link to="/" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-ivory/75 hover:bg-ivory/5"><Store size={16} /> View storefront</Link>
        <button onClick={signOut} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-ivory/75 hover:bg-ivory/5"><LogOut size={16} /> Sign out</button>
      </aside>
      <div className="min-w-0 flex-1">
        <nav className="flex gap-2 overflow-x-auto bg-maroon-900 p-2 md:hidden">
          {LINKS.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `shrink-0 px-3 py-1.5 text-xs ${isActive ? 'bg-gold-300 text-ink' : 'text-ivory/80'}`}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mx-auto max-w-7xl p-4 md:p-10">
          <Outlet />
        </div>
      </div>
    </div>
  )
}

export function AdminTitle({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-6">
      <div>
        {sub && <p className="eyebrow">{sub}</p>}
        <h1 className="mt-2 text-4xl text-ink">{title}</h1>
      </div>
      {children}
    </div>
  )
}
