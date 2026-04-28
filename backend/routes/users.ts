import { Elysia, t } from 'elysia'
import { supabase, authenticatedSupabase } from '@/backend/config/database'
import { authMiddleware, requireAdmin } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError, throwAuthenticationError } from '@/backend/middleware/error'
import { 
  CreateUserSchema, 
  UpdateUserSchema, 
  LoginSchema,
} from '@/backend/schemas/users'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'
import { jwt } from '@elysiajs/jwt'
import * as bcrypt from 'bcryptjs'

// Initialize Supabase client
export const userRoutes = new Elysia()
  .use(errorHandler)
  .use(jwt({
    name: 'jwt',
    secret: process.env.JWT_SECRET || 'super-secret-jwt-key'
  }))

  // Public route: Login
  .post('/users/login', async ({ body, jwt, request }) => {
    try {
      console.log('[LOGIN] Starting login attempt for username:', body.username)
      const validated = LoginSchema.parse(body)
      console.log('[LOGIN] Schema validation passed')

      // Get user from database
      console.log('[LOGIN] Querying database for user...')
      const { data: user, error } = await authenticatedSupabase
        .from('user_accounts')
        .select('*')
        .eq('username', validated.username)
        .eq('is_active', true)
        .single()

      if (error) {
        console.error('[LOGIN] Database error:', error)
        // No token available for failed login attempts before user is found
        throwAuthenticationError('Invalid username or password')
      }

      if (!user) {
        console.log('[LOGIN] User not found or inactive')
        throwAuthenticationError('Invalid username or password')
      }

      console.log('[LOGIN] User found, verifying password...')
      // Verify password
      const isValidPassword = await bcrypt.compare(validated.password, user.password_hash)

if (!isValidPassword) {
  try {
    await auditHelpers.logLogin(user.user_id, false, { username: validated.username }, {
      ip_address: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
      user_agent: request.headers.get('user-agent') ?? undefined,
    })
  } catch (auditErr) {
    console.error('[AUDIT] Failed to log failed login:', auditErr)
  }
  throwAuthenticationError('Invalid username or password')
}

      console.log('[LOGIN] Password valid, updating last login...')
      // Update last login
      await authenticatedSupabase
        .from('user_accounts')
        .update({ last_login: new Date().toISOString() })
        .eq('user_id', user.user_id)

      console.log('[LOGIN] Generating JWT token...')
      // 🔐 Generate JWT
      const token = await jwt.sign({
        userId: user.user_id,
        username: user.username,
        role: user.role || 'authenticated',
      })

      console.log('[LOGIN] Token generated successfully')

      // Log successful login with the generated token
       await auditHelpers.logLogin(user.user_id, true, { username: validated.username }, {
    ip_address: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
    user_agent: request.headers.get('user-agent') ?? undefined,
  })

      console.log('[LOGIN] Login successful for user:', user.username)
      return successResponse({
        token,
        user: {
          userId: user.user_id,
          username: user.username,
          role: user.role,
        }
      }, 'Login successful')
    } catch (error) {
      console.error('[LOGIN] Unexpected error during login:', error)
      throw error
    }
  }, {
    body: t.Object({
      username: t.String(),
      password: t.String()
    })
  })

  // Protected route: Logout
  .use(authMiddleware)
  .post('/users/logout', async ({ user  }) => {
    await auditHelpers.logLogout(user.userId)
    
    return successResponse(null, 'Logout successful')
  })

  // Admin only routes
  .use(requireAdmin())
  
  // Get all users with pagination and filters
  .get('/users', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 10
    const search = query.search as string
    const role = query.role as string
    const isActive = query.is_active as string

    // Build count query using authenticated client
    let countQuery = authenticatedSupabase
      .from('user_accounts')
      .select('*', { count: 'exact', head: true })

    if (search) {
      countQuery = countQuery.ilike('username', `%${search}%`)
    }
    if (role) {
      countQuery = countQuery.eq('role', role)
    }
    if (isActive !== undefined) {
      countQuery = countQuery.eq('is_active', isActive === 'true')
    }

    const { count, error: countError } = await countQuery

    if (countError) {
      throw new Error('Failed to fetch user count')
    }

    // Build data query using authenticated client
    const from = (page - 1) * limit
    const to = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('user_accounts')
      .select('user_id, username, role, is_active, last_login, created_at, updated_at')
      .order('created_at', { ascending: false })
      .range(from, to)

    if (search) {
      dataQuery = dataQuery.ilike('username', `%${search}%`)
    }
    if (role) {
      dataQuery = dataQuery.eq('role', role)
    }
    if (isActive !== undefined) {
      dataQuery = dataQuery.eq('is_active', isActive === 'true')
    }

    const { data, error } = await dataQuery

    if (error) {
      throw new Error('Failed to fetch users')
    }

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  })

  // Get user by ID
  .get('/users/:id', async ({ params}) => {
    const userId = parseInt(params.id)

    const { data, error } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id, username, role, is_active, last_login, created_at, updated_at')
      .eq('user_id', userId)
      .single()

    if (error || !data) {
      throwNotFoundError('User')
    }

    return successResponse(data)
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Create new user
  .post('/users', async ({ body, user }) => {
    const validated = CreateUserSchema.parse(body)

    // Check if username already exists
    const { data: existingUsers } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id')
      .eq('username', validated.username)

    if (existingUsers && existingUsers.length > 0) {
      throwValidationError('Username already exists')
    }

    // Hash password
    const passwordHash = await bcrypt.hash(validated.password, 10)

    // Create user
    const { data, error } = await authenticatedSupabase
      .from('user_accounts')
      .insert({
        username: validated.username,
        password_hash: passwordHash,
        role: validated.role,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select('user_id, username, role, is_active, created_at')
      .single()

    if (error || !data) {
      throw new Error('Failed to create user')
    }

    // Log audit action with token
    await auditHelpers.logUserAction(
      user.userId,
      'CREATE',
      'user_account',
      data.user_id,
      {
        created_by: user.userId,
        username: validated.username,
        role: validated.role
      }
    )

    return successResponse(data, 'User created successfully')
  }, {
    body: t.Object({
      username: t.String({ minLength: 3, maxLength: 100 }),
      password: t.String({ minLength: 6 }),
      role: t.Union([t.Literal('admin'), t.Literal('publisher'), t.Literal('uploader')])
    })
  })

  // Update user
  .patch('/users/:id', async ({ params, body, user }) => {
    const userId = parseInt(params.id)
    const validated = UpdateUserSchema.parse(body)

    // Get current user data
    const { data: currentUser, error: fetchError } = await authenticatedSupabase
      .from('user_accounts')
      .select('*')
      .eq('user_id', userId)
      .single()

    if (fetchError || !currentUser) {
      throwNotFoundError('User')
    }

    // Check if username is being changed and if it's already taken
    if (validated.username && validated.username !== currentUser.username) {
      const { data: existingUsers } = await authenticatedSupabase
        .from('user_accounts')
        .select('user_id')
        .eq('username', validated.username)

      if (existingUsers && existingUsers.length > 0) {
        throwValidationError('Username already exists')
      }
    }

    // Build update object
    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString()
    }
    if (validated.username) updateData.username = validated.username
    if (validated.role) updateData.role = validated.role
    if (validated.is_active !== undefined) updateData.is_active = validated.is_active

    // Update user
    const { data, error } = await authenticatedSupabase
      .from('user_accounts')
      .update(updateData)
      .eq('user_id', userId)
      .select('user_id, username, role, is_active, updated_at')
      .single()

    if (error || !data) {
      throw new Error('Failed to update user')
    }

    // Log role change if applicable
    if (validated.role && validated.role !== currentUser.role) {
      await auditHelpers.logRoleChange(user.userId, userId, currentUser.role, validated.role)
    }

    // Log status change if applicable
    if (validated.is_active !== undefined && validated.is_active !== currentUser.is_active) {
      await auditHelpers.logStatusChange(

        user.userId,
        'user_account',
        userId,
        currentUser.is_active ? 'active' : 'inactive',
        validated.is_active ? 'active' : 'inactive'
      )
    }

    // Log general update action
    await auditHelpers.logUserAction(
      user.userId,
      'UPDATE',
      'user_account',
      userId,
      {
        updated_by: user.userId,
        changes: validated
      }
    )

    return successResponse(data, 'User updated successfully')
  }, {
    params: t.Object({
      id: t.String()
    }),
    body: t.Object({
      username: t.Optional(t.String({ minLength: 3, maxLength: 100 })),
      role: t.Optional(t.Union([t.Literal('admin'), t.Literal('publisher'), t.Literal('uploader')])),
      is_active: t.Optional(t.Boolean())
    })
  })

  // Delete user (soft delete by setting is_active to false)
  .delete('/users/:id', async ({ params, user }) => {
    const userId = parseInt(params.id)

    // Prevent self-deletion
    if (userId === user.userId) {
      throwValidationError('Cannot delete your own account')
    }

    // Check if user exists
    const { data: existingUser, error: fetchError } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id, username')
      .eq('user_id', userId)
      .single()

    if (fetchError || !existingUser) {
      throwNotFoundError('User')
    }

    // Soft delete
    const { error } = await authenticatedSupabase
      .from('user_accounts')
      .update({ 
        is_active: false,
        updated_at: new Date().toISOString()
      })
      .eq('user_id', userId)

    if (error) {
      throw new Error('Failed to delete user')
    }

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'DELETE',
      'user_account',
      userId,
      {
        deleted_by: user.userId,
        username: existingUser!.username
      }
    )

    return successResponse(null, 'User deleted successfully')
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Reset user password (admin only)
  .post('/users/:id/reset-password', async ({ params, body, user }) => {
    const userId = parseInt(params.id)
    const { newPassword } = body as { newPassword: string }

    if (!newPassword || newPassword.length < 6) {
      throwValidationError('New password must be at least 6 characters long')
    }

    // Check if user exists
    const { data: existingUser, error: fetchError } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id, username')
      .eq('user_id', userId)
      .single()

    if (fetchError || !existingUser) {
      throwNotFoundError('User')
    }

    // Hash new password and update
    const passwordHash = await bcrypt.hash(newPassword, 10)

    const { error } = await authenticatedSupabase
      .from('user_accounts')
      .update({ 
        password_hash: passwordHash,
        updated_at: new Date().toISOString()
      })
      .eq('user_id', userId)

    if (error) {
      throw new Error('Failed to reset password')
    }

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'PASSWORD_RESET',
      'user_account',
      userId,
      {
        reset_by: user.userId,
        target_username: existingUser!.username
      }
    )

    

    return successResponse(null, 'Password reset successfully')
  }, {
    params: t.Object({
      id: t.String()
    }),
    body: t.Object({
      newPassword: t.String({ minLength: 6 })
    })
  })