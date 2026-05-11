//admin-spc-website-main\lib\auth.ts

import { jwtVerify } from 'jose'

export interface AuthUser {
  userId: number
  username: string
  role: string
  permissions: string[]
}

const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'super-secret-jwt-key')

export async function verifyToken(token?: string): Promise<AuthUser | null> {
  if (!token) return null

  try {
    const { payload } = await jwtVerify(token, secret)

    const user = payload as unknown as AuthUser

    if (!user.userId || !user.username || !user.role) {
      throw new Error('Invalid token payload')
    }

    // Ensure permissions is always an array
    if (!Array.isArray(user.permissions)) {
      user.permissions = []
    }

    return user
  } catch (err) {
    console.error('JWT verification failed', err)
    return null
  }
}