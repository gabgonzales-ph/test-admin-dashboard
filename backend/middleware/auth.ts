// backend/middleware/auth.ts

import { Elysia } from 'elysia'
import { verifyToken, type AuthUser } from '@/lib/auth'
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

export const authMiddleware = new Elysia({ name: 'auth' })
  .derive({ as: 'global' }, async ({ request }) => {
    let token: string | undefined

    const auth = request.headers.get('authorization')
    if (auth?.startsWith('Bearer ')) token = auth.slice(7)

    if (!token) {
      const cookieHeader = request.headers.get('cookie')
      if (cookieHeader) {
        const match = cookieHeader.match(/(?:^|;\s*)token=([^;]+)/)
        token = match ? match[1] : undefined
      }
    }

    if (!token) return { user: null as AuthUser | null, token: null }

    const user = await verifyToken(token)
    if (!user) return { user: null as AuthUser | null, token: null }

    return { user, authenticatedSupabase, token }
  })

export const requireAuth = () =>
  new Elysia({ name: `require-auth-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      if (!ctx.user) {
        ctx.set.status = 401
        throw new AppError('No authorization token provided', 'AUTHENTICATION_ERROR', 401)
      }
    })

export const requireAdmin = () =>
  new Elysia({ name: `require-admin-${Math.random()}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx: any) => {
      if (!ctx.user) {
        ctx.set.status = 401
        throw new AppError('No authorization token provided', 'AUTHENTICATION_ERROR', 401)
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
        throw new AppError('No authorization token provided', 'AUTHENTICATION_ERROR', 401)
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

export const requireAdminOrPublisher = requireAuth
export const requireAdminOrUploader  = requireAuth
export const requireAnyRole          = requireAuth