// backend/routes/users.ts
// LOGIN and LOGOUT are removed — handled entirely by BetterAuth at /api/auth/*.
// Password changes sync the new hash to ba_account so BetterAuth can verify it.

import { Elysia, t } from 'elysia'
import { authenticatedSupabase } from '@/backend/config/database'
import {
  authMiddleware,
  requirePermission,
  assertUser,
} from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import {
  errorHandler,
  throwValidationError,
  throwNotFoundError,
  AppError,
} from '@/backend/middleware/error'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'
import { hashPassword, verifyPassword } from 'better-auth/crypto'
import { SECTION_KEYS } from '@/backend/schemas/users'

// Keeps only known section keys and removes duplicates.
const cleanPermissions = (p: string[] = []) =>
  [...new Set(p)].filter((k) => (SECTION_KEYS as readonly string[]).includes(k))

const SECTIONS_T = t.Array(t.String())
const ROLE_T = t.Union([t.Literal('admin'), t.Literal('staff')])
const OFFICE_T = t.String({ minLength: 1, maxLength: 200 })

// Columns returned for a user. `office` is the office slug.
const USER_COLUMNS =
  'user_id, username, role, office, permissions, is_active, last_login, created_at, updated_at'

async function assertOfficeExists(slug: string) {
  const { data } = await authenticatedSupabase
    .from('offices').select('slug').eq('slug', slug).maybeSingle()
  if (!data) throwValidationError('Selected office does not exist')
}

// Returns the BetterAuth user id for a user_accounts row. If the link
// (user_accounts.ba_user_id) is missing, it is recovered from ba_user by
// username and saved back, so password changes/resets never silently skip
// the ba_account update.
async function resolveBaUserId(
  userId: number,
  username: string,
  current: string | null | undefined,
): Promise<string> {
  if (current) return current

  const { data: baUser, error } = await authenticatedSupabase
    .from('ba_user')
    .select('id')
    .eq('username', username)
    .maybeSingle()

  if (error || !baUser) {
    console.error('[BA LINK] No ba_user found for', username, error)
    throw new AppError('Auth account not found for this user', 'INTERNAL_ERROR', 500)
  }

  const { error: linkError } = await authenticatedSupabase
    .from('user_accounts')
    .update({ ba_user_id: baUser.id })
    .eq('user_id', userId)

  if (linkError) {
    console.error('[BA LINK] Failed to save ba_user_id for', username, linkError)
    throw new AppError('Failed to link auth account', 'INTERNAL_ERROR', 500)
  }

  return baUser.id as string
}

// Writes a new password hash to the BetterAuth credential row.
// Throws if nothing was updated, so a reset can never "succeed" without
// actually changing the login password.
async function syncBaPassword(baUserId: string, newHash: string) {
  const { data, error } = await authenticatedSupabase
    .from('ba_account')
    .update({ password: newHash })
    .eq('userId', baUserId)
    .eq('providerId', 'credential')
    .select('id')

  if (error) {
    console.error('[PASSWORD] Failed to sync to ba_account:', error)
    throw new AppError('Failed to update login credentials', 'INTERNAL_ERROR', 500)
  }
  if (!data || data.length === 0) {
    console.error('[PASSWORD] No credential row in ba_account for', baUserId)
    throw new AppError('Login credentials not found for this user', 'INTERNAL_ERROR', 500)
  }
}

export const userRoutes = new Elysia()
  .use(errorHandler)
  .use(authMiddleware)

  // ─── Get current user ────────────────────────────────────────────────────────
  .get('/users/me', async ({ user }) => {
    assertUser(user)

    const { data, error } = await authenticatedSupabase
      .from('user_accounts')
      .select(USER_COLUMNS)
      .eq('user_id', user.userId)
      .single()

    if (error || !data) throwNotFoundError('User')

    return successResponse(data)
  })

  // ─── Logout audit log ────────────────────────────────────────────────────────
  // BetterAuth kills the session; this endpoint just records the audit event.
  .post(
    '/users/logout',
    async ({ body, user }) => {
      if (!user) return successResponse(null, 'Logged out')
      const reason = (body as { reason?: string })?.reason ?? 'manual'
      await auditHelpers.logUserAction(user.userId, 'LOGOUT', 'user_account', user.userId, { reason })
      return successResponse(null, 'Logout recorded')
    },
    {
      body: t.Optional(t.Object({ reason: t.Optional(t.String()) })),
    },
  )

  // ─── Change own password ─────────────────────────────────────────────────────
  // Updates password_hash in user_accounts AND the password in ba_account
  // so BetterAuth's credential verification stays in sync.
  .patch(
    '/users/me/password',
    async ({ body, user }) => {
      assertUser(user)

      const { currentPassword, newPassword } = body

      // 1. Verify current password against user_accounts
      const { data: currentUser, error: fetchError } = await authenticatedSupabase
        .from('user_accounts')
        .select('username, password_hash, ba_user_id')
        .eq('user_id', user.userId)
        .single()

      if (fetchError || !currentUser) throwNotFoundError('User')

      const isValid = await verifyPassword({ password: currentPassword, hash: currentUser!.password_hash })
      if (!isValid) throwValidationError('Current password is incorrect')

      const newHash = await hashPassword(newPassword)

      // 2. Make sure we know which ba_account row to update (recovers a missing link)
      const baUserId = await resolveBaUserId(
        user.userId,
        currentUser!.username,
        currentUser!.ba_user_id,
      )

      // 3. Update user_accounts
      const { error: updateError } = await authenticatedSupabase
        .from('user_accounts')
        .update({ password_hash: newHash, updated_at: new Date().toISOString() })
        .eq('user_id', user.userId)

      if (updateError) throw new AppError('Failed to update password', 'INTERNAL_ERROR', 500)

      // 4. Sync to ba_account so BetterAuth credential verification stays current
      await syncBaPassword(baUserId, newHash)

      await auditHelpers.logPasswordChange(user.userId)

      return successResponse(null, 'Password changed successfully')
    },
    {
      body: t.Object({
        currentPassword: t.String({ minLength: 1 }),
        newPassword: t.String({ minLength: 6 }),
      }),
    },
  )

  // ─── Super admin only (holds the user-management permission) ─────────────────
  .use(requirePermission('user-management'))

  // ─── Verify acting admin's password (action authorization) ──────────────────
  // Used to re-confirm identity before create/update/delete on user_accounts.
  // Does not mutate anything; just checks the password against the caller's own hash.
  .post(
    '/users/verify-password',
    async ({ body, user }) => {
      assertUser(user)

      const { data: currentUser, error: fetchError } = await authenticatedSupabase
        .from('user_accounts')
        .select('password_hash')
        .eq('user_id', user.userId)
        .single()

      if (fetchError || !currentUser) throwNotFoundError('User')

      const isValid = await verifyPassword({ password: body.password, hash: currentUser!.password_hash })
      if (!isValid) throwValidationError('Incorrect password')

      return successResponse(null, 'Password verified')
    },
    {
      body: t.Object({ password: t.String({ minLength: 1 }) }),
    },
  )

  // ─── List users ──────────────────────────────────────────────────────────────
  .get('/users', async ({ query }) => {
    const page  = parseInt(query.page  as string) || 1
    const limit = parseInt(query.limit as string) || 10
    const search   = query.search   as string | undefined
    const role     = query.role     as string | undefined
    const isActive = query.is_active as string | undefined

    let countQuery = authenticatedSupabase
      .from('user_accounts')
      .select('*', { count: 'exact', head: true })

    if (search)    countQuery = countQuery.ilike('username', `%${search}%`)
    if (role)      countQuery = countQuery.eq('role', role)
    if (isActive !== undefined) countQuery = countQuery.eq('is_active', isActive === 'true')

    const { count, error: countError } = await countQuery
    if (countError) throw new AppError('Failed to fetch user count', 'INTERNAL_ERROR', 500)

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('user_accounts')
      .select(USER_COLUMNS)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (search)    dataQuery = dataQuery.ilike('username', `%${search}%`)
    if (role)      dataQuery = dataQuery.eq('role', role)
    if (isActive !== undefined) dataQuery = dataQuery.eq('is_active', isActive === 'true')

    const { data, error } = await dataQuery
    if (error) throw new AppError('Failed to fetch users', 'INTERNAL_ERROR', 500)

    return formatPaginationResponse({ data: data ?? [], total: count ?? 0, page, limit })
  })

  // ─── Get user by ID ──────────────────────────────────────────────────────────
  .get(
    '/users/:id',
    async ({ params }) => {
      const userId = parseInt(params.id)
      const { data, error } = await authenticatedSupabase
        .from('user_accounts')
        .select(USER_COLUMNS)
        .eq('user_id', userId)
        .single()

      if (error || !data) throwNotFoundError('User')
      return successResponse(data)
    },
    { params: t.Object({ id: t.String() }) },
  )

  // ─── Create user ─────────────────────────────────────────────────────────────
  // Creates the row in user_accounts AND provisions a ba_user + ba_account
  // so the new user can log in via BetterAuth immediately.
  // All-or-nothing: if any step fails, the rows created so far are removed,
  // so a failed create never leaves a half-made account behind.
  .post(
    '/users',
    async ({ body, user }) => {
      assertUser(user)

      const { username, password, role, permissions, office } = body

      const { data: existing } = await authenticatedSupabase
        .from('user_accounts')
        .select('user_id')
        .eq('username', username)

      if (existing && existing.length > 0) throwValidationError('Username already exists')

      await assertOfficeExists(office)

      const passwordHash = await hashPassword(password)
      const finalPermissions = cleanPermissions(permissions)

      // 1. Insert into user_accounts
      const { data, error } = await authenticatedSupabase
        .from('user_accounts')
        .insert({
          username,
          password_hash: passwordHash,
          role,
          office,
          permissions: finalPermissions,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select('user_id, username, role, office, permissions, is_active, created_at')
        .single()

      if (error || !data) {
        console.error('[CREATE USER] Failed to insert user_accounts:', error)
        throw new AppError('Failed to create user', 'INTERNAL_ERROR', 500)
      }

      const baUserId = crypto.randomUUID()

      // Removes everything created so far (children first). Never throws.
      const rollback = async () => {
        try {
          await authenticatedSupabase.from('ba_account').delete().eq('userId', baUserId)
          await authenticatedSupabase.from('ba_user').delete().eq('id', baUserId)
          await authenticatedSupabase.from('user_accounts').delete().eq('user_id', data.user_id)
        } catch (rollbackErr) {
          console.error('[CREATE USER] Rollback failed:', rollbackErr)
        }
      }

      try {
        // 2. Provision ba_user
        // ba_user columns are camelCase: emailVerified, isActive, createdAt, updatedAt.
        // createdAt/updatedAt have DB defaults + an update trigger, so they're omitted here.
        const { error: baUserError } = await authenticatedSupabase
          .from('ba_user')
          .insert({
            id: baUserId,
            name: username,
            email: `${username}@sanpablocity.gov.ph`,
            emailVerified: true,
            username,
            role,
            office,
            permissions: finalPermissions,
            isActive: true,
          })

        if (baUserError) {
          console.error('[CREATE USER] Failed to create ba_user:', baUserError)
          throw new AppError('Failed to provision auth account', 'INTERNAL_ERROR', 500)
        }

        // 3. Provision ba_account (credential provider)
        // ba_account columns are camelCase: accountId, providerId, userId.
        // createdAt/updatedAt have DB defaults + an update trigger, so they're omitted here.
        const { error: baAccountError } = await authenticatedSupabase
          .from('ba_account')
          .insert({
            id: crypto.randomUUID(),
            accountId: baUserId,
            providerId: 'credential',
            userId: baUserId,
            password: passwordHash,
          })

        if (baAccountError) {
          console.error('[CREATE USER] Failed to create ba_account:', baAccountError)
          throw new AppError('Failed to provision credential', 'INTERNAL_ERROR', 500)
        }

        // 4. Link ba_user_id back to user_accounts (error is now checked)
        const { data: linked, error: linkError } = await authenticatedSupabase
          .from('user_accounts')
          .update({ ba_user_id: baUserId })
          .eq('user_id', data.user_id)
          .select('user_id')

        if (linkError || !linked || linked.length === 0) {
          console.error('[CREATE USER] Failed to link ba_user_id:', linkError)
          throw new AppError('Failed to link auth account', 'INTERNAL_ERROR', 500)
        }
      } catch (err) {
        await rollback()
        throw err
      }

      // The account is complete at this point. An audit-log failure must not
      // turn a successful create into a 500 (a retry would then say
      // "Username already exists").
      try {
        await auditHelpers.logUserAction(user.userId, 'CREATE', 'user_account', data.user_id, {
          created_by: user.userId,
          username,
          role,
          office,
          permissions: finalPermissions,
        })
      } catch (auditErr) {
        console.error('[CREATE USER] Audit log failed (user was created):', auditErr)
      }

      return successResponse(data, 'User created successfully')
    },
    {
      body: t.Object({
        username: t.String({ minLength: 3, maxLength: 100 }),
        password: t.String({ minLength: 6 }),
        role: ROLE_T,
        office: OFFICE_T,
        permissions: t.Optional(SECTIONS_T),
      }),
    },
  )

  // ─── Update user ─────────────────────────────────────────────────────────────
  // Syncs role/permissions/office/is_active changes to ba_user as well.
  .patch(
    '/users/:id',
    async ({ params, body, user }) => {
      assertUser(user)
      const userId = parseInt(params.id)

      const { username, role, permissions, office, is_active } = body

      const { data: currentUser, error: fetchError } = await authenticatedSupabase
        .from('user_accounts')
        .select('*')
        .eq('user_id', userId)
        .single()

      if (fetchError || !currentUser) throwNotFoundError('User')

      // Prevent locking yourself out (changing your own role, sections or status).
      if (
        userId === user.userId &&
        (role !== undefined || permissions !== undefined || is_active !== undefined)
      ) {
        throw new AppError(
          'You cannot change your own role, sections or status',
          'AUTHORIZATION_ERROR',
          403,
        )
      }

      if (username && username !== currentUser!.username) {
        const { data: existing } = await authenticatedSupabase
          .from('user_accounts')
          .select('user_id')
          .eq('username', username)

        if (existing && existing.length > 0) throwValidationError('Username already exists')
      }

      const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() }
      if (username !== undefined)     updateData.username    = username
      if (role !== undefined)         updateData.role        = role
      if (office !== undefined) {
        await assertOfficeExists(office)
        updateData.office = office
      }
      if (permissions !== undefined) updateData.permissions = cleanPermissions(permissions)
      if (is_active !== undefined)    updateData.is_active   = is_active

      const { data, error } = await authenticatedSupabase
        .from('user_accounts')
        .update(updateData)
        .eq('user_id', userId)
        .select('user_id, username, role, office, permissions, is_active, updated_at')
        .single()

      if (error || !data) throw new AppError('Failed to update user', 'INTERNAL_ERROR', 500)

      // Sync changes to ba_user so active sessions reflect updated role/permissions/office.
      // ba_user columns are camelCase; updatedAt is handled by a DB trigger.
      // If the link is missing, recover it from ba_user by username first.
      const baUserId = await resolveBaUserId(
        userId,
        currentUser!.username,
        currentUser!.ba_user_id,
      )

      const baUpdate: Record<string, unknown> = {}
      if (username !== undefined)     baUpdate.username    = username
      if (role !== undefined)         baUpdate.role        = role
      if (office !== undefined)       baUpdate.office      = office
      if (updateData.permissions)     baUpdate.permissions = updateData.permissions
      if (is_active !== undefined)    baUpdate.isActive    = is_active

      if (Object.keys(baUpdate).length > 0) {
        const { error: baUpdateError } = await authenticatedSupabase
          .from('ba_user')
          .update(baUpdate)
          .eq('id', baUserId)

        if (baUpdateError) {
          console.error('[UPDATE USER] Failed to sync ba_user:', baUpdateError)
          throw new AppError('User saved, but syncing the login account failed', 'INTERNAL_ERROR', 500)
        }
      }

      if (role && role !== currentUser!.role) {
        await auditHelpers.logRoleChange(user.userId, userId, currentUser!.role, role)
      }
      if (is_active !== undefined && is_active !== currentUser!.is_active) {
        await auditHelpers.logStatusChange(
          user.userId, 'user_account', userId,
          currentUser!.is_active ? 'active' : 'inactive',
          is_active ? 'active' : 'inactive',
        )
      }

      await auditHelpers.logUserAction(user.userId, 'UPDATE', 'user_account', userId, {
        updated_by: user.userId,
        changes: { username, role, office, permissions, is_active },
      })

      return successResponse(data, 'User updated successfully')
    },
    {
      params: t.Object({ id: t.String() }),
      body: t.Object({
        username:    t.Optional(t.String({ minLength: 3, maxLength: 100 })),
        role:        t.Optional(ROLE_T),
        office:      t.Optional(OFFICE_T),
        permissions: t.Optional(SECTIONS_T),
        is_active:   t.Optional(t.Boolean()),
      }),
    },
  )

  // ─── Delete user (hard) ──────────────────────────────────────────────────────
  // Permanently removes the user from user_accounts as well as their
  // BetterAuth session/credential/user rows.
  .delete(
    '/users/:id',
    async ({ params, user }) => {
      assertUser(user)
      const userId = parseInt(params.id)

      if (userId === user.userId) throwValidationError('Cannot delete your own account')

      const { data: existing, error: fetchError } = await authenticatedSupabase
        .from('user_accounts')
        .select('user_id, username, ba_user_id')
        .eq('user_id', userId)
        .single()

      if (fetchError || !existing) throwNotFoundError('User')

      // Log the deletion before the row disappears so the audit trail retains context.
      await auditHelpers.logUserAction(user.userId, 'DELETE', 'user_account', userId, {
        deleted_by: user.userId,
        username: existing!.username,
      })

      // Tear down BetterAuth rows first (sessions -> account -> user), then the
      // user_accounts row itself, so nothing is left dangling if a step fails.
      // Falls back to the ba_user row matching the username if the link is missing.
      let baUserId: string | null = existing!.ba_user_id ?? null
      if (!baUserId) {
        const { data: baUser } = await authenticatedSupabase
          .from('ba_user')
          .select('id')
          .eq('username', existing!.username)
          .maybeSingle()
        baUserId = baUser?.id ?? null
      }

      if (baUserId) {
        // BetterAuth's session table uses camelCase "userId" (same as ba_account).
        const { error: sessionError } = await authenticatedSupabase
          .from('ba_session')
          .delete()
          .eq('userId', baUserId)

        if (sessionError) {
          console.error('[DELETE USER] Failed to delete ba_session:', sessionError)
          throw new AppError('Failed to delete auth sessions', 'INTERNAL_ERROR', 500)
        }

        const { error: accountError } = await authenticatedSupabase
          .from('ba_account')
          .delete()
          .eq('userId', baUserId)

        if (accountError) {
          console.error('[DELETE USER] Failed to delete ba_account:', accountError)
          throw new AppError('Failed to delete auth credentials', 'INTERNAL_ERROR', 500)
        }

        const { error: baUserError } = await authenticatedSupabase
          .from('ba_user')
          .delete()
          .eq('id', baUserId)

        if (baUserError) {
          console.error('[DELETE USER] Failed to delete ba_user:', baUserError)
          throw new AppError('Failed to delete auth account', 'INTERNAL_ERROR', 500)
        }
      }

      const { error } = await authenticatedSupabase
        .from('user_accounts')
        .delete()
        .eq('user_id', userId)

      if (error) throw new AppError('Failed to delete user', 'INTERNAL_ERROR', 500)

      return successResponse(null, 'User deleted successfully')
    },
    { params: t.Object({ id: t.String() }) },
  )

  // ─── Admin: Reset password ───────────────────────────────────────────────────
  .post(
    '/users/:id/reset-password',
    async ({ params, body, user }) => {
      assertUser(user)
      const userId = parseInt(params.id)

      const { data: existing, error: fetchError } = await authenticatedSupabase
        .from('user_accounts')
        .select('user_id, username, ba_user_id')
        .eq('user_id', userId)
        .single()

      if (fetchError || !existing) throwNotFoundError('User')

      const newHash = await hashPassword(body.newPassword)

      // Find (and, if missing, repair) the link to the BetterAuth user BEFORE
      // changing anything, so a reset can't half-apply.
      const baUserId = await resolveBaUserId(
        userId,
        existing!.username,
        existing!.ba_user_id,
      )

      // Update user_accounts
      const { error } = await authenticatedSupabase
        .from('user_accounts')
        .update({ password_hash: newHash, updated_at: new Date().toISOString() })
        .eq('user_id', userId)

      if (error) throw new AppError('Failed to reset password', 'INTERNAL_ERROR', 500)

      // Sync to ba_account (throws if no credential row was updated)
      await syncBaPassword(baUserId, newHash)

      await auditHelpers.logUserAction(user.userId, 'PASSWORD_RESET', 'user_account', userId, {
        reset_by: user.userId,
        target_username: existing!.username,
      })

      return successResponse(null, 'Password reset successfully')
    },
    {
      params: t.Object({ id: t.String() }),
      body: t.Object({ newPassword: t.String({ minLength: 6 }) }),
    },
  )