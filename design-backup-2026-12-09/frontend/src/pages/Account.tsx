import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import MeasurementForm, { emptyMeasurements, MeasurementGuide, parseMeasurements, toDraft, type MeasurementDraft } from '../components/MeasurementForm'
import { Badge, ErrorNote, Field, Modal, PageLoader } from '../components/ui'
import { useAuth } from '../context/auth'
import { api } from '../lib/api'
import { formatDate, MEASUREMENT_FIELDS, rupees, STATUS_LABELS } from '../lib/format'
import type { Consultation, MeasurementProfile, OrderSummary } from '../lib/types'

function Profiles() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['measurements'], queryFn: () => api.get<MeasurementProfile[]>('/api/measurements') })
  const [editing, setEditing] = useState<MeasurementProfile | 'new' | null>(null)
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [draft, setDraft] = useState<MeasurementDraft>(emptyMeasurements())
  const [focus, setFocus] = useState<string>()

  const open = (p: MeasurementProfile | 'new') => {
    setEditing(p)
    setName(p === 'new' ? '' : p.name)
    setNotes(p === 'new' ? '' : p.notes)
    setDraft(p === 'new' ? emptyMeasurements() : toDraft(p))
  }
  const save = useMutation({
    mutationFn: async () => {
      const m = parseMeasurements(draft)
      if (typeof m === 'string') throw new Error(m)
      const body = { name, notes, ...m }
      return editing === 'new' ? api.post('/api/measurements', body) : api.put(`/api/measurements/${(editing as MeasurementProfile).id}`, body)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['measurements'] })
      setEditing(null)
    },
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/api/measurements/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['measurements'] }),
  })

  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="text-3xl text-maroon-700">Measurement profiles</h2>
        <button className="btn-outline" onClick={() => open('new')}><Plus size={16} /> Add profile</button>
      </div>
      <p className="text-sm text-muted">Save measurements for yourself and family members and pick them at checkout.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {(data ?? []).map((p) => (
          <div key={p.id} className="card p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-display text-2xl">{p.name}</p>
                <p className="text-xs text-muted">Updated {formatDate(p.updated_at)}</p>
              </div>
              <div className="flex gap-1">
                <button className="rounded-full p-2 hover:bg-ink/5" onClick={() => open(p)} aria-label={`Edit ${p.name}`}><Pencil size={14} /></button>
                <button className="rounded-full p-2 hover:bg-red-50" onClick={() => confirm(`Delete ${p.name}?`) && remove.mutate(p.id)} aria-label={`Delete ${p.name}`}><Trash2 size={14} /></button>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
              {MEASUREMENT_FIELDS.map((f) => (
                <div key={f.key} className="rounded-lg bg-sand/60 p-1.5">
                  <dt className="text-muted">{f.label.replace(' depth', '').replace(' length', '')}</dt>
                  <dd className="font-semibold">{p[f.key]}″</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
        {data?.length === 0 && <p className="text-sm text-muted">No profiles yet.</p>}
      </div>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'New profile' : 'Edit profile'} wide>
        <div className="grid gap-6 md:grid-cols-[1fr_180px]">
          <div className="space-y-4">
            <Field label="Profile name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Me, Amma, Priya…" /></Field>
            <MeasurementForm value={draft} onChange={setDraft} onFocusField={setFocus} />
            <Field label="Notes"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Prefers relaxed fit" /></Field>
            <ErrorNote error={save.error} />
            <button className="btn-primary w-full" onClick={() => save.mutate()} disabled={!name.trim() || save.isPending}>Save profile</button>
          </div>
          <div className="hidden h-72 md:block"><MeasurementGuide highlight={focus} /></div>
        </div>
      </Modal>
    </section>
  )
}

export default function Account() {
  const { user, loading, signOut } = useAuth()
  const orders = useQuery({ queryKey: ['my-orders'], queryFn: () => api.get<OrderSummary[]>('/api/orders'), enabled: !!user })
  const bookings = useQuery({ queryKey: ['my-bookings'], queryFn: () => api.get<Consultation[]>('/api/consultations/mine'), enabled: !!user })
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login?next=/account" replace />

  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">My account</p>
          <h1 className="text-5xl text-maroon-700">Namaste, {user.name.split(' ')[0] || 'there'}</h1>
          <p className="text-sm text-muted">{user.phone ?? user.email}</p>
        </div>
        <button className="btn-outline" onClick={signOut}>Sign out</button>
      </div>

      <section>
        <h2 className="text-3xl text-maroon-700">Orders</h2>
        <ErrorNote error={orders.error} />
        <div className="mt-4 divide-y divide-ink/10 rounded-2xl border border-ink/10 bg-white">
          {(orders.data ?? []).map((o) => (
            <Link key={o.id} to={`/orders/${o.order_number}`} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-sand/40">
              <div>
                <p className="font-medium">{o.order_number}</p>
                <p className="text-xs text-muted">{formatDate(o.created_at)} · {o.item_count} item(s)</p>
              </div>
              <Badge tone={o.status === 'DELIVERED' ? 'green' : o.status === 'CANCELLED' ? 'red' : 'maroon'}>{STATUS_LABELS[o.status]}</Badge>
              <span className="font-semibold">{rupees(o.total)}</span>
            </Link>
          ))}
          {orders.data?.length === 0 && <p className="p-4 text-sm text-muted">No orders yet.</p>}
        </div>
      </section>

      <Profiles />

      <section>
        <h2 className="text-3xl text-maroon-700">Video consultations</h2>
        <div className="mt-4 space-y-2">
          {(bookings.data ?? []).map((b) => (
            <div key={b.id} className="card flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <span>{formatDate(b.slot_date)} at {b.slot_time} IST · {b.language}</span>
              <Badge tone={b.status === 'CONFIRMED' ? 'green' : b.status === 'CANCELLED' ? 'red' : 'gold'}>{b.status.toLowerCase()}</Badge>
              {b.meeting_link && <a className="text-maroon-700 underline" href={b.meeting_link} target="_blank" rel="noreferrer">Join</a>}
            </div>
          ))}
          {bookings.data?.length === 0 && (
            <p className="text-sm text-muted">None booked. <Link to="/video-shopping" className="underline">Book a live session</Link>.</p>
          )}
        </div>
      </section>
    </div>
  )
}
