import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ErrorNote, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import { PIPELINE, rupees, STATUS_LABELS } from '../../lib/format'
import type { OrderStatus } from '../../lib/types'
import { AdminTitle } from './AdminLayout'

interface DashboardData {
  revenue_30d: number
  orders_30d: number
  orders_today: number
  average_order_value: number
  cod_share_30d: number
  orders_by_status: Record<string, number>
  in_workshop: number
  upcoming_consultations: number
  low_stock: { name: string; sku: string; size: string; stock: number }[]
  daily_revenue: { date: string; total: number }[]
}

function Stat({ label, value, to }: { label: string; value: string | number; to?: string }) {
  const body = (
    <div className="card h-full p-5 transition hover:border-gold-500">
      <p className="text-[11px] tracking-[0.16em] text-muted uppercase">{label}</p>
      <p className="mt-2 font-display text-3xl text-ink">{value}</p>
    </div>
  )
  return to ? <Link to={to} className="block hover:opacity-90">{body}</Link> : body
}

function RevenueBars({ data }: { data: DashboardData['daily_revenue'] }) {
  const max = Math.max(1, ...data.map((d) => d.total))
  return (
    <div className="card p-6">
      <p className="font-display text-xl">Revenue, last 14 days</p>
      <div className="mt-4 flex h-40 items-end gap-1.5">
        {data.map((d) => (
          <div key={d.date} className="group relative flex flex-1 flex-col items-center justify-end">
            <div className="w-full bg-maroon-700/85 transition group-hover:bg-gold-500" style={{ height: `${Math.max(2, (d.total / max) * 100)}%` }} />
            <span className="mt-1 text-[10px] text-muted">{d.date.slice(8)}</span>
            <span className="pointer-events-none absolute -top-6 hidden bg-ink px-1.5 py-0.5 text-[10px] whitespace-nowrap text-white group-hover:block">{rupees(d.total)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { data, isLoading, error } = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => api.get<DashboardData>('/api/admin/dashboard'), refetchInterval: 60_000 })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorNote error={error} />
  return (
    <div className="space-y-6">
      <AdminTitle title="Dashboard" sub="Sales and fulfilment at a glance" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Revenue (30 days)" value={rupees(data.revenue_30d)} />
        <Stat label="Orders (30 days)" value={data.orders_30d} to="/admin/orders" />
        <Stat label="Orders today" value={data.orders_today} />
        <Stat label="Average order" value={rupees(data.average_order_value)} />
        <Stat label="COD share" value={`${data.cod_share_30d}%`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <RevenueBars data={data.daily_revenue} />
        <div className="card p-5">
          <p className="font-display text-xl">Tailoring pipeline</p>
          <ul className="mt-3 space-y-2 text-sm">
            {(['PENDING_PAYMENT', ...PIPELINE] as OrderStatus[]).map((s) => (
              <li key={s}>
                <Link to={`/admin/orders?status=${s}`} className="flex justify-between border-b border-line/60 px-2 py-2 transition hover:bg-sand/60">
                  <span>{STATUS_LABELS[s]}</span>
                  <span className="font-display text-lg">{data.orders_by_status[s] ?? 0}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="flex justify-between">
            <p className="font-display text-xl">Low stock (1 or fewer)</p>
            <Link to="/admin/products" className="text-xs text-maroon-700 underline">Manage inventory</Link>
          </div>
          <table className="mt-3 w-full text-sm">
            <tbody>
              {data.low_stock.map((r) => (
                <tr key={r.sku + r.size} className="border-b border-line/60">
                  <td className="py-1.5">{r.name}</td>
                  <td className="text-muted">{r.size}</td>
                  <td className={`text-right font-semibold ${r.stock === 0 ? 'text-red-700' : 'text-gold-700'}`}>{r.stock}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Stat label="Pieces in the workshop" value={data.in_workshop} to="/admin/orders?status=STITCHING_IN_PROGRESS" />
          <Stat label="Upcoming video sessions" value={data.upcoming_consultations} to="/admin/consultations" />
        </div>
      </div>
    </div>
  )
}
