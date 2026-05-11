// backend/middleware/auth.ts

import { Elysia } from 'elysia'
import { jwtPlugin } from '@/backend/config/jwt'
import { verifyToken, type AuthUser } from '@/lib/auth'
import { authenticatedSupabase } from '@/backend/config/database'
import { AppError } from '@/backend/middleware/error'
import { cookies } from 'next/headers'
import type { SectionKey } from '@/backend/schemas/users'

export type { AuthUser }

// ─── Assertion helper ─────────────────────────────────────────────────────────

export function assertUser(user: AuthUser | null | undefined): asserts user is AuthUser {
  if (!user) throw new AppError('Unauthorized', 'AUTHENTICATION_ERROR', 401)
}

// ─── Admin check ──────────────────────────────────────────────────────────────

export function isAdmin(user: AuthUser): boolean {
  return user.role === 'admin'
}

// ─── Function-based helpers ───────────────────────────────────────────────────

async function extractToken(request: Request): Promise<string | undefined> {
  const auth = request.headers.get('authorization')
  if (auth?.startsWith('Bearer ')) return auth.slice(7)
  const cookieStore = await cookies()
  return cookieStore.get('token')?.value
}

export async function getUser(request: Request): Promise<AuthUser | null> {
  const token = await extractToken(request)
  return verifyToken(token)
}

// ─── Elysia middleware ────────────────────────────────────────────────────────

export const authMiddleware = new Elysia({ name: 'auth' })
  .use(jwtPlugin)
  .derive({ as: 'global' }, async ({ request }) => {
    let token: string | undefined

    // Try Authorization header first
    const auth = request.headers.get('authorization')
    if (auth?.startsWith('Bearer ')) token = auth.slice(7)

    // Fall back to cookie
    if (!token) {
      const cookieHeader = request.headers.get('cookie')
      if (cookieHeader) {
        const match = cookieHeader.match(/token=([^;]+)/)
        token = match ? match[1] : undefined
      }
    }

    if (!token) return { user: null as AuthUser | null, token: null }

    const user = await verifyToken(token)
    if (!user) return { user: null as AuthUser | null, token: null }

    console.log('[AUTH] Token verified for user:', user.username)
    return { user, authenticatedSupabase, token }
  })

// ─── Auth-only guard (any logged-in user) ────────────────────────────────────

export const requireAuth = () =>
  new Elysia({ name: `require-auth-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      const user: AuthUser | null = ctx.user
      if (!user) {
        ctx.set.status = 401
        throw new AppError('No authorization token provided', 'AUTHENTICATION_ERROR', 401)
      }
    })

// ─── Admin-only guard ─────────────────────────────────────────────────────────

export const requireAdmin = () =>
  new Elysia({ name: `require-admin-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      const user: AuthUser | null = ctx.user
      if (!user) {
        ctx.set.status = 401
        throw new AppError('No authorization token provided', 'AUTHENTICATION_ERROR', 401)
      }
      if (!isAdmin(user)) {
        ctx.set.status = 403
        throw new AppError('Access denied. Admin role required.', 'AUTHORIZATION_ERROR', 403)
      }
    })

// ─── Permission-based guard ───────────────────────────────────────────────────
// Admin bypasses all permission checks.
// Other users must have the section key in their permissions array.

export const requirePermission = (section: SectionKey) =>
  new Elysia({ name: `require-permission-${section}-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      const user: AuthUser | null = ctx.user
      if (!user) {
        ctx.set.status = 401
        throw new AppError('No authorization token provided', 'AUTHENTICATION_ERROR', 401)
      }
      if (isAdmin(user)) return // admin always passes
      const permissions: string[] = user.permissions ?? []
      if (!permissions.includes(section)) {
        ctx.set.status = 403
        throw new AppError(
          `Access denied. Required permission: ${section}`,
          'AUTHORIZATION_ERROR',
          403,
        )
      }
    })

// ─── Legacy aliases (kept for any routes not yet migrated) ───────────────────
// These all resolve to requireAuth so the app doesn't break during transition.
// Remove once all routes are updated to use requirePermission().

export const requireAdminOrPublisher = requireAuth
export const requireAdminOrUploader  = requireAuth
export const requireAnyRole          = requireAuth