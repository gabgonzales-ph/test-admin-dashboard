import { SignJWT } from 'jose'
import type { AuthUser } from '@/lib/auth'

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET || 'super-secret-jwt-key'
)

export async function signToken(user: AuthUser): Promise<string> {
  return new SignJWT({
    userId: user.userId,
    username: user.username,
    role: user.role,
    permissions: user.permissions ?? [],
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(secret)
}