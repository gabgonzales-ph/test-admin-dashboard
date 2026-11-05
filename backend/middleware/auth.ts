// backend/middleware/auth.ts
// Replaces JWT verifyToken with BetterAuth session lookup.
// Resolves the user's database ID and assigned office.

import { Elysia } from 'elysia'
import { auth, type AuthUser } from '@/lib/auth'
import { authenticatedSupabase } from '@/backend/config/database'
import { AppError } from '@/backend/middleware/error'
import type { SectionKey } from '@/backend/schemas/users'

export type { AuthUser }

export function assertUser(
  user: AuthUser | null | undefined,
): asserts user is AuthUser {
  if (!user) {
    throw new AppError(
      'Unauthorized',
      'AUTHENTICATION_ERROR',
      401,
    )
  }
}

export function isAdmin(user: AuthUser): boolean {
  return user.role === 'admin'
}

// ── Core middleware ────────────────────────────────────────────────────────────

export const authMiddleware = new Elysia({ name: 'auth' })
  .derive({ as: 'global' }, async ({ request }) => {
    let session: Awaited<ReturnType<typeof auth.api.getSession>> = null

    try {
      session = await auth.api.getSession({
        headers: request.headers,
      })
    } catch (err) {
      // Treat invalid sessions or Better Auth configuration errors
      // as unauthenticated rather than crashing the request.
      console.error('[AUTH] getSession error:', err)

      return { user: null as AuthUser | null }
    }

    if (!session?.user) {
      return { user: null as AuthUser | null }
    }

    const baUser = session.user as typeof session.user & {
      username: string
    }

    let account: {
      userId: number
      office: string | null
      role: string
      permissions: string[]
      isActive: boolean
    }

    try {
      account = await resolveAccount(baUser.username)
    } catch (err) {
      console.error(
        '[AUTH] resolveAccount failed for',
        baUser.username,
        err,
      )

      return { user: null as AuthUser | null }
    }

    // Block inactive users even if they have a valid session.
    if (!account.isActive) {
      console.warn('[AUTH] user is inactive:', baUser.username)

      return { user: null as AuthUser | null }
    }

    // role and permissions come from user_accounts on every request, so
    // changes in User Management apply immediately (no stale session cache).
    const user: AuthUser = {
      userId: account.userId,
      username: baUser.username,
      role: account.role,
      permissions: account.permissions,
      office: account.office,
    }

    return {
      user,
      authenticatedSupabase,
    }
  })

// ── Account resolution ─────────────────────────────────────────────────────────

async function resolveAccount(username: string): Promise<{
  userId: number
  office: string | null
  role: string
  permissions: string[]
  isActive: boolean
}> {
  const { data, error } = await authenticatedSupabase
    .from('user_accounts')
    .select('user_id, office, role, permissions, is_active')
    .eq('username', username)
    .single()

  if (error || !data) {
    throw new AppError(
      'User account not found',
      'AUTHENTICATION_ERROR',
      401,
    )
  }

  return {
    userId: data.user_id as number,
    office: (data.office ?? null) as string | null,
    role: (data.role ?? 'staff') as string,
    permissions: Array.isArray(data.permissions) ? (data.permissions as string[]) : [],
    isActive: data.is_active !== false,
  }
}

// ── Guards ─────────────────────────────────────────────────────────────────────

export const requireAuth = () =>
  new Elysia({ name: `require-auth-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      if (!ctx.user) {
        ctx.set.status = 401

        throw new AppError(
          'Authentication required',
          'AUTHENTICATION_ERROR',
          401,
        )
      }
    })

export const requireAdmin = () =>
  new Elysia({ name: `require-admin-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      if (!ctx.user) {
        ctx.set.status = 401

        throw new AppError(
          'Authentication required',
          'AUTHENTICATION_ERROR',
          401,
        )
      }

      if (!isAdmin(ctx.user)) {
        ctx.set.status = 403

        throw new AppError(
          'Access denied. Admin role required.',
          'AUTHORIZATION_ERROR',
          403,
        )
      }
    })

export const requirePermission = (section: SectionKey) =>
  new Elysia({ name: `require-permission-${section}-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      if (!ctx.user) {
        ctx.set.status = 401

        throw new AppError(
          'Authentication required',
          'AUTHENTICATION_ERROR',
          401,
        )
      }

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

        throw new AppError(
          'Authentication required',
          'AUTHENTICATION_ERROR',
          401,
        )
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

        throw new AppError(
          'Authentication required',
          'AUTHENTICATION_ERROR',
          401,
        )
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

