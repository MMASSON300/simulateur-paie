import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { api } from './api'
import type { Role, User } from './types'

interface AuthValue {
  user: User | null
  loading: boolean
  adminUnlocked: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  unlockAdmin: (password: string) => Promise<void>
  refresh: () => Promise<void>
  hasRole: (...roles: Role[]) => boolean
  isAdmin: boolean
  canUseSimulator: boolean
  canAccessAdmin: boolean
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [adminUnlocked, setAdminUnlocked] = useState(false)
  const [loading, setLoading] = useState(true)

  const apply = (nextUser: User | null, unlocked = false) => {
    setUser(nextUser)
    setAdminUnlocked(nextUser ? unlocked || nextUser.roles.includes('admin') : false)
  }

  const refresh = async () => {
    try {
      const data = await api.me()
      apply(data.user, data.admin_unlocked)
    } catch {
      apply(null)
    }
  }

  useEffect(() => {
    refresh().finally(() => setLoading(false))
    const onUnauthorized = () => apply(null)
    window.addEventListener('auth:unauthorized', onUnauthorized)
    return () => window.removeEventListener('auth:unauthorized', onUnauthorized)
  }, [])

  const value = useMemo<AuthValue>(() => {
    const hasRole = (...roles: Role[]) => !!user && user.roles.some((r) => roles.includes(r))
    const isAdmin = hasRole('admin')
    return {
      user,
      loading,
      adminUnlocked,
      isAdmin,
      canUseSimulator: hasRole('admin', 'rh'),
      canAccessAdmin: hasRole('admin', 'rh'),
      hasRole,
      refresh,
      async login(username, password) {
        const data = await api.login(username, password)
        apply(data.user, data.admin_unlocked)
      },
      async logout() {
        await api.logout().catch(() => undefined)
        apply(null)
      },
      async unlockAdmin(password) {
        const data = await api.adminUnlock(password)
        apply(data.user, true)
      },
    }
  }, [user, loading, adminUnlocked])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider')
  return ctx
}
