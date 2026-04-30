// backend/routes/users.ts
// All Elysia types removed. Each export is a plain async function:
//   (request: Request, params: Record<string, string>) => Promise<Response>
// The router in backend/router.ts wires these to URL patterns.

import { authenticatedSupabase }                   from '@/backend/config/database'
import { requireAuth, requireAdmin, assertUser }   from '@/backend/middleware/auth'
import { auditHelpers }                            from '@/backend/middleware/audit'
import * as bcrypt                                 from 'bcryptjs'
import { SignJWT }                                 from 'jose'
import { successResponse }                         from '@/backend/utils/response'
import { formatPaginationResponse }                from '@/backend/utils/helpers'
import type { RouteHandler }                       from '@/backend/router'

// ─── helpers ──────────────────────────────────────────────────────────────────

const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'super-secret-jwt-key')

async function signToken(payload: Record<string, unknown>): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('7d')
    .sign(secret)
}

function badRequest(message: string): Response {
  return Response.json({ success: false, error: { code: 'VALIDATION_ERROR', message } }, { status: 400 })
}

function unauthorized(message = 'Invalid username or password'): Response {
  return Response.json({ success: false, error: { code: 'UNAUTHORIZED', message } }, { status: 401 })
}

function notFound(entity: string): Response {
  return Response.json({ success: false, error: { code: 'NOT_FOUND', message: `${entity} not found` } }, { status: 404 })
}

// ─── handlers ─────────────────────────────────────────────────────────────────

const login: RouteHandler = async (request) => {
  let body: { username?: string; password?: string }
  try { body = await request.json() } catch { return badRequest('Invalid JSON') }

  const { username, password } = body
  if (!username || !password) return badRequest('username and password are required')

  console.log('[LOGIN] Attempt for username:', username)

  const { data: user, error } = await authenticatedSupabase
    .from('user_accounts')
    .select('*')
    .eq('username', username)
    .eq('is_active', true)
    .single()

  if (error || !user) {
    console.log('[LOGIN] User not found or inactive')
    return unauthorized()
  }

  const isValidPassword = await bcrypt.compare(password, user.password_hash)

  if (!isValidPassword) {
    try {
      await auditHelpers.logLogin(user.user_id, false, { username }, {
        ip_address: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
        user_agent: request.headers.get('user-agent') ?? undefined,
      })
    } catch (auditErr) { console.error('[AUDIT] Failed to log failed login:', auditErr) }
    return unauthorized()
  }

  await authenticatedSupabase
    .from('user_accounts')
    .update({ last_login: new Date().toISOString() })
    .eq('user_id', user.user_id)

  const token = await signToken({ userId: user.user_id, username: user.username, role: user.role || 'authenticated' })

  await auditHelpers.logLogin(user.user_id, true, { username }, {
    ip_address: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
    user_agent: request.headers.get('user-agent') ?? undefined,
  })

  console.log('[LOGIN] Success for user:', user.username)
  return Response.json(successResponse({ token, user: { userId: user.user_id, username: user.username, role: user.role } }, 'Login successful'))
}

const logout: RouteHandler = async (request) => {
  const user = await requireAuth(request)
  assertUser(user)
  await auditHelpers.logLogout(user.userId)
  return Response.json(successResponse(null, 'Logout successful'))
}

const me: RouteHandler = async (request) => {
  const user = await requireAuth(request)
  const { data, error } = await authenticatedSupabase
    .from('user_accounts')
    .select('user_id, username, role, is_active, last_login, created_at, updated_at')
    .eq('user_id', user.userId)
    .single()
  if (error || !data) return notFound('User')
  return Response.json(successResponse(data))
}

const changePassword: RouteHandler = async (request) => {
  const user = await requireAuth(request)
  let body: { currentPassword?: string; newPassword?: string }
  try { body = await request.json() } catch { return badRequest('Invalid JSON') }

  const { currentPassword, newPassword } = body
  if (!currentPassword || !newPassword) return badRequest('currentPassword and newPassword are required')
  if (newPassword.length < 6) return badRequest('New password must be at least 6 characters')

  const { data: dbUser, error } = await authenticatedSupabase
    .from('user_accounts').select('password_hash').eq('user_id', user.userId).single()
  if (error || !dbUser) return notFound('User')

  const valid = await bcrypt.compare(currentPassword, dbUser.password_hash)
  if (!valid) return unauthorized('Current password is incorrect')

  const passwordHash = await bcrypt.hash(newPassword, 10)
  const { error: updateError } = await authenticatedSupabase
    .from('user_accounts').update({ password_hash: passwordHash, updated_at: new Date().toISOString() }).eq('user_id', user.userId)
  if (updateError) throw new Error('Failed to update password')

  return Response.json(successResponse(null, 'Password changed successfully'))
}

const list: RouteHandler = async (request) => {
  await requireAdmin(request)
  const url      = new URL(request.url)
  const page     = parseInt(url.searchParams.get('page')      || '1')
  const limit    = parseInt(url.searchParams.get('limit')     || '10')
  const search   = url.searchParams.get('search')   ?? undefined
  const role     = url.searchParams.get('role')     ?? undefined
  const isActive = url.searchParams.get('is_active') ?? undefined

  let countQ = authenticatedSupabase.from('user_accounts').select('*', { count: 'exact', head: true })
  if (search)   countQ = countQ.ilike('username', `%${search}%`)
  if (role)     countQ = countQ.eq('role', role)
  if (isActive !== undefined) countQ = countQ.eq('is_active', isActive === 'true')
  const { count, error: countErr } = await countQ
  if (countErr) throw new Error('Failed to fetch user count')

  const from = (page - 1) * limit
  const to   = page * limit - 1
  let dataQ = authenticatedSupabase
    .from('user_accounts')
    .select('user_id, username, role, is_active, last_login, created_at, updated_at')
    .order('created_at', { ascending: false })
    .range(from, to)
  if (search)   dataQ = dataQ.ilike('username', `%${search}%`)
  if (role)     dataQ = dataQ.eq('role', role)
  if (isActive !== undefined) dataQ = dataQ.eq('is_active', isActive === 'true')
  const { data, error } = await dataQ
  if (error) throw new Error('Failed to fetch users')

  return Response.json(formatPaginationResponse({ data: (data || []) as unknown[], page, limit, total: count || 0 }))
}

const getById: RouteHandler = async (request, params) => {
  await requireAdmin(request)
  const userId = parseInt(params.id)
  const { data, error } = await authenticatedSupabase
    .from('user_accounts')
    .select('user_id, username, role, is_active, last_login, created_at, updated_at')
    .eq('user_id', userId).single()
  if (error || !data) return notFound('User')
  return Response.json(successResponse(data))
}

const create: RouteHandler = async (request) => {
  const user = await requireAdmin(request)
  let body: { username?: string; password?: string; role?: string }
  try { body = await request.json() } catch { return badRequest('Invalid JSON') }

  const { username, password, role } = body
  if (!username || username.length < 3) return badRequest('username must be at least 3 characters')
  if (!password || password.length < 6) return badRequest('password must be at least 6 characters')
  if (!['admin', 'publisher', 'uploader'].includes(role || '')) return badRequest('role must be admin, publisher, or uploader')

  const { data: existing } = await authenticatedSupabase
    .from('user_accounts').select('user_id').eq('username', username)
  if (existing && existing.length > 0) return badRequest('Username already exists')

  const passwordHash = await bcrypt.hash(password!, 10)
  const { data, error } = await authenticatedSupabase
    .from('user_accounts')
    .insert({ username, password_hash: passwordHash, role, is_active: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .select('user_id, username, role, is_active, created_at').single()
  if (error || !data) throw new Error('Failed to create user')

  await auditHelpers.logUserAction(user.userId, 'CREATE', 'user_account', data.user_id, { created_by: user.userId, username, role })
  return Response.json(successResponse(data, 'User created successfully'), { status: 201 })
}

const update: RouteHandler = async (request, params) => {
  const user   = await requireAdmin(request)
  const userId = parseInt(params.id)
  let body: { username?: string; role?: string; is_active?: boolean }
  try { body = await request.json() } catch { return badRequest('Invalid JSON') }

  const { data: currentUser, error: fetchError } = await authenticatedSupabase
    .from('user_accounts').select('*').eq('user_id', userId).single()
  if (fetchError || !currentUser) return notFound('User')

  if (body.username && body.username !== currentUser.username) {
    const { data: existing } = await authenticatedSupabase
      .from('user_accounts').select('user_id').eq('username', body.username)
    if (existing && existing.length > 0) return badRequest('Username already exists')
  }

  const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (body.username)              updateData.username  = body.username
  if (body.role)                  updateData.role      = body.role
  if (body.is_active !== undefined) updateData.is_active = body.is_active

  const { data, error } = await authenticatedSupabase
    .from('user_accounts').update(updateData).eq('user_id', userId)
    .select('user_id, username, role, is_active, updated_at').single()
  if (error || !data) throw new Error('Failed to update user')

  if (body.role && body.role !== currentUser.role) {
    await auditHelpers.logRoleChange(user.userId, userId, currentUser.role, body.role)
  }
  if (body.is_active !== undefined && body.is_active !== currentUser.is_active) {
    await auditHelpers.logStatusChange(user.userId, 'user_account', userId,
      currentUser.is_active ? 'active' : 'inactive', body.is_active ? 'active' : 'inactive')
  }
  await auditHelpers.logUserAction(user.userId, 'UPDATE', 'user_account', userId, { updated_by: user.userId, changes: body })

  return Response.json(successResponse(data, 'User updated successfully'))
}

const remove: RouteHandler = async (request, params) => {
  const user   = await requireAdmin(request)
  const userId = parseInt(params.id)
  if (userId === user.userId) return badRequest('Cannot delete your own account')

  const { data: existingUser, error: fetchError } = await authenticatedSupabase
    .from('user_accounts').select('user_id, username').eq('user_id', userId).single()
  if (fetchError || !existingUser) return notFound('User')

  const { error } = await authenticatedSupabase
    .from('user_accounts').update({ is_active: false, updated_at: new Date().toISOString() }).eq('user_id', userId)
  if (error) throw new Error('Failed to delete user')

  await auditHelpers.logUserAction(user.userId, 'DELETE', 'user_account', userId, { deleted_by: user.userId, username: existingUser.username })
  return Response.json(successResponse(null, 'User deleted successfully'))
}

const resetPassword: RouteHandler = async (request, params) => {
  const user   = await requireAdmin(request)
  const userId = parseInt(params.id)
  let body: { newPassword?: string }
  try { body = await request.json() } catch { return badRequest('Invalid JSON') }

  if (!body.newPassword || body.newPassword.length < 6) {
    return badRequest('New password must be at least 6 characters long')
  }

  const { data: existingUser, error: fetchError } = await authenticatedSupabase
    .from('user_accounts').select('user_id, username').eq('user_id', userId).single()
  if (fetchError || !existingUser) return notFound('User')

  const passwordHash = await bcrypt.hash(body.newPassword, 10)
  const { error } = await authenticatedSupabase
    .from('user_accounts').update({ password_hash: passwordHash, updated_at: new Date().toISOString() }).eq('user_id', userId)
  if (error) throw new Error('Failed to reset password')

  await auditHelpers.logUserAction(user.userId, 'PASSWORD_RESET', 'user_account', userId, { reset_by: user.userId, target_username: existingUser.username })
  return Response.json(successResponse(null, 'Password reset successfully'))
}

export const userHandlers = { login, logout, me, changePassword, list, getById, create, update, remove, resetPassword }