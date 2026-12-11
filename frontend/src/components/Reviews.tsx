import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, Star } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/auth'
import { api } from '../lib/api'
import { formatDate } from '../lib/format'
import type { Review, ReviewSummary } from '../lib/types'
import { ErrorNote, Notice, Stars } from './ui'

function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0)
  const shown = hover || value
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Your rating" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`${i} star${i > 1 ? 's' : ''}`}
          onMouseEnter={() => setHover(i)}
          onClick={() => onChange(i)}
          className="p-0.5 transition hover:scale-110"
        >
          <Star size={26} strokeWidth={1.4} className={i <= shown ? 'fill-gold-500 text-gold-500' : 'text-gold-500/50'} />
        </button>
      ))}
    </div>
  )
}

function ReviewForm({ slug, onDone }: { slug: string; onDone: () => void }) {
  const [rating, setRating] = useState(0)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const submit = useMutation({ mutationFn: () => api.post<Review>(`/api/products/${slug}/reviews`, { rating, title, body }), onSuccess: onDone })
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (rating) submit.mutate()
  }
  return (
    <form onSubmit={send} className="space-y-4 border border-line bg-white p-6">
      <p className="font-display text-2xl">Share your experience</p>
      <StarPicker value={rating} onChange={setRating} />
      <label className="block">
        <span className="label">Headline</span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="What stood out?" />
      </label>
      <label className="block">
        <span className="label">Your review</span>
        <textarea className="input min-h-28" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} placeholder="Fabric, fit, colour, finishing…" />
      </label>
      <ErrorNote error={submit.error} />
      <button className="btn-primary" disabled={!rating || submit.isPending}>{submit.isPending ? 'Posting…' : 'Post review'}</button>
    </form>
  )
}

export default function Reviews({ slug }: { slug: string }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [writing, setWriting] = useState(false)
  const { data } = useQuery({ queryKey: ['reviews', slug, user?.id ?? 'anon'], queryFn: () => api.get<ReviewSummary>(`/api/products/${slug}/reviews`) })
  if (!data) return null
  const done = () => {
    setWriting(false)
    qc.invalidateQueries({ queryKey: ['reviews', slug] })
    qc.invalidateQueries({ queryKey: ['products', 'detail', slug] })
  }
  return (
    <section id="reviews" className="mt-24 scroll-mt-32 border-t border-line pt-16">
      <div className="grid gap-12 lg:grid-cols-[320px_1fr]">
        <div>
          <p className="eyebrow">Reviews</p>
          <h2 className="mt-3 text-4xl">
            What our <span className="italic">patrons</span> say
          </h2>
          {data.count > 0 ? (
            <div className="mt-6">
              <div className="flex items-end gap-3">
                <span className="font-display text-6xl leading-none">{data.average.toFixed(1)}</span>
                <div className="pb-1">
                  <Stars value={data.average} size={16} />
                  <p className="mt-1 text-xs text-muted">{data.count} review{data.count > 1 ? 's' : ''}</p>
                </div>
              </div>
              <ul className="mt-6 space-y-2">
                {[5, 4, 3, 2, 1].map((s) => {
                  const n = data.distribution[String(s)] ?? 0
                  return (
                    <li key={s} className="flex items-center gap-3 text-xs text-muted">
                      <span className="w-3">{s}</span>
                      <span className="h-1.5 flex-1 bg-sand"><span className="block h-full bg-gold-500" style={{ width: `${data.count ? (n / data.count) * 100 : 0}%` }} /></span>
                      <span className="w-6 text-right">{n}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">No reviews yet. Be the first to share how it looks and feels.</p>
          )}
          <div className="mt-8">
            {!user ? (
              <Link to={`/login?next=/p/${slug}%23reviews`} className="btn-outline">Sign in to write a review</Link>
            ) : data.already_reviewed ? (
              <Notice tone="success">Thank you, your review is posted.</Notice>
            ) : (
              !writing && <button className="btn-outline" onClick={() => setWriting(true)}>Write a review</button>
            )}
          </div>
        </div>
        <div className="space-y-6">
          {writing && data.can_review && <ReviewForm slug={slug} onDone={done} />}
          {data.items.map((r) => (
            <article key={r.id} className="border-b border-line pb-6">
              <div className="flex flex-wrap items-center gap-3">
                <Stars value={r.rating} />
                {r.title && <h3 className="font-display text-lg">{r.title}</h3>}
              </div>
              {r.body && <p className="mt-2 text-[15px] leading-relaxed text-ink/80">{r.body}</p>}
              <p className="mt-3 flex items-center gap-2 text-xs text-muted">
                {r.author_name} · {formatDate(r.created_at)}
                {r.verified_buyer && <span className="inline-flex items-center gap-1 text-emerald-800"><BadgeCheck size={13} /> Verified buyer</span>}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
