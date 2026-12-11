import { AlertCircle, Loader2, Star, X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'

export function Spinner({ className = '' }: { className?: string }) {
  return <Loader2 className={`animate-spin text-maroon-700 ${className}`} size={20} aria-label="Loading" />
}

export function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner className="h-8 w-8" />
    </div>
  )
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null
  const message = error instanceof Error ? error.message : String(error)
  return (
    <div role="alert" className="flex items-start gap-2 border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
      <AlertCircle size={16} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  )
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'success' | 'warn' }) {
  const styles = {
    info: 'border-gold-300 bg-gold-300/20 text-ink',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    warn: 'border-amber-300 bg-amber-50 text-amber-900',
  }[tone]
  return <div className={`border px-3 py-2 text-sm ${styles}`}>{children}</div>
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h2 className="font-display text-4xl text-maroon-700">{title}</h2>
      {children && <div className="mt-3 text-sm text-muted">{children}</div>}
    </div>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'gold' | 'maroon' | 'green' | 'red' }) {
  const styles = {
    neutral: 'bg-ink/5 text-ink',
    gold: 'bg-gold-300 text-ink',
    maroon: 'bg-ivory text-maroon-700 border border-maroon-700/20',
    green: 'bg-emerald-50 text-emerald-800',
    red: 'bg-red-50 text-red-800',
  }[tone]
  return <span className={`inline-flex items-center px-2 py-0.5 text-[10px] font-medium tracking-[0.12em] uppercase ${styles}`}>{children}</span>
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
}

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEscape(open, onClose)
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-maroon-900/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[92vh] w-full overflow-y-auto border-t-2 border-gold-500 bg-ivory p-6 shadow-2xl sm:border sm:border-line ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-3xl text-maroon-700">{title}</h2>
          <button className="rounded-full p-1 hover:bg-ink/5" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Drawer({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEscape(open, onClose)
  return (
    <div className={`fixed inset-0 z-50 ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
      <div className={`absolute inset-0 bg-maroon-900/50 backdrop-blur-[2px] transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
      <aside
        role="dialog"
        aria-label={title}
        className={`absolute top-0 right-0 flex h-full w-full max-w-lg flex-col bg-ivory shadow-2xl transition-transform duration-500 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-5">
          <h2 className="font-display text-3xl text-maroon-700">{title}</h2>
          <button className="rounded-full p-1 hover:bg-ink/5" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{open && children}</div>
        {footer && <div className="border-t border-line bg-white px-6 py-5">{footer}</div>}
      </aside>
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

export function Stars({ value, size = 14, className = '' }: { value: number; size?: number; className?: string }) {
  const rounded = Math.round(value * 2) / 2
  return (
    <span className={`inline-flex items-center gap-0.5 text-gold-500 ${className}`} role="img" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className="relative inline-block" style={{ width: size, height: size }}>
          <Star size={size} strokeWidth={1.5} className="absolute inset-0 text-gold-500/40" />
          {rounded >= i - 0.5 && (
            <span className="absolute inset-0 overflow-hidden" style={{ width: rounded >= i ? '100%' : '50%' }}>
              <Star size={size} strokeWidth={1.5} className="fill-gold-500 text-gold-500" />
            </span>
          )}
        </span>
      ))}
    </span>
  )
}
