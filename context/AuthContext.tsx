"use client";

// context/AuthContext.tsx
// Replaces sessionStorage token handling with BetterAuth HttpOnly cookie session.
// The public API (login, logout, hasPermission, isAdmin, useAuth, usePermissions)
// is identical — no changes needed in components that consume this context.

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from 'react'
import { signIn, signOut, useSession, authClient } from '@/lib/betterAuth/auth-client'
import { clearMemo } from '@/lib/csm/csmData'

// ── Constants ──────────────────────────────────────────────────────────────────

export const USER_ROLES = ['admin', 'staff'] as const
export type UserRole = typeof USER_ROLES[number]

export const SECTION_KEYS = [
  'dashboard',
  'banners',
  'news',
  'transparency',
  'downloadable-forms',
  'publications',
  'chatbot',
  'csm',
  'categories',
  'activity-logs',
  'user-management',
] as const
export type SectionKey = typeof SECTION_KEYS[number]

// ── Types ──────────────────────────────────────────────────────────────────────

export interface User {
  userId: number
  username: string
  role: UserRole
  permissions: string[]
  is_active?: boolean
  last_login?: string
  created_at?: string
  twoFactorEnabled?: boolean  
  office: string | null
}

export type TwoFactorState =
  | { required: false }
  | { required: true; userId: string }

export type LoginResult =
  | { status: 'ok' }
  | { status: 'totp_required' }
  | { status: 'error'; message: string; httpStatus?: number }

export interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  twoFactor: TwoFactorState
  login: (username: string, password: string) => Promise<LoginResult>
  verifyTotp: (code: string) => Promise<boolean>
  logout: (reason?: 'manual' | 'idle_timeout' | 'absolute_timeout') => Promise<void>
  hasPermission: (section: SectionKey) => boolean
  isAdmin: () => boolean
}

// ── Context ────────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextType | undefined>(undefined)

// ── Provider ───────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: ReactNode }) {

  // BetterAuth reactive session hook — re-renders on session change
  const { data: session, isPending } = useSession()

  const [twoFactor, setTwoFactor] = useState<TwoFactorState>({ required: false })

  // Derive User from BetterAuth session. The ba_user additionalFields
  // (role, permissions, is_active, username) are present on session.user.
  const user: User | null = session?.user
    ? mapSessionUser(session.user as SessionUserWithExtras)
    : null

  // ── Login ──────────────────────────────────────────────────────────────────

  const login = useCallback(
    async (username: string, password: string): Promise<LoginResult> => {
      clearMemo() // nothing cached for a previous account may carry over
      const result = await signIn.username({ username, password })

      if (result.error) {
        console.error('[LOGIN] error:', result.error.message, 'status:', result.error.status)
        return {
          status: 'error',
          message: result.error.message ?? 'Login failed',
          httpStatus: result.error.status,
        }
      }

      // BetterAuth twoFactor plugin returns twoFactorRedirect when TOTP is enabled
      if ((result.data as any)?.twoFactorRedirect) {
        setTwoFactor({ required: true, userId: (result.data as any).userId ?? '' })
        return { status: 'totp_required' }
      }

      setTwoFactor({ required: false })
      return { status: 'ok' }
    },
    [],
  )

  // ── TOTP verification ──────────────────────────────────────────────────────

  const verifyTotp = useCallback(async (code: string): Promise<boolean> => {
    const result = await authClient.twoFactor.verifyTotp({ code })
    if (result.error) {
      console.error('[TOTP] verification error:', result.error.message)
      return false
    }
    setTwoFactor({ required: false })
    return true
  }, [])

  // ── Logout ─────────────────────────────────────────────────────────────────

  const logout = useCallback(
    async (reason: 'manual' | 'idle_timeout' | 'absolute_timeout' = 'manual') => {
      try {
        // Log the reason to the audit trail via Elysia before killing the session
        await fetch('/api/users/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason }),
          credentials: 'include', // sends the BetterAuth session cookie
        })
      } catch (err) {
        console.error('[LOGOUT] audit call failed:', err)
      }

      await signOut()
      clearMemo()

      const redirectUrl = reason === 'manual' ? '/login' : `/login?reason=${reason}`
      // Full page load: drops every in-memory cache and component state of this account
      window.location.replace(redirectUrl)
    },
    [],
  )

  // ── Helpers ────────────────────────────────────────────────────────────────

  const isAdmin = useCallback((): boolean => user?.role === 'admin', [user])

  const hasPermission = useCallback(
    (section: SectionKey): boolean => {
      if (!user) return false
      return user.permissions.includes(section)
    },
    [user],
  )

  // ── Absolute session expiry ────────────────────────────────────────────────
  // Window-focus session refetch is disabled, so enforce the server-side
  // expiry (expiresAt) on the client. Assumes the server does not extend the
  // session (session.updateAge >= expiresIn); if sliding sessions are enabled,
  // rely on the 401 handling in hooks/apiRequest.ts instead.

  const expiresAt = session?.session?.expiresAt

  useEffect(() => {
    if (!user || !expiresAt) return

    const msLeft = new Date(expiresAt).getTime() - Date.now()
    // setTimeout overflows past ~24.8 days; sessions here are far shorter.
    const timer = setTimeout(
      () => logout('absolute_timeout'),
      Math.min(Math.max(msLeft, 0), 2_147_483_647),
    )

    // Timers are throttled/paused while the machine sleeps, so also check
    // when the tab becomes visible again (a local clock check, no network).
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() >= new Date(expiresAt).getTime()) {
        logout('absolute_timeout')
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [user, expiresAt, logout])

  // ── Idle timeout ───────────────────────────────────────────────────────────
  // Logs out after 30 minutes of no interaction.

  useEffect(() => {
    if (!user) return

    const IDLE_MS = 30 * 60 * 1000
    let timer: ReturnType<typeof setTimeout>

    const reset = () => {
      clearTimeout(timer)
      timer = setTimeout(() => logout('idle_timeout'), IDLE_MS)
    }

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart']
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    reset()

    return () => {
      clearTimeout(timer)
      events.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [user, logout])

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading: isPending,
        twoFactor,
        login,
        verifyTotp,
        logout,
        hasPermission,
        isAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// ── Consumer hooks ─────────────────────────────────────────────────────────────

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export function usePermissions() {
  const { user, hasPermission, isAdmin } = useAuth()
  return {
    isAdmin: isAdmin(),
    canManageUsers: hasPermission('user-management'),
    hasPermission,
    role: user?.role,
    permissions: user?.permissions ?? [],
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────────

interface SessionUserWithExtras {
  id: string
  name: string
  email: string
  username?: string
  role?: string
  permissions?: string[]
  is_active?: boolean
  twoFactorEnabled?: boolean  // add this
  createdAt?: string | Date
  updatedAt?: string | Date
  office?: string | null
}

function mapSessionUser(u: SessionUserWithExtras): User {
  return {
    userId: parseInt(u.id, 10) || 0,
    username: u.username ?? u.name,
    role: (u.role ?? 'uploader') as UserRole,
    permissions: Array.isArray(u.permissions) ? u.permissions : [],
    is_active: u.is_active ?? true,
    twoFactorEnabled: u.twoFactorEnabled ?? false,  // add this
    created_at: typeof u.createdAt === 'string' ? u.createdAt : u.createdAt?.toISOString(),
    office: u.office ?? null,
  }
}