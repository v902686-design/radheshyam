import type { TokenResponse } from './types'

const ACCESS_KEY = 'rs.access'
const REFRESH_KEY = 'rs.refresh'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const tokens = {
  get access() {
    return localStorage.getItem(ACCESS_KEY)
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY)
  },
  set(t: Pick<TokenResponse, 'access_token' | 'refresh_token'>) {
    localStorage.setItem(ACCESS_KEY, t.access_token)
    localStorage.setItem(REFRESH_KEY, t.refresh_token)
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}

function messageFrom(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail.length) {
      const first = detail[0] as { msg?: string; loc?: unknown[] }
      const field = Array.isArray(first.loc) ? String(first.loc[first.loc.length - 1]) : ''
      return `${field ? field.replace(/_/g, ' ') + ': ' : ''}${(first.msg ?? 'Invalid value').replace(/^Value error, /, '')}`
    }
  }
  return fallback
}

let refreshing: Promise<boolean> | null = null

async function tryRefresh(): Promise<boolean> {
  const refresh = tokens.refresh
  if (!refresh) return false
  refreshing ??= (async () => {
    try {
      const r = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refresh }),
      })
      if (!r.ok) {
        tokens.clear()
        return false
      }
      tokens.set(await r.json())
      return true
    } finally {
      setTimeout(() => (refreshing = null), 0)
    }
  })()
  return refreshing
}

type Options = Omit<RequestInit, 'body'> & { body?: unknown; params?: Record<string, unknown> }

function buildUrl(path: string, params?: Record<string, unknown>) {
  if (!params) return path
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue
    if (Array.isArray(v)) v.forEach((x) => qs.append(k, String(x)))
    else qs.set(k, String(v))
  }
  const s = qs.toString()
  return s ? `${path}?${s}` : path
}

export async function request<T>(path: string, opts: Options = {}, retry = true): Promise<T> {
  const headers = new Headers(opts.headers)
  const isForm = opts.body instanceof FormData
  if (opts.body !== undefined && !isForm) headers.set('Content-Type', 'application/json')
  if (tokens.access) headers.set('Authorization', `Bearer ${tokens.access}`)
  const res = await fetch(buildUrl(path, opts.params), {
    ...opts,
    headers,
    body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
  })
  if (res.status === 401 && retry && tokens.refresh && !path.startsWith('/api/auth/')) {
    if (await tryRefresh()) return request<T>(path, opts, false)
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  const body = text ? JSON.parse(text) : undefined
  if (!res.ok) throw new ApiError(res.status, messageFrom(body, `Request failed (${res.status})`))
  return body as T
}

export const api = {
  get: <T>(path: string, params?: Record<string, unknown>) => request<T>(path, { params }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
}

/** Opens an authenticated PDF in a new tab (adds the bearer token, which a plain link can't). */
export async function openPdf(path: string) {
  const win = window.open('', '_blank')
  const headers = new Headers()
  if (tokens.access) headers.set('Authorization', `Bearer ${tokens.access}`)
  let res = await fetch(path, { headers })
  if (res.status === 401 && (await tryRefresh())) {
    headers.set('Authorization', `Bearer ${tokens.access}`)
    res = await fetch(path, { headers })
  }
  if (!res.ok) {
    win?.close()
    throw new ApiError(res.status, messageFrom(await res.json().catch(() => null), 'Could not open the PDF'))
  }
  const url = URL.createObjectURL(await res.blob())
  if (win) win.location.href = url
  else window.location.href = url
}
