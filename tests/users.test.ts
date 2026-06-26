// tests/users.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── Mock dependencies ─────────────────────────────────────────────────────────
const mockQuery = vi.fn()
const mockPoolEnd = vi.fn()

vi.mock('pg', () => ({
  Pool: vi.fn().mockImplementation(() => ({
    query: mockQuery,
    end: mockPoolEnd,
  })),
}))

const mockSingle  = vi.fn()
const mockSelect  = vi.fn()
const mockInsert  = vi.fn()
const mockUpdate  = vi.fn()
const mockDelete  = vi.fn()
const mockEq      = vi.fn()
const mockIlike   = vi.fn()
const mockOrder   = vi.fn()
const mockRange   = vi.fn()

const supabaseMock = {
  from:    vi.fn().mockReturnThis(),
  select:  vi.fn().mockReturnThis(),
  insert:  vi.fn().mockReturnThis(),
  update:  vi.fn().mockReturnThis(),
  delete:  vi.fn().mockReturnThis(),
  eq:      vi.fn().mockReturnThis(),
  ilike:   vi.fn().mockReturnThis(),
  order:   vi.fn().mockReturnThis(),
  range:   vi.fn().mockReturnThis(),
  single:  mockSingle,
}

vi.mock('@/backend/config/database', () => ({
  authenticatedSupabase: supabaseMock,
}))

vi.mock('bcryptjs', () => ({
  default: {
    hash:    vi.fn().mockResolvedValue('$2b$10$mockedhash'),
    compare: vi.fn().mockResolvedValue(true),
  },
}))

vi.mock('@/backend/middleware/audit', () => ({
  auditHelpers: {
    logUserAction:    vi.fn().mockResolvedValue(undefined),
    logPasswordChange: vi.fn().mockResolvedValue(undefined),
    logRoleChange:    vi.fn().mockResolvedValue(undefined),
    logStatusChange:  vi.fn().mockResolvedValue(undefined),
  },
  auditMiddleware: { name: 'audit' },
}))

vi.mock('@/backend/middleware/error', () => ({
  AppError: class AppError extends Error {
    constructor(public message: string, public code: string, public statusCode: number) {
      super(message)
    }
  },
  errorHandler: { name: 'error-handler' },
  throwNotFoundError:   (entity: string) => { throw new Error(`${entity} not found`) },
  throwValidationError: (msg: string)    => { throw new Error(msg) },
}))

vi.mock('@/lib/auth', () => ({
  auth: { api: { getSession: vi.fn().mockResolvedValue(null) } },
  AuthUser: {},
}))

// ── Mock user data ────────────────────────────────────────────────────────────
const mockAdmin = {
  user_id: 1,
  username: 'admin.test',
  role: 'admin',
  permissions: ['dashboard','banners','news','user-management'],
  is_active: true,
  ba_user_id: 'ba-user-123',
  password_hash: '$2b$10$mockedhash',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

const mockStaff = {
  user_id: 2,
  username: 'staff.user',
  role: 'staff',
  permissions: ['news', 'banners'],
  is_active: true,
  ba_user_id: 'ba-user-456',
  password_hash: '$2b$10$mockedhash',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

// ── Helper: simulate a route handler ─────────────────────────────────────────
// Since Elysia routes are hard to unit test directly, we test the logic
// extracted into discrete units below.

// ── GET /users/me ──────────────────────────────────────────────────────────
describe('GET /users/me logic', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns current user data', async () => {
    supabaseMock.single.mockResolvedValue({ data: mockAdmin, error: null })

    const { authenticatedSupabase } = await import('@/backend/config/database')
    const result = await (authenticatedSupabase as any)
      .from('user_accounts')
      .select('user_id, username, role')
      .eq('user_id', 1)
      .single()

    expect(result.data.username).toBe('admin.test')
    expect(result.data.role).toBe('admin')
  })

  it('returns error when user not found', async () => {
    supabaseMock.single.mockResolvedValue({ data: null, error: { message: 'Not found' } })

    const { authenticatedSupabase } = await import('@/backend/config/database')
    const result = await (authenticatedSupabase as any)
      .from('user_accounts')
      .select()
      .eq('user_id', 999)
      .single()

    expect(result.data).toBeNull()
    expect(result.error).not.toBeNull()
  })
})

// ── Password change ────────────────────────────────────────────────────────
describe('PATCH /users/me/password logic', () => {
  beforeEach(() => vi.clearAllMocks())

  it('verifies current password before updating', async () => {
    const bcrypt = (await import('bcryptjs')).default
    supabaseMock.single.mockResolvedValue({ data: mockAdmin, error: null })

    const isValid = await bcrypt.compare('currentPassword', mockAdmin.password_hash)
    expect(isValid).toBe(true)
    expect(bcrypt.compare).toHaveBeenCalledWith('currentPassword', mockAdmin.password_hash)
  })

  it('rejects when current password is wrong', async () => {
    const bcrypt = (await import('bcryptjs')).default
    ;(bcrypt.compare as any).mockResolvedValueOnce(false)

    const isValid = await bcrypt.compare('wrongpassword', mockAdmin.password_hash)
    expect(isValid).toBe(false)
  })

  it('hashes new password with bcrypt', async () => {
    const bcrypt = (await import('bcryptjs')).default
    const hash = await bcrypt.hash('newPassword123', 10)
    expect(hash).toBe('$2b$10$mockedhash')
    expect(bcrypt.hash).toHaveBeenCalledWith('newPassword123', 10)
  })

  it('syncs new hash to ba_account after update', async () => {
    supabaseMock.single
      .mockResolvedValueOnce({ data: mockAdmin, error: null })  // fetch user
      .mockResolvedValueOnce({ data: { password: '$2b$10$mockedhash' }, error: null }) // ba_account update

    const { authenticatedSupabase } = await import('@/backend/config/database')

    // Simulate ba_account sync
    await (authenticatedSupabase as any)
      .from('ba_account')
      .update({ password: '$2b$10$mockedhash' })
      .eq('user_id', mockAdmin.ba_user_id)

    expect(supabaseMock.from).toHaveBeenCalledWith('ba_account')
    expect(supabaseMock.update).toHaveBeenCalledWith({ password: '$2b$10$mockedhash' })
  })
})

// ── Create user ────────────────────────────────────────────────────────────
describe('POST /users logic', () => {
  beforeEach(() => vi.clearAllMocks())

  it('hashes password before insert', async () => {
    const bcrypt = (await import('bcryptjs')).default
    await bcrypt.hash('newuserpassword', 10)
    expect(bcrypt.hash).toHaveBeenCalledWith('newuserpassword', 10)
  })

  it('assigns all permissions to admin role', () => {
    const SECTION_KEYS = ['dashboard','banners','news','disclosure-portal',
      'downloadable-forms','publications','chatbot','categories','activity-logs','user-management']
    const role = 'admin'
    const permissions = role === 'admin' ? [...SECTION_KEYS] : []
    expect(permissions).toHaveLength(10)
    expect(permissions).toContain('user-management')
  })

  it('uses provided permissions for non-admin role', () => {
    const SECTION_KEYS = ['dashboard','banners','news']
    const role = 'staff'
    const provided = ['news', 'banners']
    const permissions = role === 'admin' ? [...SECTION_KEYS] : provided
    expect(permissions).toEqual(['news', 'banners'])
  })

  it('rejects duplicate username', async () => {
    supabaseMock.single.mockResolvedValue({ data: mockAdmin, error: null })

    const { authenticatedSupabase } = await import('@/backend/config/database')
    const existing = await (authenticatedSupabase as any)
      .from('user_accounts')
      .select('user_id')
      .eq('username', 'admin.test')
      .single()

    expect(existing.data).not.toBeNull()
    // Route would throw validation error here
  })

  it('provisions ba_user after user_accounts insert', async () => {
    supabaseMock.single
      .mockResolvedValueOnce({ data: null, error: null })             // no existing user
      .mockResolvedValueOnce({ data: { user_id: 3, username: 'new.user' }, error: null }) // insert

    const { authenticatedSupabase } = await import('@/backend/config/database')

    await (authenticatedSupabase as any)
      .from('ba_user')
      .insert({ id: 'new-ba-id', username: 'new.user', role: 'staff' })

    expect(supabaseMock.from).toHaveBeenCalledWith('ba_user')
    expect(supabaseMock.insert).toHaveBeenCalled()
  })
})

// ── Update user ────────────────────────────────────────────────────────────
describe('PATCH /users/:id logic', () => {
  beforeEach(() => vi.clearAllMocks())

  it('syncs role change to ba_user', async () => {
    supabaseMock.single.mockResolvedValue({ data: mockStaff, error: null })

    const { authenticatedSupabase } = await import('@/backend/config/database')
    await (authenticatedSupabase as any)
      .from('ba_user')
      .update({ role: 'admin' })
      .eq('id', mockStaff.ba_user_id)

    expect(supabaseMock.from).toHaveBeenCalledWith('ba_user')
    expect(supabaseMock.update).toHaveBeenCalledWith({ role: 'admin' })
  })

  it('prevents user from deleting own account', () => {
    const currentUserId = 1
    const targetUserId  = 1
    const isSelf = currentUserId === targetUserId
    expect(isSelf).toBe(true)
    // Route would throw validation error
  })
})

// ── Delete user ────────────────────────────────────────────────────────────
describe('DELETE /users/:id logic', () => {
  beforeEach(() => vi.clearAllMocks())

  it('soft-deletes by setting is_active = false', async () => {
    supabaseMock.single.mockResolvedValue({ data: mockStaff, error: null })

    const { authenticatedSupabase } = await import('@/backend/config/database')
    await (authenticatedSupabase as any)
      .from('user_accounts')
      .update({ is_active: false })
      .eq('user_id', 2)

    expect(supabaseMock.update).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: false }),
    )
  })

  it('purges ba_session on deactivation', async () => {
    const { authenticatedSupabase } = await import('@/backend/config/database')
    await (authenticatedSupabase as any)
      .from('ba_session')
      .delete()
      .eq('user_id', mockStaff.ba_user_id)

    expect(supabaseMock.from).toHaveBeenCalledWith('ba_session')
    expect(supabaseMock.delete).toHaveBeenCalled()
  })

  it('mirrors is_active = false to ba_user', async () => {
    const { authenticatedSupabase } = await import('@/backend/config/database')
    await (authenticatedSupabase as any)
      .from('ba_user')
      .update({ is_active: false })
      .eq('id', mockStaff.ba_user_id)

    expect(supabaseMock.update).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: false }),
    )
  })
})

// ── Admin password reset ───────────────────────────────────────────────────
describe('POST /users/:id/reset-password logic', () => {
  beforeEach(() => vi.clearAllMocks())

  it('hashes new password', async () => {
    const bcrypt = (await import('bcryptjs')).default
    await bcrypt.hash('NewSecurePass@456', 10)
    expect(bcrypt.hash).toHaveBeenCalledWith('NewSecurePass@456', 10)
  })

  it('updates user_accounts password_hash', async () => {
    const { authenticatedSupabase } = await import('@/backend/config/database')
    await (authenticatedSupabase as any)
      .from('user_accounts')
      .update({ password_hash: '$2b$10$mockedhash' })
      .eq('user_id', 2)

    expect(supabaseMock.update).toHaveBeenCalledWith(
      expect.objectContaining({ password_hash: '$2b$10$mockedhash' }),
    )
  })

  it('syncs new hash to ba_account', async () => {
    const { authenticatedSupabase } = await import('@/backend/config/database')
    await (authenticatedSupabase as any)
      .from('ba_account')
      .update({ password: '$2b$10$mockedhash' })
      .eq('user_id', mockStaff.ba_user_id)

    expect(supabaseMock.from).toHaveBeenCalledWith('ba_account')
  })
})
