import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo } from 'react'
import { api } from './api.js'
import { isStaff } from './constants.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['me'],
    queryFn: () => api('/auth/me'),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  })

  // Call this with the `user` returned by login, sign-up and password routes.
  const setUser = useCallback(
    (user) => {
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' })
      queryClient.setQueryData(['me'], { user })
    },
    [queryClient],
  )

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    setUser(null)
  }, [setUser])

  useEffect(() => {
    const end = () => setUser(null)
    window.addEventListener('gc:session-ended', end)
    return () => window.removeEventListener('gc:session-ended', end)
  }, [setUser])

  const value = useMemo(
    () => ({ user: data?.user ?? null, loading: isPending, error: data ? null : error, refetch, setUser, logout }),
    [data, isPending, error, refetch, setUser, logout],
  )
  return <AuthContext value={value}>{children}</AuthContext>
}

export const useAuth = () => useContext(AuthContext)

// Where a person belongs right now, given their role and account state.
export function homeFor(user) {
  if (!user) return '/login'
  if (user.accountStatus !== 'active') return '/waiting'
  if (user.mustChangePassword) return '/change-password'
  if (user.role === 'campus_admin') return '/manage/dashboard'
  if (isStaff(user)) return '/manage/queue'
  return '/home'
}

// Only follow "next" links that stay inside this app.
export const safeNext = (value) => (value && /^\/(?![/\\])/.test(value) ? value : null)
