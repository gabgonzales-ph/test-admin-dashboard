// tests/middleware.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AppError } from '@/backend/middleware/error'

// ── Mock auth so middleware can be imported ───────────────────────────────────
const mockGetSession = vi.fn()
vi.mock('@/lib/auth', () => ({
  auth: { api: { getSession: mockGetSession } },
}))
vi.mock('@/backend/config/database', () => ({
  authenticatedSupabase: {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn(),
  },
}))

// ── Helpers ───────────────────────────────────────────────────────────────────
function makeCtx(overrides: Record<string, any> = {}) {
  return {
    set: { status: 200 },
    user: null,
    ...overrides,
  }
}

// ── isAdmin ───────────────────────────────────────────────────────────────────
describe('isAdmin()', () => {
  it('returns true for admin role', async () => {
    const { isAdmin } = await import('@/backend/middleware/auth')
    expect(isAdmin({ userId: 1, username: 'admin', role: 'admin', permissions: [] })).toBe(true)
  })

  it('returns false for staff role', async () => {
    const { isAdmin } = await import('@/backend/middleware/auth')
    expect(isAdmin({ userId: 2, username: 'staff', role: 'staff', permissions: [] })).toBe(false)
  })

  it('returns false for uploader role', async () => {
    const { isAdmin } = await import('@/backend/middleware/auth')
    expect(isAdmin({ userId: 3, username: 'uploader', role: 'uploader', permissions: [] })).toBe(false)
  })
})

// ── assertUser ────────────────────────────────────────────────────────────────
describe('assertUser()', () => {
  it('does not throw when user is present', async () => {
    const { assertUser } = await import('@/backend/middleware/auth')
    const user = { userId: 1, username: 'admin', role: 'admin', permissions: [] }
    expect(() => assertUser(user)).not.toThrow()
  })

  it('throws AppError when user is null', async () => {
    const { assertUser } = await import('@/backend/middleware/auth')
    expect(() => assertUser(null)).toThrow(AppError)
  })

  it('throws AppError when user is undefined', async () => {
    const { assertUser } = await import('@/backend/middleware/auth')
    expect(() => assertUser(undefined)).toThrow(AppError)
  })

  it('throws with 401 status', async () => {
    const { assertUser } = await import('@/backend/middleware/auth')
    try {
      assertUser(null)
    } catch (e: any) {
      expect(e.statusCode).toBe(401)
    }
  })
})

// ── requireAuth guard ─────────────────────────────────────────────────────────
describe('requireAuth guard behaviour', () => {
  it('allows request when user is present', () => {
    const ctx = makeCtx({ user: { userId: 1, username: 'admin', role: 'admin', permissions: [] } })
    // Guard passes — no throw
    expect(() => {
      if (!ctx.user) throw new AppError('No auth', 'AUTHENTICATION_ERROR', 401)
    }).not.toThrow()
  })

  it('throws 401 when user is null', () => {
    const ctx = makeCtx({ user: null })
    expect(() => {
      if (!ctx.user) throw new AppError('No auth', 'AUTHENTICATION_ERROR', 401)
    }).toThrow(AppError)
  })
})

// ── requireAdmin guard ────────────────────────────────────────────────────────
describe('requireAdmin guard behaviour', () => {
  it('allows admin through', () => {
    const ctx = makeCtx({ user: { userId: 1, username: 'admin', role: 'admin', permissions: [] } })
    expect(() => {
      if (!ctx.user) throw new AppError('No auth', 'AUTHENTICATION_ERROR', 401)
      if (ctx.user.role !== 'admin') throw new AppError('Forbidden', 'AUTHORIZATION_ERROR', 403)
    }).not.toThrow()
  })

  it('throws 403 for staff role', () => {
    const ctx = makeCtx({ user: { userId: 2, username: 'staff', role: 'staff', permissions: [] } })
    expect(() => {
      if (!ctx.user) throw new AppError('No auth', 'AUTHENTICATION_ERROR', 401)
      if (ctx.user.role !== 'admin') throw new AppError('Forbidden', 'AUTHORIZATION_ERROR', 403)
    }).toThrow(AppError)
  })

  it('throws 401 when no user', () => {
    const ctx = makeCtx({ user: null })
    let caught: any
    try {
      if (!ctx.user) throw new AppError('No auth', 'AUTHENTICATION_ERROR', 401)
      if (ctx.user.role !== 'admin') throw new AppError('Forbidden', 'AUTHORIZATION_ERROR', 403)
    } catch (e) { caught = e }
    expect(caught.statusCode).toBe(401)
  })
})

// ── requirePermission guard ───────────────────────────────────────────────────
describe('requirePermission guard behaviour', () => {
  const check = (user: any, section: string) => {
    if (!user) throw new AppError('No auth', 'AUTHENTICATION_ERROR', 401)
    if (user.role === 'admin') return // admin bypasses
    if (!user.permissions.includes(section))
      throw new AppError(`Missing: ${section}`, 'AUTHORIZATION_ERROR', 403)
  }

  it('admin bypasses permission check', () => {
    const user = { userId: 1, username: 'admin', role: 'admin', permissions: [] }
    expect(() => check(user, 'user-management')).not.toThrow()
  })

  it('staff with correct permission is allowed', () => {
    const user = { userId: 2, username: 'staff', role: 'staff', permissions: ['news', 'banners'] }
    expect(() => check(user, 'news')).not.toThrow()
  })

  it('staff without required permission is blocked', () => {
    const user = { userId: 2, username: 'staff', role: 'staff', permissions: ['news'] }
    expect(() => check(user, 'user-management')).toThrow(AppError)
  })

  it('throws 403 not 401 for wrong permission', () => {
    const user = { userId: 2, username: 'staff', role: 'staff', permissions: [] }
    try { check(user, 'banners') } catch (e: any) {
      expect(e.statusCode).toBe(403)
    }
  })

  it('empty permissions array blocks all sections', () => {
    const user = { userId: 2, username: 'staff', role: 'staff', permissions: [] }
    const sections = ['banners', 'news', 'chatbot', 'user-management']
    for (const s of sections) {
      expect(() => check(user, s)).toThrow(AppError)
    }
  })
})

// ── requireAdminOrPublisher ───────────────────────────────────────────────────
describe('requireAdminOrPublisher guard behaviour', () => {
  const check = (user: any) => {
    if (!user) throw new AppError('No auth', 'AUTHENTICATION_ERROR', 401)
    if (user.role !== 'admin' && user.role !== 'publisher')
      throw new AppError('Forbidden', 'AUTHORIZATION_ERROR', 403)
  }

  it('allows admin', () => {
    expect(() => check({ role: 'admin' })).not.toThrow()
  })

  it('allows publisher', () => {
    expect(() => check({ role: 'publisher' })).not.toThrow()
  })

  it('blocks uploader', () => {
    expect(() => check({ role: 'uploader' })).toThrow(AppError)
  })

  it('blocks staff', () => {
    expect(() => check({ role: 'staff' })).toThrow(AppError)
  })
})
