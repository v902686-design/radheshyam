import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Eye, EyeOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ErrorNote, PageLoader, Stars } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate } from '../../lib/format'
import type { AdminReview, Subscriber } from '../../lib/types'
import { AdminTitle } from './AdminLayout'

function exportCsv(rows: Subscriber[]) {
  const csv = ['email,source,subscribed_at', ...rows.filter((r) => r.is_active).map((r) => `${r.email},${r.source},${r.created_at}`)].join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'newsletter-subscribers.csv'
  a.click()
  URL.revokeObjectURL(url)
}

export default function AdminEngagement() {
  const qc = useQueryClient()
  const reviews = useQuery({ queryKey: ['admin', 'reviews'], queryFn: () => api.get<AdminReview[]>('/api/admin/reviews') })
  const subs = useQuery({ queryKey: ['admin', 'newsletter'], queryFn: () => api.get<Subscriber[]>('/api/admin/newsletter') })
  const toggle = useMutation({
    mutationFn: (r: AdminReview) => api.patch<AdminReview>(`/api/admin/reviews/${r.id}`, { is_visible: !r.is_visible }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'reviews'] }),
  })
  if (reviews.isLoading || subs.isLoading) return <PageLoader />
  return (
    <div className="space-y-10">
      <AdminTitle title="Reviews & newsletter" sub="Customer voice" />
      <ErrorNote error={reviews.error || subs.error || toggle.error} />
      <section className="card">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-xl">Product reviews</h2>
          <span className="text-xs text-muted">{reviews.data?.length ?? 0} total · hidden reviews don't count toward ratings</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] tracking-[0.14em] text-muted uppercase">
              <tr className="border-b border-line"><th className="px-6 py-3">Rating</th><th className="px-3 py-3">Review</th><th className="px-3 py-3">Product</th><th className="px-3 py-3">By</th><th className="px-3 py-3">Date</th><th className="px-6 py-3 text-right">Shown</th></tr>
            </thead>
            <tbody>
              {(reviews.data ?? []).map((r) => (
                <tr key={r.id} className={`border-b border-line/60 align-top ${r.is_visible ? '' : 'opacity-50'}`}>
                  <td className="px-6 py-3"><Stars value={r.rating} size={12} /></td>
                  <td className="max-w-md px-3 py-3"><p className="font-medium">{r.title}</p><p className="text-muted">{r.body}</p></td>
                  <td className="px-3 py-3"><Link to={`/p/${r.product_slug}`} className="hover:text-maroon-700">{r.product_name}</Link></td>
                  <td className="px-3 py-3 whitespace-nowrap">{r.author_name}{r.verified_buyer && <span className="ml-1 text-xs text-emerald-800">· verified</span>}</td>
                  <td className="px-3 py-3 whitespace-nowrap text-muted">{formatDate(r.created_at)}</td>
                  <td className="px-6 py-3 text-right">
                    <button className="btn-ghost" onClick={() => toggle.mutate(r)} disabled={toggle.isPending} aria-label={r.is_visible ? 'Hide review' : 'Show review'}>
                      {r.is_visible ? <Eye size={16} /> : <EyeOff size={16} />}
                    </button>
                  </td>
                </tr>
              ))}
              {!reviews.data?.length && <tr><td colSpan={6} className="px-6 py-10 text-center text-muted">No reviews yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <section className="card">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-xl">Newsletter subscribers</h2>
          <button className="btn-outline" onClick={() => exportCsv(subs.data ?? [])} disabled={!subs.data?.length}><Download size={14} /> Export CSV</button>
        </div>
        <ul className="divide-y divide-line/60 text-sm">
          {(subs.data ?? []).map((s) => (
            <li key={s.email} className="flex justify-between px-6 py-3"><span>{s.email}</span><span className="text-muted">{s.source} · {formatDate(s.created_at)}</span></li>
          ))}
          {!subs.data?.length && <li className="px-6 py-10 text-center text-muted">No subscribers yet.</li>}
        </ul>
      </section>
    </div>
  )
}
