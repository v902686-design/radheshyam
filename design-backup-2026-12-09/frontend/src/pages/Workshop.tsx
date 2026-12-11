import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Badge, ErrorNote, PageLoader } from '../components/ui'
import { useAuth } from '../context/auth'
import { api, openPdf } from '../lib/api'
import { describeCustomization, formatDate, MEASUREMENT_FIELDS, STATUS_LABELS } from '../lib/format'
import type { Customization, Measurements, OrderStatus } from '../lib/types'

interface Job {
  order_number: string
  status: OrderStatus
  customer_ref: string
  expected_dispatch_date: string | null
  items: { product_name: string; sku: string; size: string; quantity: number; image_url: string; customization: Customization }[]
}

/** Master tailor view: garments, add-ons and measurements only. No contact details or prices. */
export default function Workshop() {
  const { user, loading, signOut } = useAuth()
  const [err, setErr] = useState<unknown>(null)
  const { data, isLoading, error } = useQuery({ queryKey: ['workshop'], queryFn: () => api.get<Job[]>('/api/workshop/jobs'), enabled: !!user, refetchInterval: 60_000 })
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login?next=/workshop" replace />
  if (user.role !== 'TAILOR' && user.role !== 'ADMIN') return <Navigate to="/" replace />

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Workshop</p>
          <h1 className="text-5xl text-maroon-700">Tailoring jobs</h1>
          <p className="text-sm text-muted">Sorted by dispatch date. Print a job sheet for the cutting table.</p>
        </div>
        <button className="btn-outline" onClick={signOut}>Sign out</button>
      </div>
      <ErrorNote error={error ?? err} />
      {isLoading ? <PageLoader /> : (
        <div className="mt-8 space-y-4">
          {(data ?? []).map((j) => (
            <div key={j.order_number} className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-display text-2xl">{j.order_number} <span className="text-base text-muted">· {j.customer_ref}</span></p>
                  <p className="text-xs text-muted">{j.expected_dispatch_date ? `Dispatch by ${formatDate(j.expected_dispatch_date)}` : ''}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="maroon">{STATUS_LABELS[j.status]}</Badge>
                  <button className="btn-outline" onClick={() => openPdf(`/api/workshop/jobs/${j.order_number}/job-sheet.pdf`).catch(setErr)}><Printer size={16} /> Job sheet</button>
                </div>
              </div>
              {j.items.map((it, i) => (
                <div key={i} className="mt-4 grid gap-4 border-t border-ink/10 pt-4 sm:grid-cols-[90px_1fr]">
                  <img src={it.image_url} alt="" className="aspect-[3/4] w-full rounded-lg bg-sand object-cover" />
                  <div className="text-sm">
                    <p className="font-medium">{it.product_name} · {it.sku}</p>
                    <p className="text-xs text-muted">Size {it.size} × {it.quantity}</p>
                    {describeCustomization(it.customization as Record<string, unknown>).map((d) => <p key={d} className="text-xs">{d}</p>)}
                    {it.customization.measurements && (
                      <div className="mt-2 grid grid-cols-4 gap-1 text-center text-xs sm:grid-cols-8">
                        {MEASUREMENT_FIELDS.map((f) => (
                          <div key={f.key} className="rounded bg-sand/60 p-1"><span className="text-[10px] text-muted">{f.label}</span><br /><b>{(it.customization.measurements as Measurements)[f.key]}″</b></div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}
          {data?.length === 0 && <p className="text-muted">No tailoring jobs right now.</p>}
        </div>
      )}
    </div>
  )
}
