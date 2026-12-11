import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { api, tokens } from '../lib/api'
import type { TokenResponse, User } from '../lib/types'

interface AuthState {
  user: User | null
  loading: boolean
  signIn: (t: TokenResponse) => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => (tokens.access || tokens.refresh ? api.get<User>('/api/auth/me') : Promise.resolve(null)),
    retry: false,
    staleTime: 5 * 60_000,
  })

  const signIn = useCallback(
    (t: TokenResponse) => {
      tokens.set(t)
      qc.setQueryData(['me'], t.user)
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
    },
    [qc],
  )

  const signOut = useCallback(async () => {
    const refresh = tokens.refresh
    tokens.clear()
    if (refresh) await api.post('/api/auth/logout', { refresh_token: refresh }).catch(() => undefined)
    qc.setQueryData(['me'], null)
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' && q.queryKey[0] !== 'products' })
  }, [qc])

  const value = useMemo(
    () => ({ user: me.isError ? null : (me.data ?? null), loading: me.isLoading, signIn, signOut }),
    [me.data, me.isError, me.isLoading, signIn, signOut],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
