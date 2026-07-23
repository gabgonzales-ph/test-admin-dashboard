// hooks/useAuthApi.ts
// Thin wrappers kept for backward compatibility.
// Components that previously called useLogin().execute() can migrate
// to useAuth().login() directly, but these still work in the interim.

import { useCallback } from 'react'
import { useAuth } from '@/context/AuthContext'
import { authClient } from '@/lib/betterAuth/auth-client'
import { apiRequest } from './apiRequest'

/**
 * Login — delegates to AuthContext which calls BetterAuth signIn.username.
 * Returns the same { execute, loading, error } shape as before via useApi.
 */
export function useLogin() {
  const { login } = useAuth()

  const execute = useCallback(
    async (credentials: { username: string; password: string }) => {
      const result = await login(credentials.username, credentials.password)
      if (result.status === 'error') {
        throw new Error(result.message || 'Invalid username or password')
      }
      return result
    },
    [login],
  )

  return { execute }
}

/**
 * Logout — delegates to AuthContext.
 */
export function useLogout() {
  const { logout } = useAuth()
  const execute = useCallback(() => logout('manual'), [logout])
  return { execute }
}

/**
 * Current user — reads from AuthContext (already populated from session).
 * Falls back to a live Elysia fetch for fields not in the session (last_login etc).
 */
export function useGetCurrentUser() {
  const execute = useCallback(async () => {
    return apiRequest('/users/me', { method: 'GET' })
  }, [])

  return { execute }
}

/**
 * Change password — still goes through the Elysia route which handles
 * bcrypt comparison and syncs the hash to both user_accounts and ba_account.
 */
export function useChangePassword() {
  const execute = useCallback(
    async (passwords: { currentPassword: string; newPassword: string }) => {
      return apiRequest('/users/me/password', {
        method: 'PATCH',
        body: JSON.stringify(passwords),
      })
    },
    [],
  )

  return { execute }
}

/**
 * TOTP setup — generates a TOTP secret and returns the QR code URI.
 * Show this in a setup modal before the user scans it.
 */
export function useTotpSetup() {
  const execute = useCallback(async () => {
    const result = await authClient.twoFactor.getTotpUri({ password: '' })
    if (result.error) throw new Error(result.error.message)
    return result.data
  }, [])

  return { execute }
}

/**
 * TOTP enable — verifies a code and marks TOTP as enabled for the account.
 */
export function useTotpEnable() {
  const execute = useCallback(async (code: string) => {
    const result = await authClient.twoFactor.verifyTotp({ code })
    if (result.error) throw new Error(result.error.message)
    return result.data
  }, [])

  return { execute }
}

/**
 * TOTP disable — requires password confirmation.
 */
export function useTotpDisable() {
  const execute = useCallback(async (password: string) => {
    const result = await authClient.twoFactor.disable({ password })
    if (result.error) throw new Error(result.error.message)
    return result.data
  }, [])

  return { execute }
}