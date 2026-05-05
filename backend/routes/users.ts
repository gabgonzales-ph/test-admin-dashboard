// backend/routes/users.ts

import { Elysia, t } from 'elysia'

// authenticatedSupabase is the service-role client — the only one needed in backend routes.
// Do NOT import from @/lib/supabase/client here — that's the anon-key client and
// will silently fail under RLS for admin operations.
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
  AppError,                   // FIX #3 — needed so assertUser can throw a typed AppError
} from '@/backend/middleware/error'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'
import * as bcrypt from 'bcryptjs'

// FIX #2 — jwt is NOT registered here. It is already registered on the root
// Elysia app (elysia.ts) and inside authMiddleware. Registering it a third time
// on this sub-instance causes plugin-scope conflicts where jwt.verify() can
// silently return false, making every request appear unauthenticated.

export const userRoutes = new Elysia()
  .use(errorHandler)

  // ─── PUBLIC: Login ──────────────────────────────────────────────────────────
  // No auth middleware here — this is the endpoint that *issues* the token.
  .post(
    '/users/login',
    async ({ body, jwt, request }) => {
      try {
        console.log('[LOGIN] Starting login attempt for username:', body.username)

        // FIX #5 — removed manual LoginSchema.parse(body). Elysia's t.Object()
        // below already validates and types body. Double-parsing with Zod can
        // throw a ZodError that bypasses the AppError error handler → 500.
        const { username, password } = body
        console.log('[LOGIN] Schema validation passed')

        console.log('[LOGIN] Querying database for user...')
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
          console.log('[LOGIN] User not found or inactive')
          throwAuthenticationError('Invalid username or password')
        }

        console.log('[LOGIN] User found, verifying password...')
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

        console.log('[LOGIN] Password valid, updating last login...')
        await authenticatedSupabase
          .from('user_accounts')
          .update({ last_login: new Date().toISOString() })
          .eq('user_id', user!.user_id)

        console.log('[LOGIN] Generating JWT token...')
        const token = await jwt.sign({
          userId: user!.user_id,
          username: user!.username,
          role: user!.role || 'authenticated',
        })

        console.log('[LOGIN] Token generated successfully')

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
  // All routes below this line require a valid JWT (Bearer token or cookie).
  .use(authMiddleware)

  // ─── AUTHENTICATED: Logout ──────────────────────────────────────────────────
  .post('/users/logout', async ({ user }) => {
    // FIX #3 — assertUser now throws AppError('Unauthorized', 'AUTHENTICATION_ERROR', 401)
    // instead of a plain Error. The error handler correctly returns 401 instead of 500.
    assertUser(user)
    await auditHelpers.logLogout(user.userId)
    return successResponse(null, 'Logout successful')
  })

  // ─── AUTHENTICATED: Get current user ────────────────────────────────────────
  // Any authenticated user can fetch their own profile.
  // Defined BEFORE /users/:id — otherwise Elysia would match 'me' as an :id param,
  // parseInt('me') returns NaN, and Supabase returns no rows → 404.
  .get('/users/me', async ({ user }) => {
    assertUser(user)

    const { data, error } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id, username, role, is_active, last_login, created_at, updated_at')
      .eq('user_id', user.userId)
      .single()

    if (error || !data) throwNotFoundError('User')

    return successResponse(data)
  })

  // ─── AUTHENTICATED: Change own password ─────────────────────────────────────
  // Any authenticated user can change their own password.
  // Unlike the admin reset endpoint, this verifies the current password first —
  // the admin endpoint is a force-reset that skips this check intentionally.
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
  // FIX #1 — requireAdmin() now uses .derive({ as: 'global' }, ...) internally,
  // so the validated `user` context propagates into every route handler below.
  // Without as:'global', user was scoped locally and arrived as undefined → 500.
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
      .select('user_id, username, role, is_active, last_login, created_at, updated_at')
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
        .select('user_id, username, role, is_active, last_login, created_at, updated_at')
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
      // FIX #3 — throws AppError 401, not plain Error → correctly returns 401
      assertUser(user)

      // FIX #5 — removed CreateUserSchema.parse(body). Body is already fully
      // validated by Elysia's t.Object() below. A second Zod parse is redundant
      // and throws an unhandled ZodError on mismatch → 500.
      const { username, password, role } = body

      const { data: existingUsers } = await authenticatedSupabase
        .from('user_accounts')
        .select('user_id')
        .eq('username', username)

      if (existingUsers && existingUsers.length > 0) {
        throwValidationError('Username already exists')
      }

      const passwordHash = await bcrypt.hash(password, 10)

      const { data, error } = await authenticatedSupabase
        .from('user_accounts')
        .insert({
          username,
          password_hash: passwordHash,
          role,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select('user_id, username, role, is_active, created_at')
        .single()

      if (error || !data) throw new AppError('Failed to create user', 'INTERNAL_ERROR', 500)

      await auditHelpers.logUserAction(user.userId, 'CREATE', 'user_account', data.user_id, {
        created_by: user.userId,
        username,
        role,
      })

      return successResponse(data, 'User created successfully')
    },
    {
      body: t.Object({
        username: t.String({ minLength: 3, maxLength: 100 }),
        password: t.String({ minLength: 6 }),
        role: t.Union([
          t.Literal('admin'),
          t.Literal('publisher'),
          t.Literal('uploader'),
        ]),
      }),
    },
  )

  // ─── ADMIN: Update user ──────────────────────────────────────────────────────
  .patch(
    '/users/:id',
    async ({ params, body, user }) => {
      assertUser(user)
      const userId = parseInt(params.id)

      // FIX #5 — removed UpdateUserSchema.parse(body) for the same reason as above.
      const { username, role, is_active } = body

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
      if (role) updateData.role = role
      if (is_active !== undefined) updateData.is_active = is_active

      const { data, error } = await authenticatedSupabase
        .from('user_accounts')
        .update(updateData)
        .eq('user_id', userId)
        .select('user_id, username, role, is_active, updated_at')
        .single()

      if (error || !data) throw new AppError('Failed to update user', 'INTERNAL_ERROR', 500)

      if (role && role !== currentUser!.role) {
        await auditHelpers.logRoleChange(
          user.userId,
          userId,
          currentUser!.role,
          role,
        )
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
        changes: { username, role, is_active },
      })

      return successResponse(data, 'User updated successfully')
    },
    {
      params: t.Object({ id: t.String() }),
      body: t.Object({
        username: t.Optional(t.String({ minLength: 3, maxLength: 100 })),
        role: t.Optional(
          t.Union([
            t.Literal('admin'),
            t.Literal('publisher'),
            t.Literal('uploader'),
          ]),
        ),
        is_active: t.Optional(t.Boolean()),
      }),
    },
  )

  // ─── ADMIN: Delete (soft) user ───────────────────────────────────────────────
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

      // FIX #5 — body is fully validated by t.Object() below; removed manual
      // length check that was duplicating what Elysia already enforces.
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