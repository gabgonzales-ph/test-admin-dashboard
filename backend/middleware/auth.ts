// backend/middleware/auth.ts
// Replaces JWT verifyToken with BetterAuth session lookup.
// The AuthUser shape is identical to before — no changes needed in routes.

import { Elysia } from 'elysia'
import { auth, type AuthUser } from '@/lib/auth'
import { authenticatedSupabase } from '@/backend/config/database'
import { AppError } from '@/backend/middleware/error'
import type { SectionKey } from '@/backend/schemas/users'

export type { AuthUser }

export function assertUser(user: AuthUser | null | undefined): asserts user is AuthUser {
  if (!user) throw new AppError('Unauthorized', 'AUTHENTICATION_ERROR', 401)
}

export function isAdmin(user: AuthUser): boolean {
  return user.role === 'admin'
}

// ── Core middleware ────────────────────────────────────────────────────────────

export const authMiddleware = new Elysia({ name: 'auth' })
  .derive({ as: 'global' }, async ({ request }) => {

    // ── DEBUG (remove after confirming auth works) ──────────────────────────
    const cookieHeader = request.headers.get('cookie')
    console.log('[AUTH] cookie header:', cookieHeader ?? 'NONE')
    // ───────────────────────────────────────────────────────────────────────

    let session: Awaited<ReturnType<typeof auth.api.getSession>> = null

    try {
      session = await auth.api.getSession({ headers: request.headers })
    } catch (err) {
      // getSession throws when BETTER_AUTH_SECRET is missing/wrong or the
      // token is malformed. Treat as unauthenticated rather than crashing.
      console.error('[AUTH] getSession error:', err)
      return { user: null as AuthUser | null }
    }

    // ── DEBUG ───────────────────────────────────────────────────────────────
    console.log('[AUTH] session user:', session?.user?.name ?? 'null')
    // ───────────────────────────────────────────────────────────────────────

    if (!session?.user) {
      return { user: null as AuthUser | null }
    }

    const baUser = session.user as typeof session.user & {
      username:    string
      role:        string
      permissions: string[]
      isActive:    boolean   // better-auth camelCases additionalFields on the session
    }

    // Guard: block inactive users even with a valid session
    if (baUser.isActive === false) {
      console.warn('[AUTH] user is inactive:', baUser.username)
      return { user: null as AuthUser | null }
    }

    let userId: number
    try {
      userId = await resolveUserId(baUser.username)
    } catch (err) {
      console.error('[AUTH] resolveUserId failed for', baUser.username, err)
      return { user: null as AuthUser | null }
    }

    const user: AuthUser = {
      userId,
      username:    baUser.username,
      role:        baUser.role        ?? 'uploader',
      permissions: baUser.permissions ?? [],
    }

    return { user, authenticatedSupabase }
  })

// ── userId resolution ──────────────────────────────────────────────────────────

async function resolveUserId(username: string): Promise<number> {
  const { data, error } = await authenticatedSupabase
    .from('user_accounts')
    .select('user_id')
    .eq('username', username)
    .single()

  if (error || !data) {
    throw new AppError('User account not found', 'AUTHENTICATION_ERROR', 401)
  }

  return data.user_id
}

// ── Guards ─────────────────────────────────────────────────────────────────────

export const requireAuth = () =>
  new Elysia({ name: `require-auth-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      if (!ctx.user) {
        ctx.set.status = 401
        throw new AppError('Authentication required', 'AUTHENTICATION_ERROR', 401)
      }
    })

export const requireAdmin = () =>
  new Elysia({ name: `require-admin-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      if (!ctx.user) {
        ctx.set.status = 401
        throw new AppError('Authentication required', 'AUTHENTICATION_ERROR', 401)
      }
      if (!isAdmin(ctx.user)) {
        ctx.set.status = 403
        throw new AppError('Access denied. Admin role required.', 'AUTHORIZATION_ERROR', 403)
      }
    })

export const requirePermission = (section: SectionKey) =>
  new Elysia({ name: `require-permission-${section}-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      if (!ctx.user) {
        ctx.set.status = 401
        throw new AppError('Authentication required', 'AUTHENTICATION_ERROR', 401)
      }
      if (isAdmin(ctx.user)) return
      const permissions: string[] = ctx.user.permissions ?? []
      if (!permissions.includes(section)) {
        ctx.set.status = 403
        throw new AppError(
          `Access denied. Required permission: ${section}`,
          'AUTHORIZATION_ERROR',
          403,
        )
      }
    })

export const requireAdminOrPublisher = () =>
  new Elysia({ name: `require-admin-or-publisher-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      if (!ctx.user) {
        ctx.set.status = 401
        throw new AppError('Authentication required', 'AUTHENTICATION_ERROR', 401)
      }
      const role: string = ctx.user.role
      if (role !== 'admin' && role !== 'publisher') {
        ctx.set.status = 403
        throw new AppError(
          'Access denied. Admin or Publisher role required.',
          'AUTHORIZATION_ERROR',
          403,
        )
      }
    })

export const requireAdminOrUploader = () =>
  new Elysia({ name: `require-admin-or-uploader-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      if (!ctx.user) {
        ctx.set.status = 401
        throw new AppError('Authentication required', 'AUTHENTICATION_ERROR', 401)
      }
      const role: string = ctx.user.role
      if (role !== 'admin' && role !== 'uploader') {
        ctx.set.status = 403
        throw new AppError(
          'Access denied. Admin or Uploader role required.',
          'AUTHORIZATION_ERROR',
          403,
        )
      }
    })

export const requireAnyRole = requireAuth