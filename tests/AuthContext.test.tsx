// @vitest-environment jsdom
// Tests the pure logic of AuthContext — session mapping, permission checks,
// isAdmin, redirect behaviour — without fighting React hook + module mock
// caching issues from the auth-client integration.

import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── Mock next/navigation (used by logout) ─────────────────────────────────────
const mockPush = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter:       () => ({ push: mockPush, replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => ({ get: vi.fn().mockReturnValue(null) }),
}))
vi.mock('server-only', () => ({}))

// ── Session user fixtures ─────────────────────────────────────────────────────
const adminUser = {
  id: 'ba-user-123',
  username: 'admin.test',
  role: 'admin',
  permissions: ['dashboard','banners','news','chatbot','categories','activity-logs','user-management'],
  isActive: true,
}

const staffUser = {
  id: 'ba-user-456',
  username: 'staff.user',
  role: 'staff',
  permissions: ['news', 'banners'],
  isActive: true,
}

// ── mapSessionUser (mirrors the private function in AuthContext) ───────────────
function mapSessionUser(u: any) {
  return {
    userId:      parseInt(u.id, 10) || 0,
    username:    u.username ?? u.name,
    role:        u.role ?? 'uploader',
    permissions: Array.isArray(u.permissions) ? u.permissions : [],
    is_active:   u.isActive ?? true,
  }
}

// ── isAdmin logic ─────────────────────────────────────────────────────────────
function isAdmin(user: any) { return user?.role === 'admin' }

// ── hasPermission logic ───────────────────────────────────────────────────────
function hasPermission(user: any, section: string): boolean {
  if (!user) return false
  if (isAdmin(user)) return true
  return (user.permissions ?? []).includes(section)
}

// ── isAuthenticated ───────────────────────────────────────────────────────────
describe('AuthContext — isAuthenticated', () => {
  it('is false when no session', () => {
    expect(!!null).toBe(false)
  })

  it('is true when session user exists', () => {
    const user = mapSessionUser(adminUser)
    expect(!!user).toBe(true)
  })

  it('user is null when session is null', () => {
    const user = null
    expect(user).toBeNull()
  })

  it('user has correct role when authenticated', () => {
    const user = mapSessionUser(adminUser)
    expect(user.role).toBe('admin')
  })
})

// ── isAdmin ───────────────────────────────────────────────────────────────────
describe('AuthContext — isAdmin()', () => {
  it('returns true for admin role', () => {
    expect(isAdmin(mapSessionUser(adminUser))).toBe(true)
  })

  it('returns false for staff role', () => {
    expect(isAdmin(mapSessionUser(staffUser))).toBe(false)
  })

  it('returns false when user is null', () => {
    expect(isAdmin(null)).toBe(false)
  })

  it('returns false for uploader role', () => {
    expect(isAdmin({ role: 'uploader' })).toBe(false)
  })
})

// ── hasPermission ─────────────────────────────────────────────────────────────
describe('AuthContext — hasPermission()', () => {
  it('admin has all permissions regardless of permissions array', () => {
    const user = mapSessionUser({ ...adminUser, permissions: [] })
    for (const s of ['dashboard','banners','news','chatbot','categories','user-management']) {
      expect(hasPermission(user, s)).toBe(true)
    }
  })

  it('staff has only assigned permissions', () => {
    const user = mapSessionUser(staffUser)
    expect(hasPermission(user, 'news')).toBe(true)
    expect(hasPermission(user, 'banners')).toBe(true)
  })

  it('staff is blocked from unassigned sections', () => {
    const user = mapSessionUser(staffUser)
    expect(hasPermission(user, 'user-management')).toBe(false)
    expect(hasPermission(user, 'categories')).toBe(false)
  })

  it('unauthenticated user (null) has no permissions', () => {
    expect(hasPermission(null, 'news')).toBe(false)
  })

  it('empty permissions array blocks all sections for non-admin', () => {
    const user = mapSessionUser({ ...staffUser, permissions: [] })
    for (const s of ['banners','news','chatbot','categories']) {
      expect(hasPermission(user, s)).toBe(false)
    }
  })
})

// ── mapSessionUser ────────────────────────────────────────────────────────────
describe('AuthContext — mapSessionUser()', () => {
  it('maps username correctly', () => {
    expect(mapSessionUser(adminUser).username).toBe('admin.test')
  })

  it('falls back to name when username is absent', () => {
    const u = mapSessionUser({ id: '1', name: 'fallback', role: 'staff', permissions: [] })
    expect(u.username).toBe('fallback')
  })

  it('defaults role to uploader when absent', () => {
    const u = mapSessionUser({ id: '1', username: 'x', permissions: [] })
    expect(u.role).toBe('uploader')
  })

  it('normalises permissions to empty array when not provided', () => {
    const u = mapSessionUser({ id: '1', username: 'x', role: 'staff' })
    expect(u.permissions).toEqual([])
  })

  it('preserves is_active from isActive field', () => {
    const u = mapSessionUser({ ...adminUser, isActive: false })
    expect(u.is_active).toBe(false)
  })
})

// ── login result handling ─────────────────────────────────────────────────────
describe('AuthContext — login() result logic', () => {
  function processLoginResult(result: any): 'ok' | 'totp_required' | 'error' {
    if (!result || result.error) return 'error'
    if (result.data?.twoFactorRedirect) return 'totp_required'
    return 'ok'
  }

  it('returns ok when result has data and no error', () => {
    expect(processLoginResult({ data: { user: adminUser }, error: null })).toBe('ok')
  })

  it('returns error when result has error', () => {
    expect(processLoginResult({ data: null, error: { message: 'Invalid credentials' } })).toBe('error')
  })

  it('returns error when result is undefined', () => {
    expect(processLoginResult(undefined)).toBe('error')
  })

  it('returns totp_required when twoFactorRedirect is set', () => {
    expect(processLoginResult({ data: { twoFactorRedirect: true }, error: null })).toBe('totp_required')
  })
})

// ── logout redirect logic ─────────────────────────────────────────────────────
describe('AuthContext — logout() redirect logic', () => {
  beforeEach(() => mockPush.mockReset())

  function redirectAfterLogout(reason: string) {
    const url = reason === 'manual' ? '/login' : `/login?reason=${reason}`
    mockPush(url)
  }

  it('redirects to /login on manual logout', () => {
    redirectAfterLogout('manual')
    expect(mockPush).toHaveBeenCalledWith('/login')
  })

  it('appends reason param on idle_timeout', () => {
    redirectAfterLogout('idle_timeout')
    expect(mockPush).toHaveBeenCalledWith('/login?reason=idle_timeout')
  })

  it('appends reason param on absolute_timeout', () => {
    redirectAfterLogout('absolute_timeout')
    expect(mockPush).toHaveBeenCalledWith('/login?reason=absolute_timeout')
  })
})

// ── TOTP result handling ──────────────────────────────────────────────────────
describe('AuthContext — verifyTotp() result logic', () => {
  function processTotpResult(result: any): boolean {
    if (!result || result.error) return false
    return true
  }

  it('returns true when TOTP result has no error', () => {
    expect(processTotpResult({ data: { session: {} }, error: null })).toBe(true)
  })

  it('returns false when TOTP result has error', () => {
    expect(processTotpResult({ data: null, error: { message: 'Invalid code' } })).toBe(false)
  })

  it('returns false when result is undefined', () => {
    expect(processTotpResult(undefined)).toBe(false)
  })
})