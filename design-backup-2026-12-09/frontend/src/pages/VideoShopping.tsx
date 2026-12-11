import { useMutation, useQuery } from '@tanstack/react-query'
import { CalendarCheck, Video } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ErrorNote, Field, Notice } from '../components/ui'
import { useAuth } from '../context/auth'
import { api } from '../lib/api'
import type { Consultation, ProductPage } from '../lib/types'

interface Slots {
  date: string
  slots: { time: string; available: boolean }[]
  languages: string[]
}

function istDate(offsetDays: number) {
  const d = new Date(Date.now() + offsetDays * 86400000)
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
}

export default function VideoShopping() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => istDate(i)), [])
  const [day, setDay] = useState(days[0])
  const [time, setTime] = useState('')
  const [language, setLanguage] = useState('English')
  const [channel, setChannel] = useState<'WHATSAPP' | 'GOOGLE_MEET'>('WHATSAPP')
  const [name, setName] = useState(user?.name ?? '')
  const [phone, setPhone] = useState(user?.phone?.slice(-10) ?? '')
  const [notes, setNotes] = useState('')
  const [picked, setPicked] = useState<string[]>(() => (params.get('product') ? [params.get('product')!] : []))

  const slots = useQuery({ queryKey: ['slots', day], queryFn: () => api.get<Slots>('/api/consultations/slots', { day }) })
  const products = useQuery({ queryKey: ['products', 'all-for-shortlist'], queryFn: () => api.get<ProductPage>('/api/products', { page_size: 60, sort: 'featured' }) })
  const book = useMutation({
    mutationFn: () =>
      api.post<Consultation>('/api/consultations', { name, phone, slot_date: day, slot_time: time, language, channel, product_ids: picked, notes }),
    onSuccess: () => slots.refetch(),
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    book.mutate()
  }

  if (book.data)
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <CalendarCheck className="mx-auto h-12 w-12 text-gold-700" />
        <h1 className="mt-4 text-4xl text-maroon-700">You're booked!</h1>
        <p className="mt-2 text-muted">
          {new Date(book.data.slot_date).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} at {book.data.slot_time} IST, in {book.data.language}.
          We'll confirm on WhatsApp with the {book.data.channel === 'GOOGLE_MEET' ? 'Google Meet link' : 'video call'}.
        </p>
      </div>
    )

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="max-w-2xl">
        <p className="eyebrow">Live video shopping</p>
        <h1 className="text-5xl text-maroon-700">See the weave, live</h1>
        <p className="mt-2 text-muted">Book a 15-minute video call with our stylist. We'll drape sarees, show zari up close in daylight and help with sizing, in your language.</p>
      </div>
      <form onSubmit={submit} className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="text-2xl text-maroon-700">1. Pick a day</h2>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
              {days.map((d) => {
                const dt = new Date(d + 'T00:00:00')
                return (
                  <button type="button" key={d} onClick={() => { setDay(d); setTime('') }} className={`flex min-w-16 flex-col items-center rounded-xl border px-3 py-2 ${day === d ? 'border-maroon-700 bg-maroon-700 text-white' : 'border-ink/15 hover:border-maroon-700'}`}>
                    <span className="text-[11px] uppercase">{dt.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
                    <span className="text-lg font-semibold">{dt.getDate()}</span>
                    <span className="text-[11px]">{dt.toLocaleDateString('en-IN', { month: 'short' })}</span>
                  </button>
                )
              })}
            </div>
            <h2 className="mt-6 text-2xl text-maroon-700">2. Pick a time (IST)</h2>
            <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
              {(slots.data?.slots ?? []).map((s) => (
                <button type="button" key={s.time} disabled={!s.available} onClick={() => setTime(s.time)} className={`rounded-lg border py-2 text-sm ${time === s.time ? 'border-maroon-700 bg-maroon-700 text-white' : 'border-ink/15 hover:border-maroon-700'} disabled:cursor-not-allowed disabled:opacity-30`}>
                  {s.time}
                </button>
              ))}
            </div>
            {slots.data && slots.data.slots.every((s) => !s.available) && <p className="mt-2 text-sm text-muted">No slots left on this day. Try another.</p>}
          </section>

          <section className="card p-5">
            <h2 className="text-2xl text-maroon-700">3. Shortlist outfits to see (optional)</h2>
            <div className="mt-3 grid max-h-80 grid-cols-3 gap-3 overflow-y-auto sm:grid-cols-5">
              {(products.data?.items ?? []).map((p) => {
                const on = picked.includes(p.id)
                return (
                  <button type="button" key={p.id} onClick={() => setPicked(on ? picked.filter((x) => x !== p.id) : [...picked, p.id].slice(0, 10))} className={`overflow-hidden rounded-lg border-2 text-left ${on ? 'border-maroon-700' : 'border-transparent'}`}>
                    {p.image && <img src={p.image} alt="" className="aspect-[3/4] w-full object-cover" />}
                    <p className="truncate p-1 text-[11px]">{p.name}</p>
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-xs text-muted">{picked.length} selected (up to 10)</p>
          </section>
        </div>

        <aside className="card h-fit space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-2xl text-maroon-700"><Video size={20} /> Your details</h2>
          <Field label="Name"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="WhatsApp number"><input className="input" required inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <Field label="Preferred language">
            <select className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
              {(slots.data?.languages ?? ['English']).map((l) => <option key={l}>{l}</option>)}
            </select>
          </Field>
          <Field label="Call on">
            <select className="input" value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)}>
              <option value="WHATSAPP">WhatsApp video</option>
              <option value="GOOGLE_MEET">Google Meet</option>
            </select>
          </Field>
          <Field label="Anything we should prepare?"><textarea className="input min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Occasion, budget, colours you love…" /></Field>
          {time ? <Notice>{new Date(day + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} at {time} IST</Notice> : <p className="text-xs text-muted">Choose a time slot to continue.</p>}
          <ErrorNote error={book.error} />
          <button className="btn-primary w-full" disabled={!time || book.isPending}>Book my session</button>
        </aside>
      </form>
    </div>
  )
}
