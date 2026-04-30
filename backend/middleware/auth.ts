// backend/middleware/auth.ts
// Replaces Elysia's authMiddleware, requireAdmin, requireAdminOrPublisher.
// Uses the existing lib/auth.ts verifyToken (jose-based) — no Elysia dependency.

import { verifyToken, type AuthUser } from '@/lib/auth'
import { cookies }                    from 'next/headers'

// ─── errors ───────────────────────────────────────────────────────────────────

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}

export function throwAuthError(message = 'Authentication required'): never {
  throw new ApiError(401, 'UNAUTHORIZED', message)
}

export function throwForbiddenError(message = 'Insufficient permissions'): never {
  throw new ApiError(403, 'FORBIDDEN', message)
}

// ─── token extraction ─────────────────────────────────────────────────────────

/** Reads token from Authorization header first, falls back to httpOnly cookie. */
async function extractToken(request: Request): Promise<string | undefined> {
  const auth = request.headers.get('authorization')
  if (auth?.startsWith('Bearer ')) return auth.slice(7)

  const cookieStore = await cookies()
  return cookieStore.get('token')?.value
}

// ─── public helpers ───────────────────────────────────────────────────────────

/**
 * Resolve the authenticated user from the request.
 * Returns null if unauthenticated (use requireAuth if you want to throw instead).
 */
export async function getUser(request: Request): Promise<AuthUser | null> {
  const token = await extractToken(request)
  return verifyToken(token)
}

/** Like getUser but throws 401 if not authenticated. */
export async function requireAuth(request: Request): Promise<AuthUser> {
  const user = await getUser(request)
  if (!user) throwAuthError()
  return user!
}

/** Throws 403 if the authenticated user is not an admin. */
export async function requireAdmin(request: Request): Promise<AuthUser> {
  const user = await requireAuth(request)
  if (user.role !== 'admin') throwForbiddenError('Admin access required')
  return user
}

/** Throws 403 if the authenticated user is not an admin or publisher. */
export async function requireAdminOrPublisher(request: Request): Promise<AuthUser> {
  const user = await requireAuth(request)
  if (user.role !== 'admin' && user.role !== 'publisher') {
    throwForbiddenError('Admin or Publisher access required')
  }
  return user
}

/** Assertion helper — narrows null away (mirrors the old assertUser). */
export function assertUser(user: AuthUser | null): asserts user is AuthUser {
  if (!user) throwAuthError()
}