import { Elysia } from 'elysia'
import { jwt } from '@elysiajs/jwt'
import { bearer } from '@elysiajs/bearer'
import { authenticatedSupabase } from '@/backend/config/database'
//admin-spc-website-main\backend\middleware\auth.ts
export interface AuthUser {
  userId: number
  username: string
  role: 'admin' | 'publisher' | 'uploader'
}

export function assertUser(user: AuthUser | null | undefined): asserts user is AuthUser {
  if (!user) throw new Error('Unauthorized')
}

interface JwtPayload {
  userId: number
  username: string
  role: 'admin' | 'publisher' | 'uploader'
}

// Resolves user from token if present, but does NOT throw if missing.
// Use requireAuth() on protected routes to enforce authentication.
export const authMiddleware = new Elysia({ name: 'auth' })
  .use(
    jwt({
      name: 'jwt',
      secret: process.env.JWT_SECRET || 'super-secret-jwt-key'
    })
  )
  .use(bearer())
  .derive({ as: 'global' }, async ({ jwt, bearer, request }) => {
    let token = bearer

    if (!token) {
      const cookieHeader = request.headers.get('cookie')
      if (cookieHeader) {
        const tokenMatch = cookieHeader.match(/token=([^;]+)/)
        token = tokenMatch ? tokenMatch[1] : undefined
      }
    }

    if (!token) {
      return { user: null as AuthUser | null, token: null }
    }

    const payload = (await jwt.verify(token)) as JwtPayload | false

    if (!payload || !payload.userId || !payload.role) {
      return { user: null as AuthUser | null, token: null }
    }

    console.log('[AUTH] Verifying token...')
    return {
      user: payload as AuthUser,
      authenticatedSupabase,
      token
    }
  })

// Enforces that a valid user exists — use this on protected routes
export const requireAuth = () =>
  new Elysia({ name: 'require-auth' })
    .derive({ as: 'global' }, async (ctx) => {
      const { user, set } = ctx as { user?: AuthUser | null; set: { status: number } }
      if (!user) {
        console.log('[AUTH] No authorization token provided')
        set.status = 401
        throw new Error('No authorization token provided')
      }
      return { user }
    })

// Role-based access control
const requiredRole = (allowedRoles: AuthUser['role'][]) =>
  new Elysia({ name: `require-role-${allowedRoles.join('-')}` })
    .derive(async (ctx): Promise<{ user: AuthUser }> => {
      const { user, set } = ctx as { user?: AuthUser | null; set: { status: number } }

      if (!user) {
        set.status = 401
        throw new Error('No authorization token provided')
      }

      if (!allowedRoles.includes(user.role)) {
        set.status = 403
        throw new Error(
          `Access denied. Required roles: ${allowedRoles.join(', ')}`
        )
      }

      return { user }
    })

export const requireAdmin = () => requiredRole(['admin'])
export const requireAdminOrPublisher = () => requiredRole(['admin', 'publisher'])
export const requireAdminOrUploader = () => requiredRole(['admin', 'uploader'])
export const requireAnyRole = () => requiredRole(['admin', 'publisher', 'uploader'])