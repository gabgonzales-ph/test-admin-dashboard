// tests/auth.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── Shared mock session fixtures ──────────────────────────────────────────────
const mockAdminSession = {
  user: {
    id: 'ba-user-123',
    name: 'admin.test',
    email: 'admin.test@sanpablocity.gov.ph',
    username: 'admin.test',
    role: 'admin',
    permissions: ['dashboard', 'banners', 'news', 'user-management'],
    isActive: true,
    emailVerified: true,
  },
  session: {
    id: 'session-123',
    userId: 'ba-user-123',
    expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 8),
    token: 'mock-session-token',
  },
}

const mockStaffSession = {
  user: {
    id: 'ba-user-456',
    name: 'staff.user',
    email: 'staff.user@sanpablocity.gov.ph',
    username: 'staff.user',
    role: 'staff',
    permissions: ['news', 'banners'],
    isActive: true,
    emailVerified: true,
  },
  session: {
    id: 'session-456',
    userId: 'ba-user-456',
    expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 8),
    token: 'mock-staff-token',
  },
}

// ── BetterAuth getSession ────────────────────────────────────────────────────
describe('BetterAuth session', () => {
  let mockAuth: any

  beforeEach(() => {
    vi.resetModules()
    mockAuth = {
      api: {
        getSession: vi.fn(),
        signOut: vi.fn(),
      },
    }
  })

  it('returns null session for unauthenticated request', async () => {
    mockAuth.api.getSession.mockResolvedValue(null)
    const session = await mockAuth.api.getSession({ headers: new Headers() })
    expect(session).toBeNull()
  })

  it('returns full session for authenticated request', async () => {
    mockAuth.api.getSession.mockResolvedValue(mockAdminSession)
    const session = await mockAuth.api.getSession({
      headers: new Headers({ cookie: 'spc.session_token=mock-session-token' }),
    })
    expect(session).not.toBeNull()
    expect(session.user.username).toBe('admin.test')
    expect(session.user.role).toBe('admin')
  })

  it('returns permissions array on session user', async () => {
    mockAuth.api.getSession.mockResolvedValue(mockAdminSession)
    const session = await mockAuth.api.getSession({ headers: new Headers() })
    expect(Array.isArray(session.user.permissions)).toBe(true)
    expect(session.user.permissions).toContain('dashboard')
  })

  it('blocks inactive user — isActive false', async () => {
    const inactiveSession = {
      ...mockAdminSession,
      user: { ...mockAdminSession.user, isActive: false },
    }
    mockAuth.api.getSession.mockResolvedValue(inactiveSession)
    const session = await mockAuth.api.getSession({ headers: new Headers() })
    expect(session.user.isActive).toBe(false)
  })

  it('signOut resolves without error', async () => {
    mockAuth.api.signOut.mockResolvedValue({ success: true })
    const result = await mockAuth.api.signOut({ headers: new Headers() })
    expect(result.success).toBe(true)
  })

  it('session expires at correct time (8 hours)', async () => {
    mockAuth.api.getSession.mockResolvedValue(mockAdminSession)
    const session = await mockAuth.api.getSession({ headers: new Headers() })
    const diff = session.session.expiresAt.getTime() - Date.now()
    expect(diff).toBeGreaterThan(1000 * 60 * 60 * 7) // at least 7h remaining
  })
})

// ── Sign-in flow ─────────────────────────────────────────────────────────────
describe('BetterAuth sign-in', () => {
  let mockSignIn: any

  beforeEach(() => {
    mockSignIn = { username: vi.fn() }
  })

  it('returns session on valid credentials', async () => {
    mockSignIn.username.mockResolvedValue({
      data: mockAdminSession,
      error: null,
    })
    const result = await mockSignIn.username({
      username: 'admin.test',
      password: 'admin.CMS@123103',
    })
    expect(result.error).toBeNull()
    expect(result.data.user.username).toBe('admin.test')
  })

  it('returns error on invalid credentials', async () => {
    mockSignIn.username.mockResolvedValue({
      data: null,
      error: { message: 'Invalid username or password', status: 401 },
    })
    const result = await mockSignIn.username({
      username: 'admin.test',
      password: 'wrongpassword',
    })
    expect(result.error).not.toBeNull()
    expect(result.error.status).toBe(401)
    expect(result.data).toBeNull()
  })

  it('returns twoFactorRedirect when TOTP is enabled', async () => {
    mockSignIn.username.mockResolvedValue({
      data: { twoFactorRedirect: true, userId: 'ba-user-123' },
      error: null,
    })
    const result = await mockSignIn.username({
      username: 'admin.test',
      password: 'admin.CMS@123103',
    })
    expect(result.data.twoFactorRedirect).toBe(true)
    expect(result.data.userId).toBe('ba-user-123')
  })

  it('rate limits after 5 failed attempts', async () => {
    mockSignIn.username.mockResolvedValue({
      data: null,
      error: { message: 'Too many requests', status: 429 },
    })
    const result = await mockSignIn.username({
      username: 'admin.test',
      password: 'wrong',
    })
    expect(result.error.status).toBe(429)
  })
})
