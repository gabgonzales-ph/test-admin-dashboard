// backend/middleware/auth.ts

import { Elysia } from 'elysia'
import { jwt } from '@elysiajs/jwt'
import { bearer } from '@elysiajs/bearer'
import { verifyToken, type AuthUser } from '@/lib/auth'
import { authenticatedSupabase } from '@/backend/config/database'
import { AppError } from '@/backend/middleware/error'
import { cookies } from 'next/headers'

export type { AuthUser }

// ─── Assertion helper ─────────────────────────────────────────────────────────

export function assertUser(user: AuthUser | null | undefined): asserts user is AuthUser {
  if (!user) throw new AppError('Unauthorized', 'AUTHENTICATION_ERROR', 401)
}

// ─── Function-based helpers (original API — for direct handler use) ───────────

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
// authMiddleware resolves the user from Bearer token or cookie and injects
// it into ctx. Does NOT throw if unauthenticated — use role guards for that.

export const authMiddleware = new Elysia({ name: 'auth' })
  .use(jwt({
    name: 'jwt',
    secret: process.env.JWT_SECRET || 'super-secret-jwt-key',
  }))
  .use(bearer())
  .derive({ as: 'global' }, async ({ bearer, request }) => {
    let token: string | undefined = bearer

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

// ─── Role guards ──────────────────────────────────────────────────────────────
// Math.random() in the name prevents Elysia's plugin registry from
// deduplicating guards that have different allowedRoles but identical
// structure. Without it, all guards collapse to the first one registered.

const makeRoleGuard = (allowedRoles: AuthUser['role'][]) => {
  const roles = [...allowedRoles]
  return new Elysia({ name: `role-guard-${roles.join('-')}-${Math.random()}` })
    .onBeforeHandle({ as: 'global' }, (ctx: any) => {
      const user: AuthUser | null = ctx.user
      if (!user) {
        ctx.set.status = 401
        throw new AppError('No authorization token provided', 'AUTHENTICATION_ERROR', 401)
      }
      if (!roles.includes(user.role)) {
        ctx.set.status = 403
        throw new AppError(
          `Access denied. Required roles: ${roles.join(', ')}`,
          'AUTHORIZATION_ERROR',
          403,
        )
      }
    })
}

export const requireAuth             = () => makeRoleGuard(['admin', 'publisher', 'uploader'])
export const requireAdmin            = () => makeRoleGuard(['admin'])
export const requireAdminOrPublisher = () => makeRoleGuard(['admin', 'publisher'])
export const requireAdminOrUploader  = () => makeRoleGuard(['admin', 'publisher', 'uploader'])
export const requireAnyRole          = () => makeRoleGuard(['admin', 'publisher', 'uploader'])