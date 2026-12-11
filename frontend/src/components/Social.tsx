import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import type { PublicConfig } from '../lib/types'
import { ErrorNote } from './ui'

type Network = 'instagram' | 'facebook' | 'youtube' | 'pinterest' | 'x'

const ICONS: Record<Network, { label: string; path: string }> = {
  instagram: { label: 'Instagram', path: 'M12 2.2c3.2 0 3.6 0 4.8.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1 .4 2.2.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1 .4-2.2.4-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1-.4 2.2-.4C8.4 2.2 8.8 2.2 12 2.2zm0 4.6a5.2 5.2 0 1 0 0 10.4 5.2 5.2 0 0 0 0-10.4zm0 8.6a3.4 3.4 0 1 1 0-6.8 3.4 3.4 0 0 1 0 6.8zm5.4-9.9a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z' },
  facebook: { label: 'Facebook', path: 'M13.5 21.9v-7.7h2.6l.4-3h-3V9.3c0-.9.2-1.5 1.5-1.5h1.6V5.1c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.8v3h2.6v7.7h3.1z' },
  youtube: { label: 'YouTube', path: 'M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3L10 15z' },
  pinterest: { label: 'Pinterest', path: 'M12 2a10 10 0 0 0-3.6 19.3c-.1-.8-.2-2 0-2.9l1.2-5s-.3-.6-.3-1.5c0-1.4.8-2.5 1.8-2.5.9 0 1.3.7 1.3 1.4 0 .9-.6 2.2-.8 3.4-.2 1 .5 1.9 1.6 1.9 1.9 0 3.3-2 3.3-4.9 0-2.6-1.8-4.4-4.5-4.4-3 0-4.8 2.3-4.8 4.6 0 .9.4 1.9.8 2.4.1.1.1.2.1.3l-.3 1.2c0 .2-.2.2-.4.1-1.4-.6-2.2-2.6-2.2-4.2 0-3.4 2.5-6.6 7.2-6.6 3.8 0 6.7 2.7 6.7 6.3 0 3.7-2.4 6.8-5.7 6.8-1.1 0-2.2-.6-2.5-1.3l-.7 2.6c-.2.9-.9 2.1-1.3 2.9A10 10 0 1 0 12 2z' },
  x: { label: 'X', path: 'M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.2-8.3L1.8 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z' },
}

export function SocialLinks({ config, className = '' }: { config?: PublicConfig; className?: string }) {
  if (!config) return null
  const social = config.social ?? {}
  const networks = (Object.keys(ICONS) as Network[]).filter((n) => social[n] || config.dev_mode)
  if (!networks.length) return null
  return (
    <ul className={`flex items-center gap-2 ${className}`}>
      {networks.map((n) => {
        const href = social[n]
        const icon = (
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <path d={ICONS[n].path} />
          </svg>
        )
        return (
          <li key={n}>
            {href ? (
              <a href={href} target="_blank" rel="noreferrer" aria-label={`Radheshyam on ${ICONS[n].label}`} className="flex h-10 w-10 items-center justify-center border border-gold-300/40 text-gold-300 transition hover:border-gold-300 hover:bg-gold-300 hover:text-ink">
                {icon}
              </a>
            ) : (
              <span title={`Add SOCIAL_${n.toUpperCase()} to .env to link ${ICONS[n].label}`} className="flex h-10 w-10 items-center justify-center border border-dashed border-ivory/25 text-ivory/35">
                {icon}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function NewsletterSignup({ source = 'footer' }: { source?: string }) {
  const [email, setEmail] = useState('')
  const sub = useMutation({ mutationFn: () => api.post('/api/newsletter', { email, source }) })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    sub.mutate()
  }
  return (
    <section className="border-y border-line bg-sand/60">
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-14 md:grid-cols-2 lg:px-8">
        <div>
          <p className="eyebrow">The Radheshyam letter</p>
          <h2 className="mt-3 text-3xl md:text-4xl">
            New weaves, first <span className="italic">look</span>.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">Be the first to see new arrivals, festive edits and one-of-a-kind pieces. One letter a month, no spam.</p>
        </div>
        {sub.isSuccess ? (
          <p className="flex items-center gap-2 font-display text-2xl text-maroon-700"><Check className="text-emerald-700" /> You're on the list. Thank you!</p>
        ) : (
          <form onSubmit={submit} className="w-full">
            <div className="flex border-b border-ink/30 focus-within:border-maroon-700">
              <label className="flex-1">
                <span className="sr-only">Email address</span>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email address" className="w-full bg-transparent py-3 text-base outline-none placeholder:text-muted/70" />
              </label>
              <button className="inline-flex items-center gap-2 px-2 text-xs tracking-[0.18em] text-maroon-700 uppercase disabled:opacity-50" disabled={sub.isPending}>
                Subscribe <ArrowRight size={14} />
              </button>
            </div>
            <div className="mt-2"><ErrorNote error={sub.error} /></div>
          </form>
        )}
      </div>
    </section>
  )
}
