import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ErrorNote, Field, Notice } from '../components/ui'
import { useAuth } from '../context/auth'
import { api } from '../lib/api'
import type { TokenResponse, User } from '../lib/types'

type Mode = 'otp' | 'email' | 'register'

function homeFor(user: User, next: string | null) {
  if (next) return next
  if (user.role === 'ADMIN') return '/admin'
  if (user.role === 'TAILOR') return '/workshop'
  return '/account'
}

export default function Login() {
  const { user, signIn } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')
  const [mode, setMode] = useState<Mode>('otp')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [otpSent, setOtpSent] = useState<{ dev_otp?: string } | null>(null)

  const done = (t: TokenResponse) => {
    signIn(t)
    navigate(homeFor(t.user, next), { replace: true })
  }
  const sendOtp = useMutation({ mutationFn: () => api.post<{ dev_otp?: string }>('/api/auth/otp/send', { phone }), onSuccess: setOtpSent })
  const verifyOtp = useMutation({ mutationFn: () => api.post<TokenResponse>('/api/auth/otp/verify', { phone, code, name }), onSuccess: done })
  const emailLogin = useMutation({ mutationFn: () => api.post<TokenResponse>('/api/auth/login', { email, password }), onSuccess: done })
  const register = useMutation({ mutationFn: () => api.post<TokenResponse>('/api/auth/register', { name, email, password, phone: phone || null }), onSuccess: done })

  if (user) return <Navigate to={homeFor(user, next)} replace />

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'otp') (otpSent ? verifyOtp : sendOtp).mutate()
    else if (mode === 'email') emailLogin.mutate()
    else register.mutate()
  }
  const error = sendOtp.error ?? verifyOtp.error ?? emailLogin.error ?? register.error
  const pending = sendOtp.isPending || verifyOtp.isPending || emailLogin.isPending || register.isPending

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-center text-5xl text-maroon-700">Welcome</h1>
      <p className="mt-2 text-center text-sm text-muted">Sign in to track orders and save measurement profiles.</p>
      <div className="mt-8 flex rounded-full bg-sand p-1 text-sm">
        {(['otp', 'email', 'register'] as Mode[]).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={`flex-1 rounded-full py-2 ${mode === m ? 'bg-white shadow-sm' : 'text-muted'}`}>
            {m === 'otp' ? 'Mobile OTP' : m === 'email' ? 'Email' : 'Create account'}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="card mt-6 space-y-4 p-6">
        {mode === 'otp' && (
          <>
            <Field label="Mobile number">
              <input className="input" inputMode="tel" required value={phone} onChange={(e) => { setPhone(e.target.value); setOtpSent(null) }} placeholder="10-digit mobile" autoComplete="tel-national" />
            </Field>
            {otpSent && (
              <>
                {otpSent.dev_otp && <Notice tone="warn">Sandbox mode: your code is <b>{otpSent.dev_otp}</b>.</Notice>}
                <Field label="6-digit code">
                  <input className="input tracking-[0.4em]" inputMode="numeric" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />
                </Field>
                <Field label="Your name (first time only)">
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                </Field>
              </>
            )}
          </>
        )}
        {mode !== 'otp' && (
          <>
            {mode === 'register' && (
              <Field label="Name"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
            )}
            <Field label="Email"><input className="input" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
            <Field label="Password" hint={mode === 'register' ? 'At least 8 characters' : undefined}>
              <input className="input" type="password" required minLength={mode === 'register' ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} />
            </Field>
            {mode === 'register' && (
              <Field label="Mobile (optional)"><input className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
            )}
          </>
        )}
        <ErrorNote error={error} />
        <button className="btn-primary w-full" disabled={pending}>
          {mode === 'otp' ? (otpSent ? 'Verify & sign in' : 'Send OTP') : mode === 'email' ? 'Sign in' : 'Create account'}
        </button>
        {mode === 'email' && <p className="text-center text-xs text-muted">Boutique staff sign in here with their email.</p>}
      </form>
    </div>
  )
}
