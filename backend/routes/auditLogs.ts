import { Elysia, t } from 'elysia'
import { authenticatedSupabase } from '@/backend/config/database'
import { authMiddleware, requireAdmin } from '@/backend/middleware/auth'
import { errorHandler, throwNotFoundError } from '@/backend/middleware/error'
import { type AuditLog } from '@/backend/schemas/auditLogs'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

// Helper types for partial selects
type AuditLogEntityOnly = Pick<AuditLog, 'entity'>
type AuditLogActionTypeOnly = Pick<AuditLog, 'action_type'>
type AuditLogUserOnly = Pick<AuditLog, 'user_id'>

export const auditLogRoutes = new Elysia({ prefix: '/audit-logs' })
  .use(errorHandler)
  .use(authMiddleware)

  // Get audit logs with role-based filtering
  .get('/', async ({ query, user }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 50
    const userId = query.user_id ? parseInt(query.user_id as string) : undefined
    const actionType = query.action_type as string | undefined
    const entity = query.entity as string | undefined
    const entityId = query.entity_id ? parseInt(query.entity_id as string) : undefined
    const fromDate = query.from_date as string | undefined
    const toDate = query.to_date as string | undefined

    // Fetch user accounts to determine roles for filtering
    const { data: userAccounts, error: userError } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id, role')

    if (userError) throw new Error('Failed to fetch user accounts')

    // Determine which user IDs can be viewed based on role
    let allowedUserIds: number[] = []

    if (user.role === 'admin') {
      // Admin can view all activities
      allowedUserIds = userAccounts.map(u => u.user_id)
    } else if (user.role === 'publisher') {
      // Publisher can view their own + other publishers' activities
      allowedUserIds = userAccounts
        .filter(u => u.role === 'publisher')
        .map(u => u.user_id)
    } else if (user.role === 'uploader') {
      // Uploader can view their own + other uploaders' activities
      allowedUserIds = userAccounts
        .filter(u => u.role === 'uploader')
        .map(u => u.user_id)
    } else {
      // Default: only own activities
      allowedUserIds = [user.userId]
    }

    // Build count query
    let countQuery = authenticatedSupabase
      .from('audit_log')
      .select('*', { count: 'exact', head: true })
      .in('user_id', allowedUserIds)

    if (userId) countQuery = countQuery.eq('user_id', userId)
    if (actionType) countQuery = countQuery.eq('action_type', actionType)
    if (entity) countQuery = countQuery.eq('entity', entity)
    if (entityId) countQuery = countQuery.eq('entity_id', entityId)
    if (fromDate) countQuery = countQuery.gte('timestamp', fromDate)
    if (toDate) countQuery = countQuery.lte('timestamp', toDate)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch audit log count')

    // Build data query
    const from = (page - 1) * limit
    const to = from + limit - 1

    let dataQuery = authenticatedSupabase.from('audit_log').select(`
      log_id,
      user_id,
      action_type,
      entity,
      entity_id,
      details,
      timestamp,
      user:user_id (
        user_id,
        username,
        role
      )
    `).in('user_id', allowedUserIds)

    if (userId) dataQuery = dataQuery.eq('user_id', userId)
    if (actionType) dataQuery = dataQuery.eq('action_type', actionType)
    if (entity) dataQuery = dataQuery.eq('entity', entity)
    if (entityId) dataQuery = dataQuery.eq('entity_id', entityId)
    if (fromDate) dataQuery = dataQuery.gte('timestamp', fromDate)
    if (toDate) dataQuery = dataQuery.lte('timestamp', toDate)

    const { data, error } = await dataQuery
      .order('timestamp', { ascending: false })
      .range(from, to)

    if (error) throw new Error('Failed to fetch audit logs')

    return formatPaginationResponse({
      data: (data ?? []) as AuditLog[],
      page,
      limit,
      total: count || 0
    })
  })

  // Get audit logs by user (with role-based access control)
  .get('/user/:userId', async ({ params, query, user }) => {
    const targetUserId = parseInt(params.userId)
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 50
    const actionType = query.action_type as string | undefined
    const entity = query.entity as string | undefined
    const fromDate = query.from_date as string | undefined
    const toDate = query.to_date as string | undefined

    // Fetch target user's role
    const { data: targetUser, error: targetUserError } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id, role')
      .eq('user_id', targetUserId)
      .single()

    if (targetUserError || !targetUser) {
      throwNotFoundError('User')
    }

    // Check if current user has permission to view target user's logs
    const canView =
      user.role === 'admin' || // Admin can view all
      user.userId === targetUserId || // Can view own logs
      (user.role === 'publisher' && targetUser!.role === 'publisher') || // Publishers can view other publishers
      (user.role === 'uploader' && targetUser!.role === 'uploader') // Uploaders can view other uploaders

    if (!canView) {
      throw new Error('Access denied: You do not have permission to view these audit logs')
    }

    let countQuery = authenticatedSupabase
      .from('audit_log')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', targetUserId)

    if (actionType) countQuery = countQuery.eq('action_type', actionType)
    if (entity) countQuery = countQuery.eq('entity', entity)
    if (fromDate) countQuery = countQuery.gte('timestamp', fromDate)
    if (toDate) countQuery = countQuery.lte('timestamp', toDate)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch audit log count')

    const from = (page - 1) * limit
    const to = from + limit - 1

    let dataQuery = authenticatedSupabase.from('audit_log').select(`
      log_id,
      user_id,
      action_type,
      entity,
      entity_id,
      details,
      timestamp,
      user:user_id (
        user_id,
        username,
        role
      )
    `).eq('user_id', targetUserId)

    if (actionType) dataQuery = dataQuery.eq('action_type', actionType)
    if (entity) dataQuery = dataQuery.eq('entity', entity)
    if (fromDate) dataQuery = dataQuery.gte('timestamp', fromDate)
    if (toDate) dataQuery = dataQuery.lte('timestamp', toDate)

    const { data, error } = await dataQuery
      .order('timestamp', { ascending: false })
      .range(from, to)

    if (error) throw new Error('Failed to fetch audit logs')

    return formatPaginationResponse({
      data: (data ?? []) as AuditLog[],
      page,
      limit,
      total: count || 0
    })
  }, {
    params: t.Object({
      userId: t.String()
    })
  })

  // Get audit logs by entity
  .get('/entity/:entity/:entityId', async ({ params, query }) => {
    const { entity, entityId } = params
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 50
    const actionType = query.action_type as string | undefined
    const fromDate = query.from_date as string | undefined
    const toDate = query.to_date as string | undefined

    let countQuery = authenticatedSupabase
      .from('audit_log')
      .select('*', { count: 'exact', head: true })
      .eq('entity', entity)
      .eq('entity_id', parseInt(entityId))

    if (actionType) countQuery = countQuery.eq('action_type', actionType)
    if (fromDate) countQuery = countQuery.gte('timestamp', fromDate)
    if (toDate) countQuery = countQuery.lte('timestamp', toDate)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch audit log count')

    const from = (page - 1) * limit
    const to = from + limit - 1

    let dataQuery = authenticatedSupabase.from('audit_log')
      .select('*')
      .eq('entity', entity)
      .eq('entity_id', parseInt(entityId))

    if (actionType) dataQuery = dataQuery.eq('action_type', actionType)
    if (fromDate) dataQuery = dataQuery.gte('timestamp', fromDate)
    if (toDate) dataQuery = dataQuery.lte('timestamp', toDate)

    const { data, error } = await dataQuery
      .order('timestamp', { ascending: false })
      .range(from, to)

    if (error) throw new Error('Failed to fetch audit logs')

    return formatPaginationResponse({
      data: (data ?? []) as AuditLog[],
      page,
      limit,
      total: count || 0
    })
  }, {
    params: t.Object({
      entity: t.String(),
      entityId: t.String()
    })
  })

  // Get single audit log by ID (with role-based access control)
  .get('/:id', async ({ params, user }) => {
    const logId = parseInt(params.id)

    const { data, error } = await authenticatedSupabase
      .from('audit_log')
      .select(`
        log_id,
        user_id,
        action_type,
        entity,
        entity_id,
        details,
        timestamp,
        user:user_id (
          user_id,
          username,
          role
        )
      `)
      .eq('log_id', logId)
      .single()

    if (error || !data) throwNotFoundError('Audit log')

    // Check if user has permission to view this log
    const logUserId = (data as unknown as AuditLog).user_id

    if (!logUserId) {
      return successResponse(data as unknown as AuditLog)
    }

    // Fetch log owner's role
    const { data: logUser, error: userError } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id, role')
      .eq('user_id', logUserId)
      .single()

    if (userError || !logUser) {
      throwNotFoundError('User')
    }

    const canView =
      user.role === 'admin' ||
      user.userId === logUserId ||
      (user.role === 'publisher' && logUser!.role === 'publisher') ||
      (user.role === 'uploader' && logUser!.role === 'uploader')

    if (!canView) {
      throw new Error('Access denied: You do not have permission to view this audit log')
    }

    return successResponse(data as unknown as AuditLog)
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Admin-only endpoints
  .use(requireAdmin())

  // Get audit log statistics
  .get('/stats/summary', async ({ query }) => {
    const fromDate = query.from_date as string | undefined
    const toDate = query.to_date as string | undefined

    let baseQuery = authenticatedSupabase.from('audit_log').select('*')
    if (fromDate) baseQuery = baseQuery.gte('timestamp', fromDate)
    if (toDate) baseQuery = baseQuery.lte('timestamp', toDate)

    const { data: logs, error } = await baseQuery
    if (error) throw new Error('Failed to fetch audit logs for statistics')

    const stats = {
      total_logs: logs?.length || 0,
      by_action_type: {} as Record<string, number>,
      by_entity: {} as Record<string, number>,
      by_user: {} as Record<number, number>,
      recent_activities: (logs ?? []).slice(0, 10) as AuditLog[]
    }

    logs?.forEach((log: AuditLog) => {
      stats.by_action_type[log.action_type] = (stats.by_action_type[log.action_type] || 0) + 1
      stats.by_entity[log.entity] = (stats.by_entity[log.entity] || 0) + 1
      if (log.user_id) {
        stats.by_user[log.user_id] = (stats.by_user[log.user_id] || 0) + 1
      }
    })

    return successResponse(stats)
  })

  // Distinct action types
  .get('/stats/action-types', async () => {
    const { data, error } = await authenticatedSupabase.from('audit_log').select('action_type')
    if (error) throw new Error('Failed to fetch action types')

    const uniqueActionTypes = [...new Set((data ?? []).map((log: AuditLogActionTypeOnly) => log.action_type))]
    return successResponse(uniqueActionTypes)
  })

  // Distinct entities
  .get('/stats/entities', async () => {
    const { data, error } = await authenticatedSupabase.from('audit_log').select('entity')
    if (error) throw new Error('Failed to fetch entities')

    const uniqueEntities = [...new Set((data ?? []).map((log: AuditLogEntityOnly) => log.entity))]
    return successResponse(uniqueEntities)
  })

  // User activity summary
  .get('/stats/user-activity', async ({ query }) => {
    const fromDate = query.from_date as string | undefined
    const toDate = query.to_date as string | undefined
    const limit = parseInt(query.limit as string) || 10

    let baseQuery = authenticatedSupabase.from('audit_log').select('user_id')
    if (fromDate) baseQuery = baseQuery.gte('timestamp', fromDate)
    if (toDate) baseQuery = baseQuery.lte('timestamp', toDate)

    const { data: logs, error } = await baseQuery
    if (error) throw new Error('Failed to fetch user activity')

    const userActivity: Record<number, number> = {}
    logs?.forEach((log: AuditLogUserOnly) => {
      if (log.user_id) {
        userActivity[log.user_id] = (userActivity[log.user_id] || 0) + 1
      }
    })

    const topUsers = Object.entries(userActivity)
      .map(([userId, count]) => ({ user_id: parseInt(userId), activity_count: count }))
      .sort((a, b) => b.activity_count - a.activity_count)
      .slice(0, limit)

    return successResponse(topUsers)
  })

  // Entity activity summary
  .get('/stats/entity-activity', async ({ query }) => {
    const fromDate = query.from_date as string | undefined
    const toDate = query.to_date as string | undefined

    let baseQuery = authenticatedSupabase.from('audit_log').select('entity, action_type')
    if (fromDate) baseQuery = baseQuery.gte('timestamp', fromDate)
    if (toDate) baseQuery = baseQuery.lte('timestamp', toDate)

    const { data: logs, error } = await baseQuery
    if (error) throw new Error('Failed to fetch entity activity')

    const entityActivity: Record<string, Record<string, number>> = {}
    logs?.forEach((log: AuditLogEntityOnly & AuditLogActionTypeOnly) => {
      if (!entityActivity[log.entity]) entityActivity[log.entity] = {}
      entityActivity[log.entity][log.action_type] =
        (entityActivity[log.entity][log.action_type] || 0) + 1
    })

    return successResponse(entityActivity)
  })

  // Timeline
  .get('/stats/timeline', async ({ query }) => {
    const limit = parseInt(query.limit as string) || 20
    const entity = query.entity as string | undefined
    const userId = query.user_id ? parseInt(query.user_id as string) : undefined

    let dataQuery = authenticatedSupabase.from('audit_log').select('*')
    if (entity) dataQuery = dataQuery.eq('entity', entity)
    if (userId) dataQuery = dataQuery.eq('user_id', userId)

    const { data, error } = await dataQuery
      .order('timestamp', { ascending: false })
      .limit(limit)

    if (error) throw new Error('Failed to fetch timeline')

    return successResponse((data ?? []) as AuditLog[])
  })
