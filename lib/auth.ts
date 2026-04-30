//admin-spc-website-main\lib\auth.ts

import { jwtVerify } from 'jose'

export interface AuthUser {
  userId: number
  username: string
  role: 'admin' | 'publisher' | 'uploader'
}

const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'super-secret-jwt-key')

export async function verifyToken(token?: string): Promise<AuthUser | null> {
  if (!token) return null

  try {
    const { payload } = await jwtVerify(token, secret)

    // ✅ Safe explicit conversion
    const user = payload as unknown as AuthUser

    // (Optional) runtime validation
    if (!user.userId || !user.username || !user.role) {
      throw new Error('Invalid token payload')
    }

    return user
  } catch (err) {
    console.error('JWT verification failed', err)
    return null
  }
}
