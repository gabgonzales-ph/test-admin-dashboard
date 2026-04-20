import { Elysia } from 'elysia'
import { jwt } from '@elysiajs/jwt'
import { bearer } from '@elysiajs/bearer'
import { authenticatedSupabase } from '@/backend/config/database'

export interface AuthUser {
  userId: number
  username: string
  role: 'admin' | 'publisher' | 'uploader'
}

interface JwtPayload {
  userId: number
  username: string
  role: 'admin' | 'publisher' | 'uploader'
}

export const authMiddleware = new Elysia({ name: 'auth' })
  .use(
    jwt({
      name: 'jwt',
      secret: process.env.JWT_SECRET || 'super-secret-jwt-key'
    })
  )
  .use(bearer())
  .derive({ as: 'global' }, async ({ jwt, bearer, request, set }) => {
    let token = bearer
    
    if (!token) {
      const cookieHeader = request.headers.get('cookie')
      if (cookieHeader) {
        const tokenMatch = cookieHeader.match(/token=([^;]+)/)
        token = tokenMatch ? tokenMatch[1] : undefined
      }
    }

    if (!token) {
      console.log('[AUTH] No authorization token provided')
      set.status = 401
      throw new Error('No authorization token provided')
    }

    console.log('[AUTH] Verifying token...')
    const payload = (await jwt.verify(token)) as JwtPayload | false

    if (!payload || !payload.userId || !payload.role) {
      console.log('[AUTH] Invalid or expired token')
      set.status = 401
      throw new Error('Invalid or expired token')
    }
    
    return { 
      user: payload as AuthUser,
      authenticatedSupabase,
      token 
    }
  })

// Role-based access control remains the same
const requiredRole = (allowedRoles: AuthUser['role'][]) =>
  new Elysia({ name: `require-role-${allowedRoles.join('-')}` })
    .derive(async (ctx): Promise<{ user: AuthUser }> => {
      const { user, set } = ctx as { user?: AuthUser; set: { status: number } }
      
      if (!user || !allowedRoles.includes(user.role)) {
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