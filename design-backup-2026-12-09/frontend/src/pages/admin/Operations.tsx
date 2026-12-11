import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge, ErrorNote, Field, Notice, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate, rupees } from '../../lib/format'
import type { Consultation, ProductPage } from '../../lib/types'
import { AdminTitle } from './AdminLayout'

export function AdminConsultations() {
  const qc = useQueryClient()
  const [past, setPast] = useState(false)
  const { data, isLoading, error } = useQuery({ queryKey: ['admin', 'consultations', past], queryFn: () => api.get<Consultation[]>('/api/admin/consultations', { include_past: past }) })
  const products = useQuery({ queryKey: ['products', 'all-for-shortlist'], queryFn: () => api.get<ProductPage>('/api/products', { page_size: 60, sort: 'featured' }) })
  const update = useMutation({
    mutationFn: ({ id, ...body }: { id: string; status?: string; meeting_link?: string }) => api.patch(`/api/admin/consultations/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'consultations'] }),
  })
  const byDay = (data ?? []).reduce<Record<string, Consultation[]>>((acc, c) => {
    ;(acc[c.slot_date] ??= []).push(c)
    return acc
  }, {})
  const nameOf = (id: string) => products.data?.items.find((p) => p.id === id)

  return (
    <div>
      <AdminTitle title="Video consultations" sub="15-minute live shopping sessions (IST)">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-maroon-700" checked={past} onChange={(e) => setPast(e.target.checked)} /> Include past</label>
      </AdminTitle>
      <ErrorNote error={error ?? update.error} />
      {isLoading ? <PageLoader /> : Object.keys(byDay).length === 0 ? <p className="text-muted">No sessions booked.</p> : (
        <div className="space-y-6">
          {Object.entries(byDay).map(([day, list]) => (
            <section key={day}>
              <h2 className="mb-2 text-2xl text-maroon-700">{formatDate(day)}</h2>
              <div className="space-y-2">
                {list.map((c) => (
                  <div key={c.id} className="card grid gap-3 p-4 text-sm md:grid-cols-[90px_1fr_1fr_auto]">
                    <div className="font-display text-2xl">{c.slot_time}</div>
                    <div>
                      <p className="font-medium">{c.name} · {c.phone}</p>
                      <p className="text-xs text-muted">{c.language} · {c.channel === 'GOOGLE_MEET' ? 'Google Meet' : 'WhatsApp video'}</p>
                      {c.notes && <p className="mt-1 text-xs">“{c.notes}”</p>}
                      <div className="mt-2 flex gap-1">
                        {c.product_ids.map((id) => {
                          const p = nameOf(id)
                          return p?.image ? <a key={id} href={`/p/${p.slug}`} target="_blank" rel="noreferrer" title={p.name}><img src={p.image} alt={p.name} className="h-12 w-9 rounded object-cover" /></a> : null
                        })}
                      </div>
                    </div>
                    <Field label="Meeting link">
                      <input className="input" defaultValue={c.meeting_link} placeholder="https://meet.google.com/…" onBlur={(e) => e.target.value !== c.meeting_link && update.mutate({ id: c.id, meeting_link: e.target.value })} />
                    </Field>
                    <div className="flex flex-col items-end gap-2">
                      <Badge tone={c.status === 'CONFIRMED' ? 'green' : c.status === 'CANCELLED' ? 'red' : c.status === 'COMPLETED' ? 'neutral' : 'gold'}>{c.status.toLowerCase()}</Badge>
                      <select className="input w-auto text-xs" value={c.status} onChange={(e) => update.mutate({ id: c.id, status: e.target.value })}>
                        {['REQUESTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED'].map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

interface SettingsResponse {
  values: Record<string, number | boolean>
  descriptions: Record<string, string>
}
interface RiskPin {
  pincode: string
  reason: string
  created_at: string
}

export function AdminSettings() {
  const qc = useQueryClient()
  const settings = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<SettingsResponse>('/api/admin/settings') })
  const pins = useQuery({ queryKey: ['admin', 'cod-pins'], queryFn: () => api.get<RiskPin[]>('/api/admin/cod-pincodes') })
  const [draft, setDraft] = useState<Record<string, number | boolean>>({})
  const [pin, setPin] = useState('')
  const [reason, setReason] = useState('High RTO')
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (settings.data) setDraft(settings.data.values)
  }, [settings.data])

  const save = useMutation({
    mutationFn: () => api.put<SettingsResponse>('/api/admin/settings', { values: draft }),
    onSuccess: (r) => {
      qc.setQueryData(['admin', 'settings'], r)
      qc.invalidateQueries({ queryKey: ['fees'] })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    },
  })
  const addPin = useMutation({
    mutationFn: () => api.post('/api/admin/cod-pincodes', { pincode: pin, reason }),
    onSuccess: () => { setPin(''); qc.invalidateQueries({ queryKey: ['admin', 'cod-pins'] }) },
  })
  const delPin = useMutation({ mutationFn: (p: string) => api.del(`/api/admin/cod-pincodes/${p}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'cod-pins'] }) })

  if (settings.isLoading) return <PageLoader />
  const money = (k: string) => k.endsWith('_fee') || k.endsWith('_value') || k.endsWith('_threshold')

  return (
    <div className="space-y-8">
      <AdminTitle title="COD rules & settings" sub="Add-on fees, shipping, Cash on Delivery risk controls and consultation hours" />
      <section className="card p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(draft).map(([k, v]) => (
            <Field key={k} label={settings.data?.descriptions[k]?.replace(' (paise)', '') ?? k}>
              {typeof v === 'boolean' ? (
                <label className="flex h-[38px] items-center gap-2 text-sm"><input type="checkbox" className="accent-maroon-700" checked={v} onChange={(e) => setDraft({ ...draft, [k]: e.target.checked })} /> Enabled</label>
              ) : money(k) ? (
                <div className="relative">
                  <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted">₹</span>
                  <input className="input pl-7" type="number" min={0} value={v / 100} onChange={(e) => setDraft({ ...draft, [k]: Math.round(Number(e.target.value) * 100) })} />
                </div>
              ) : (
                <input className="input" type="number" min={0} value={v} onChange={(e) => setDraft({ ...draft, [k]: Number(e.target.value) })} />
              )}
            </Field>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <button className="btn-primary" onClick={() => save.mutate()} disabled={save.isPending}>Save settings</button>
          {saved && <span className="text-sm text-emerald-700">Saved</span>}
        </div>
        <ErrorNote error={save.error} />
        {typeof draft.cod_max_cart_value === 'number' && <p className="mt-3 text-xs text-muted">COD is switched off automatically for carts above {rupees(draft.cod_max_cart_value as number)} and for the PIN codes below.</p>}
      </section>

      <section className="card p-5">
        <h2 className="text-2xl text-maroon-700">High-risk PIN codes (no COD)</h2>
        <p className="text-sm text-muted">Shoppers in these PIN codes can still order with prepaid payment.</p>
        <form className="mt-4 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); addPin.mutate() }}>
          <input className="input w-32" placeholder="PIN code" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          <input className="input max-w-xs" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button className="btn-outline" disabled={pin.length !== 6}>Add</button>
        </form>
        <ErrorNote error={addPin.error} />
        <div className="mt-4 flex flex-wrap gap-2">
          {(pins.data ?? []).map((p) => (
            <span key={p.pincode} className="chip bg-white">
              <b>{p.pincode}</b> <span className="text-muted">{p.reason}</span>
              <button onClick={() => delPin.mutate(p.pincode)} aria-label={`Remove ${p.pincode}`}><Trash2 size={12} /></button>
            </span>
          ))}
        </div>
      </section>
    </div>
  )
}

interface NotificationRow {
  id: string
  channel: string
  recipient: string
  template: string
  payload: { params: string[] }
  status: string
  error: string
  created_at: string
}

export function AdminNotifications() {
  const { data, isLoading, error } = useQuery({ queryKey: ['admin', 'notifications'], queryFn: () => api.get<NotificationRow[]>('/api/admin/notifications'), refetchInterval: 15_000 })
  return (
    <div>
      <AdminTitle title="WhatsApp log" sub="Every order, tailoring and booking message. MOCKED means WhatsApp isn't connected yet." />
      <Notice>Before going live, create these approved templates in Meta Business Manager: order_placed, order_status_update, order_dispatched, consultation_booked, otp_code.</Notice>
      <ErrorNote error={error} />
      {isLoading ? <PageLoader /> : (
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead className="bg-sand/60 text-left text-xs text-muted uppercase"><tr>{['When', 'To', 'Template', 'Parameters', 'Status'].map((h) => <th key={h} className="p-3">{h}</th>)}</tr></thead>
            <tbody>
              {(data ?? []).map((n) => (
                <tr key={n.id} className="border-t border-ink/5">
                  <td className="p-3 text-muted">{formatDate(n.created_at, true)}</td>
                  <td className="p-3">+{n.recipient}</td>
                  <td className="p-3 font-mono text-xs">{n.template}</td>
                  <td className="p-3 text-xs">{n.payload.params.join(' · ')}</td>
                  <td className="p-3"><Badge tone={n.status === 'SENT' ? 'green' : n.status === 'FAILED' ? 'red' : 'gold'}>{n.status}</Badge>{n.error && <p className="text-xs text-red-700">{n.error.slice(0, 120)}</p>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
