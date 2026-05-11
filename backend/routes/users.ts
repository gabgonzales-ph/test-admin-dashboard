// backend/routes/users.ts

import { Elysia, t } from 'elysia'
import { authenticatedSupabase } from '@/backend/config/database'
import {
  authMiddleware,
  requireAdmin,
  assertUser,
} from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import {
  errorHandler,
  throwValidationError,
  throwNotFoundError,
  throwAuthenticationError,
  AppError,
} from '@/backend/middleware/error'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'
import * as bcrypt from 'bcryptjs'
import { jwtPlugin } from '@/backend/config/jwt'
import { SECTION_KEYS } from '@/backend/schemas/users'

const literals = SECTION_KEYS.map((k) => t.Literal(k)) as [
  ReturnType<typeof t.Literal>,
  ReturnType<typeof t.Literal>,
  ...ReturnType<typeof t.Literal>[]
]
const SECTIONS_T = t.Array(t.String())
console.log('[SCHEMA] SECTIONS_T:', JSON.stringify(SECTIONS_T, null, 2))

export const userRoutes = new Elysia()
  .use(errorHandler)
  .use(jwtPlugin)

  // ─── PUBLIC: Login ──────────────────────────────────────────────────────────
  .post(
    
    '/users/login',
    
    async ({ body, jwt, request }) => {


      try {
        console.log('[LOGIN] Starting login attempt for username:', body.username)
        const { username, password } = body

        const { data: user, error } = await authenticatedSupabase
          .from('user_accounts')
          .select('*')
          .eq('username', username)
          .eq('is_active', true)
          .single()

        if (error) {
          console.error('[LOGIN] Database error:', error)
          throwAuthenticationError('Invalid username or password')
        }

        if (!user) {
          throwAuthenticationError('Invalid username or password')
        }

        const isValidPassword = await bcrypt.compare(password, user!.password_hash)

        if (!isValidPassword) {
          try {
            await auditHelpers.logLogin(
              user!.user_id,
              false,
              { username },
              {
                ip_address:
                  request.headers.get('x-forwarded-for') ??
                  request.headers.get('x-real-ip') ??
                  undefined,
                user_agent: request.headers.get('user-agent') ?? undefined,
              },
            )
          } catch (auditErr) {
            console.error('[AUDIT] Failed to log failed login:', auditErr)
          }
          throwAuthenticationError('Invalid username or password')
        }

        await authenticatedSupabase
          .from('user_accounts')
          .update({ last_login: new Date().toISOString() })
          .eq('user_id', user!.user_id)

        // Include permissions in JWT payload
        const token = await jwt.sign({
          userId: user!.user_id,
          username: user!.username,
          role: user!.role || 'authenticated',
          permissions: user!.permissions ?? [],
        })

        await auditHelpers.logLogin(
          user!.user_id,
          true,
          { username },
          {
            ip_address:
              request.headers.get('x-forwarded-for') ??
              request.headers.get('x-real-ip') ??
              undefined,
            user_agent: request.headers.get('user-agent') ?? undefined,
          },
        )

        console.log('[LOGIN] Login successful for user:', user!.username)
        return successResponse(
          {
            token,
            user: {
              userId: user!.user_id,
              username: user!.username,
              role: user!.role,
              permissions: user!.permissions ?? [],
            },
          },
          'Login successful',
        )
      } catch (error) {
        console.error('[LOGIN] Unexpected error during login:', error)
        throw error
      }
    },
    {
      body: t.Object({
        username: t.String(),
        password: t.String(),
      }),
    },
  )

  // ─── AUTH MIDDLEWARE ─────────────────────────────────────────────────────────
  .use(authMiddleware)

  // ─── AUTHENTICATED: Logout ───────────────────────────────────────────────────
  .post(
    '/users/logout',
    async ({ body, user }) => {
      assertUser(user)
      const reason = (body as { reason?: string })?.reason ?? 'manual'
      await auditHelpers.logUserAction(user.userId, 'LOGOUT', 'user_account', user.userId, { reason })
      return successResponse(null, 'Logout successful')
    },
    {
      body: t.Optional(t.Object({ reason: t.Optional(t.String()) })),
    },
  )

  // ─── AUTHENTICATED: Get current user ────────────────────────────────────────
  .get('/users/me', async ({ user }) => {
    assertUser(user)

    const { data, error } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id, username, role, permissions, is_active, last_login, created_at, updated_at')
      .eq('user_id', user.userId)
      .single()

    if (error || !data) throwNotFoundError('User')

    return successResponse(data)
  })

  // ─── AUTHENTICATED: Change own password ─────────────────────────────────────
  .patch(
    '/users/me/password',
    async ({ body, user }) => {
      assertUser(user)

      const { currentPassword, newPassword } = body

      const { data: currentUser, error: fetchError } = await authenticatedSupabase
        .from('user_accounts')
        .select('password_hash')
        .eq('user_id', user.userId)
        .single()

      if (fetchError || !currentUser) throwNotFoundError('User')

      const isValid = await bcrypt.compare(currentPassword, currentUser!.password_hash)
      if (!isValid) throwValidationError('Current password is incorrect')

      const passwordHash = await bcrypt.hash(newPassword, 10)

      const { error } = await authenticatedSupabase
        .from('user_accounts')
        .update({
          password_hash: passwordHash,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.userId)

      if (error) throw new AppError('Failed to update password', 'INTERNAL_ERROR', 500)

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

  // ─── ADMIN MIDDLEWARE ────────────────────────────────────────────────────────
  .use(requireAdmin())

  // ─── ADMIN: List users ───────────────────────────────────────────────────────
  .get('/users', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 10
    const search = query.search as string | undefined
    const role = query.role as string | undefined
    const isActive = query.is_active as string | undefined

    let countQuery = authenticatedSupabase
      .from('user_accounts')
      .select('*', { count: 'exact', head: true })

    if (search) countQuery = countQuery.ilike('username', `%${search}%`)
    if (role) countQuery = countQuery.eq('role', role)
    if (isActive !== undefined)
      countQuery = countQuery.eq('is_active', isActive === 'true')

    const { count, error: countError } = await countQuery
    if (countError) throw new AppError('Failed to fetch user count', 'INTERNAL_ERROR', 500)

    const from = (page - 1) * limit
    const to = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('user_accounts')
      .select('user_id, username, role, permissions, is_active, last_login, created_at, updated_at')
      .order('created_at', { ascending: false })
      .range(from, to)

    if (search) dataQuery = dataQuery.ilike('username', `%${search}%`)
    if (role) dataQuery = dataQuery.eq('role', role)
    if (isActive !== undefined)
      dataQuery = dataQuery.eq('is_active', isActive === 'true')

    const { data, error } = await dataQuery
    if (error) throw new AppError('Failed to fetch users', 'INTERNAL_ERROR', 500)

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0,
    })
  })

  // ─── ADMIN: Get single user ──────────────────────────────────────────────────
  .get(
    '/users/:id',
    async ({ params }) => {
      const userId = parseInt(params.id)

      const { data, error } = await authenticatedSupabase
        .from('user_accounts')
        .select('user_id, username, role, permissions, is_active, last_login, created_at, updated_at')
        .eq('user_id', userId)
        .single()

      if (error || !data) throwNotFoundError('User')

      return successResponse(data)
    },
    {
      params: t.Object({ id: t.String() }),
    },
  )

  // ─── ADMIN: Create user ──────────────────────────────────────────────────────
  .post(
    '/users',
    async ({ body, user }) => {
          console.log('[CREATE USER] body received:', body)  // ← move here

      assertUser(user)

      const { username, password, role, permissions } = body

      const { data: existingUsers } = await authenticatedSupabase
        .from('user_accounts')
        .select('user_id')
        .eq('username', username)

      if (existingUsers && existingUsers.length > 0) {
        throwValidationError('Username already exists')
      }

      const passwordHash = await bcrypt.hash(password, 10)

      // Admin role always gets all permissions regardless of what was passed
const finalPermissions = role === 'admin' ? [...SECTION_KEYS] : [...(permissions ?? [])]

      const { data, error } = await authenticatedSupabase
        .from('user_accounts')
        .insert({
          username,
          password_hash: passwordHash,
          role,
          permissions: finalPermissions,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select('user_id, username, role, permissions, is_active, created_at')
        .single()

            console.log('[CREATE USER] supabase error:', error)  // ← add this
    console.log('[CREATE USER] supabase data:', data)    // ← add this

      if (error || !data) throw new AppError('Failed to create user', 'INTERNAL_ERROR', 500)

      await auditHelpers.logUserAction(user.userId, 'CREATE', 'user_account', data.user_id, {
        created_by: user.userId,
        username,
        role,
        permissions: finalPermissions,
      })

      return successResponse(data, 'User created successfully')
    },
    {
      body: t.Object({
        username: t.String({ minLength: 3, maxLength: 100 }),
        password: t.String({ minLength: 6 }),
        role: t.String({ minLength: 1, maxLength: 50 }),
        permissions: t.Optional(SECTIONS_T),
      }),
    },
  )

  // ─── ADMIN: Update user ──────────────────────────────────────────────────────
  .patch(
    '/users/:id',
    async ({ params, body, user }) => {
      assertUser(user)
      const userId = parseInt(params.id)

      const { username, role, permissions, is_active } = body

      const { data: currentUser, error: fetchError } = await authenticatedSupabase
        .from('user_accounts')
        .select('*')
        .eq('user_id', userId)
        .single()

      if (fetchError || !currentUser) throwNotFoundError('User')

      if (username && username !== currentUser!.username) {
        const { data: existingUsers } = await authenticatedSupabase
          .from('user_accounts')
          .select('user_id')
          .eq('username', username)

        if (existingUsers && existingUsers.length > 0) {
          throwValidationError('Username already exists')
        }
      }

      const updateData: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      }
      if (username) updateData.username = username
      if (role !== undefined) updateData.role = role
      if (permissions !== undefined) {
        // If being updated to admin role, always assign all permissions
        const effectiveRole = role ?? currentUser!.role
        updateData.permissions = effectiveRole === 'admin' ? SECTION_KEYS : permissions
      }
      if (is_active !== undefined) updateData.is_active = is_active

      const { data, error } = await authenticatedSupabase
        .from('user_accounts')
        .update(updateData)
        .eq('user_id', userId)
        .select('user_id, username, role, permissions, is_active, updated_at')
        .single()

      if (error || !data) throw new AppError('Failed to update user', 'INTERNAL_ERROR', 500)

      if (role && role !== currentUser!.role) {
        await auditHelpers.logRoleChange(user.userId, userId, currentUser!.role, role)
      }

      if (is_active !== undefined && is_active !== currentUser!.is_active) {
        await auditHelpers.logStatusChange(
          user.userId,
          'user_account',
          userId,
          currentUser!.is_active ? 'active' : 'inactive',
          is_active ? 'active' : 'inactive',
        )
      }

      await auditHelpers.logUserAction(user.userId, 'UPDATE', 'user_account', userId, {
        updated_by: user.userId,
        changes: { username, role, permissions, is_active },
      })

      return successResponse(data, 'User updated successfully')
    },
    {
      params: t.Object({ id: t.String() }),
      body: t.Object({
        username: t.Optional(t.String({ minLength: 3, maxLength: 100 })),
        role: t.Optional(t.String({ minLength: 1, maxLength: 50 })),
        permissions: t.Optional(SECTIONS_T),
        is_active: t.Optional(t.Boolean()),
      }),
    },
  )

  // ─── ADMIN: Delete user ──────────────────────────────────────────────────────
  .delete(
    '/users/:id',
    async ({ params, user }) => {
      assertUser(user)
      const userId = parseInt(params.id)

      if (userId === user.userId) {
        throwValidationError('Cannot delete your own account')
      }

      const { data: existingUser, error: fetchError } = await authenticatedSupabase
        .from('user_accounts')
        .select('user_id, username')
        .eq('user_id', userId)
        .single()

      if (fetchError || !existingUser) throwNotFoundError('User')

      const { error } = await authenticatedSupabase
        .from('user_accounts')
        .update({
          is_active: false,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)

      if (error) throw new AppError('Failed to delete user', 'INTERNAL_ERROR', 500)

      await auditHelpers.logUserAction(user.userId, 'DELETE', 'user_account', userId, {
        deleted_by: user.userId,
        username: existingUser!.username,
      })

      return successResponse(null, 'User deleted successfully')
    },
    {
      params: t.Object({ id: t.String() }),
    },
  )

  // ─── ADMIN: Reset password ───────────────────────────────────────────────────
  .post(
    '/users/:id/reset-password',
    async ({ params, body, user }) => {
      assertUser(user)
      const userId = parseInt(params.id)

      const { newPassword } = body

      const { data: existingUser, error: fetchError } = await authenticatedSupabase
        .from('user_accounts')
        .select('user_id, username')
        .eq('user_id', userId)
        .single()

      if (fetchError || !existingUser) throwNotFoundError('User')

      const passwordHash = await bcrypt.hash(newPassword, 10)

      const { error } = await authenticatedSupabase
        .from('user_accounts')
        .update({
          password_hash: passwordHash,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)

      if (error) throw new AppError('Failed to reset password', 'INTERNAL_ERROR', 500)

      await auditHelpers.logUserAction(
        user.userId,
        'PASSWORD_RESET',
        'user_account',
        userId,
        {
          reset_by: user.userId,
          target_username: existingUser!.username,
        },
      )

      return successResponse(null, 'Password reset successfully')
    },
    {
      params: t.Object({ id: t.String() }),
      body: t.Object({
        newPassword: t.String({ minLength: 6 }),
      }),
    },
  )