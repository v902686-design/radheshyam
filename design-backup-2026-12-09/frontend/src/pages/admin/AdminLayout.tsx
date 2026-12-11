import { BarChart3, Bell, CalendarClock, LogOut, Package, Settings, ShoppingCart, Sparkles, Store } from 'lucide-react'
import { Link, Navigate, NavLink, Outlet } from 'react-router-dom'
import { PageLoader } from '../../components/ui'
import { useAuth } from '../../context/auth'

const LINKS = [
  { to: '/admin', label: 'Dashboard', icon: BarChart3, end: true },
  { to: '/admin/orders', label: 'Orders & tailoring', icon: ShoppingCart },
  { to: '/admin/products', label: 'Catalog & inventory', icon: Package },
  { to: '/admin/studio', label: 'AI Catalog Studio', icon: Sparkles },
  { to: '/admin/consultations', label: 'Video consultations', icon: CalendarClock },
  { to: '/admin/settings', label: 'COD rules & settings', icon: Settings },
  { to: '/admin/notifications', label: 'WhatsApp log', icon: Bell },
]

export default function AdminLayout() {
  const { user, loading, signOut } = useAuth()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login?next=/admin" replace />
  if (user.role !== 'ADMIN') return <Navigate to="/" replace />
  return (
    <div className="flex min-h-screen bg-sand/40">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-maroon-900 p-4 text-ivory md:flex">
        <Link to="/admin" className="mb-8 block px-2">
          <span className="font-display text-2xl text-gold-300">Radheshyam</span>
          <span className="block text-[10px] tracking-[0.3em] text-ivory/60 uppercase">Boutique admin</span>
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {LINKS.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-ivory/10 text-gold-300' : 'text-ivory/75 hover:bg-ivory/5'}`}>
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
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `shrink-0 rounded-full px-3 py-1 text-xs ${isActive ? 'bg-gold-500 text-ink' : 'text-ivory/80'}`}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mx-auto max-w-7xl p-4 md:p-8">
          <Outlet />
        </div>
      </div>
    </div>
  )
}

export function AdminTitle({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-4xl text-maroon-700">{title}</h1>
        {sub && <p className="text-sm text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  )
}
