import { Elysia, t } from 'elysia'
import { authenticatedSupabase } from '@/backend/config/database'
import { authMiddleware, requireAdmin } from '@/backend/middleware/auth'
import { throwNotFoundError } from '@/backend/middleware/error'
import { type AuditLog } from '@/backend/schemas/auditLogs'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

type AuditLogEntityOnly   = Pick<AuditLog, 'entity_type'>
type AuditLogActionOnly   = Pick<AuditLog, 'action'>
type AuditLogUserOnly     = Pick<AuditLog, 'user_id'>

const LOG_SELECT = `
  log_id,
  user_id,
  action,
  entity_type,
  entity_id,
  changes,
  ip_address,
  user_agent,
  created_at,
  user:user_id (
    user_id,
    username,
    role
  )
`

export const auditLogRoutes = new Elysia({ prefix: '/audit-logs' })
  .use(authMiddleware)

  .get('/', async ({ query, user }) => {
    // Null guard to prevent role access error
    if (!user) throw new Error('Unauthorized')

    const page       = parseInt(query.page        as string) || 1
    const limit      = parseInt(query.limit       as string) || 50
    const userId     = query.user_id    ? parseInt(query.user_id    as string) : undefined
    const action     = query.action_type as string | undefined  // keep param name for frontend compat
    const entityType = query.entity      as string | undefined
    const entityId   = query.entity_id  ? parseInt(query.entity_id  as string) : undefined
    const fromDate   = query.from_date   as string | undefined
    const toDate     = query.to_date     as string | undefined

    const { data: userAccounts, error: userError } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id, role')

    if (userError) throw new Error('Failed to fetch user accounts')

    let allowedUserIds: number[] = []
    if (user.role === 'admin') {
      allowedUserIds = userAccounts.map(u => u.user_id)
    } else if (user.role === 'publisher') {
      allowedUserIds = userAccounts.filter(u => u.role === 'publisher').map(u => u.user_id)
    } else if (user.role === 'uploader') {
      allowedUserIds = userAccounts.filter(u => u.role === 'uploader').map(u => u.user_id)
    } else {
      allowedUserIds = [user.userId]
    }

    let countQuery = authenticatedSupabase
      .from('audit_log')
      .select('*', { count: 'exact', head: true })
      .in('user_id', allowedUserIds)

    if (userId)     countQuery = countQuery.eq('user_id',     userId)
    if (action)     countQuery = countQuery.eq('action',      action)
    if (entityType) countQuery = countQuery.eq('entity_type', entityType)
    if (entityId)   countQuery = countQuery.eq('entity_id',   entityId)
    if (fromDate)   countQuery = countQuery.gte('created_at', fromDate)
    if (toDate)     countQuery = countQuery.lte('created_at', toDate)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch audit log count')

    const from = (page - 1) * limit
    const to   = from + limit - 1

    let dataQuery = authenticatedSupabase
      .from('audit_log')
      .select(LOG_SELECT)
      .in('user_id', allowedUserIds)

    if (userId)     dataQuery = dataQuery.eq('user_id',     userId)
    if (action)     dataQuery = dataQuery.eq('action',      action)
    if (entityType) dataQuery = dataQuery.eq('entity_type', entityType)
    if (entityId)   dataQuery = dataQuery.eq('entity_id',   entityId)
    if (fromDate)   dataQuery = dataQuery.gte('created_at', fromDate)
    if (toDate)     dataQuery = dataQuery.lte('created_at', toDate)

    const { data, error } = await dataQuery
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) throw new Error('Failed to fetch audit logs')

    return formatPaginationResponse({
      data: (data ?? []) as AuditLog[],
      page,
      limit,
      total: count || 0
    })
  })

  .get('/user/:userId', async ({ params, query, user }) => {
    // Null guard to prevent role access error
    if (!user) throw new Error('Unauthorized')

    const targetUserId = parseInt(params.userId)
    const page       = parseInt(query.page   as string) || 1
    const limit      = parseInt(query.limit  as string) || 50
    const action     = query.action_type as string | undefined
    const entityType = query.entity      as string | undefined
    const fromDate   = query.from_date   as string | undefined
    const toDate     = query.to_date     as string | undefined

    const { data: targetUser, error: targetUserError } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id, role')
      .eq('user_id', targetUserId)
      .single()

    if (targetUserError || !targetUser) throwNotFoundError('User')

    const canView =
      user.role === 'admin' ||
      user.userId === targetUserId ||
      (user.role === 'publisher' && targetUser!.role === 'publisher') ||
      (user.role === 'uploader' && targetUser!.role === 'uploader')

    if (!canView) throw new Error('Access denied')

    let countQuery = authenticatedSupabase
      .from('audit_log')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', targetUserId)

    if (action)     countQuery = countQuery.eq('action',      action)
    if (entityType) countQuery = countQuery.eq('entity_type', entityType)
    if (fromDate)   countQuery = countQuery.gte('created_at', fromDate)
    if (toDate)     countQuery = countQuery.lte('created_at', toDate)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch audit log count')

    const from = (page - 1) * limit
    const to   = from + limit - 1

    let dataQuery = authenticatedSupabase
      .from('audit_log')
      .select(LOG_SELECT)
      .eq('user_id', targetUserId)

    if (action)     dataQuery = dataQuery.eq('action',      action)
    if (entityType) dataQuery = dataQuery.eq('entity_type', entityType)
    if (fromDate)   dataQuery = dataQuery.gte('created_at', fromDate)
    if (toDate)     dataQuery = dataQuery.lte('created_at', toDate)

    const { data, error } = await dataQuery
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) throw new Error('Failed to fetch audit logs')

    return formatPaginationResponse({
      data: (data ?? []) as AuditLog[],
      page,
      limit,
      total: count || 0
    })
  }, {
    params: t.Object({ userId: t.String() })
  })

  .get('/entity/:entityType/:entityId', async ({ params, query }) => {
    const { entityType, entityId } = params
    const page     = parseInt(query.page   as string) || 1
    const limit    = parseInt(query.limit  as string) || 50
    const action   = query.action_type as string | undefined
    const fromDate = query.from_date   as string | undefined
    const toDate   = query.to_date     as string | undefined

    let countQuery = authenticatedSupabase
      .from('audit_log')
      .select('*', { count: 'exact', head: true })
      .eq('entity_type', entityType)
      .eq('entity_id',   parseInt(entityId))

    if (action)   countQuery = countQuery.eq('action',      action)
    if (fromDate) countQuery = countQuery.gte('created_at', fromDate)
    if (toDate)   countQuery = countQuery.lte('created_at', toDate)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch audit log count')

    const from = (page - 1) * limit
    const to   = from + limit - 1

    let dataQuery = authenticatedSupabase
      .from('audit_log')
      .select(LOG_SELECT)
      .eq('entity_type', entityType)
      .eq('entity_id',   parseInt(entityId))

    if (action)   dataQuery = dataQuery.eq('action',      action)
    if (fromDate) dataQuery = dataQuery.gte('created_at', fromDate)
    if (toDate)   dataQuery = dataQuery.lte('created_at', toDate)

    const { data, error } = await dataQuery
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) throw new Error('Failed to fetch audit logs')

    return formatPaginationResponse({
      data: (data ?? []) as AuditLog[],
      page,
      limit,
      total: count || 0
    })
  }, {
    params: t.Object({ entityType: t.String(), entityId: t.String() })
  })

  // /stats/* — admin only, BEFORE /:id
  .group('/stats', app => app
    .use(requireAdmin())

    .get('/summary', async ({ query }) => {
      const fromDate = query.from_date as string | undefined
      const toDate   = query.to_date   as string | undefined

      let baseQuery = authenticatedSupabase.from('audit_log').select('*')
      if (fromDate) baseQuery = baseQuery.gte('created_at', fromDate)
      if (toDate)   baseQuery = baseQuery.lte('created_at', toDate)

      const { data: logs, error } = await baseQuery
      if (error) throw new Error('Failed to fetch audit logs for statistics')

      const stats = {
        total_logs:         logs?.length || 0,
        by_action:          {} as Record<string, number>,
        by_entity_type:     {} as Record<string, number>,
        by_user:            {} as Record<number, number>,
        recent_activities:  (logs ?? []).slice(0, 10) as AuditLog[]
      }

      logs?.forEach((log: AuditLog) => {
        stats.by_action[log.action]           = (stats.by_action[log.action]           || 0) + 1
        if (log.entity_type) stats.by_entity_type[log.entity_type] = (stats.by_entity_type[log.entity_type] || 0) + 1
        if (log.user_id)     stats.by_user[log.user_id]            = (stats.by_user[log.user_id]            || 0) + 1
      })

      return successResponse(stats)
    })

    .get('/action-types', async () => {
      const { data, error } = await authenticatedSupabase.from('audit_log').select('action')
      if (error) throw new Error('Failed to fetch action types')
      const unique = [...new Set((data ?? []).map((l: AuditLogActionOnly) => l.action))]
      return successResponse(unique)
    })

    .get('/entities', async () => {
      const { data, error } = await authenticatedSupabase.from('audit_log').select('entity_type')
      if (error) throw new Error('Failed to fetch entity types')
      const unique = [...new Set((data ?? []).map((l: AuditLogEntityOnly) => l.entity_type).filter(Boolean))]
      return successResponse(unique)
    })

    .get('/user-activity', async ({ query }) => {
      const fromDate = query.from_date as string | undefined
      const toDate   = query.to_date   as string | undefined
      const limit    = parseInt(query.limit as string) || 10

      let baseQuery = authenticatedSupabase.from('audit_log').select('user_id')
      if (fromDate) baseQuery = baseQuery.gte('created_at', fromDate)
      if (toDate)   baseQuery = baseQuery.lte('created_at', toDate)

      const { data: logs, error } = await baseQuery
      if (error) throw new Error('Failed to fetch user activity')

      const userActivity: Record<number, number> = {}
      logs?.forEach((log: AuditLogUserOnly) => {
        if (log.user_id) userActivity[log.user_id] = (userActivity[log.user_id] || 0) + 1
      })

      const topUsers = Object.entries(userActivity)
        .map(([userId, count]) => ({ user_id: parseInt(userId), activity_count: count }))
        .sort((a, b) => b.activity_count - a.activity_count)
        .slice(0, limit)

      return successResponse(topUsers)
    })

    .get('/entity-activity', async ({ query }) => {
      const fromDate = query.from_date as string | undefined
      const toDate   = query.to_date   as string | undefined

      let baseQuery = authenticatedSupabase.from('audit_log').select('entity_type, action')
      if (fromDate) baseQuery = baseQuery.gte('created_at', fromDate)
      if (toDate)   baseQuery = baseQuery.lte('created_at', toDate)

      const { data: logs, error } = await baseQuery
      if (error) throw new Error('Failed to fetch entity activity')

      const entityActivity: Record<string, Record<string, number>> = {}
      logs?.forEach((log: AuditLogEntityOnly & AuditLogActionOnly) => {
        if (!log.entity_type) return
        if (!entityActivity[log.entity_type]) entityActivity[log.entity_type] = {}
        entityActivity[log.entity_type][log.action] =
          (entityActivity[log.entity_type][log.action] || 0) + 1
      })

      return successResponse(entityActivity)
    })

    .get('/timeline', async ({ query }) => {
      const limit      = parseInt(query.limit as string) || 20
      const entityType = query.entity   as string | undefined
      const userId     = query.user_id  ? parseInt(query.user_id as string) : undefined

      let dataQuery = authenticatedSupabase.from('audit_log').select('*')
      if (entityType) dataQuery = dataQuery.eq('entity_type', entityType)
      if (userId)     dataQuery = dataQuery.eq('user_id',     userId)

      const { data, error } = await dataQuery
        .order('created_at', { ascending: false })
        .limit(limit)

      if (error) throw new Error('Failed to fetch timeline')
      return successResponse((data ?? []) as AuditLog[])
    })
  )

  // /:id — LAST
  .get('/:id', async ({ params, user }) => {
    // Null guard to prevent role access error
    if (!user) throw new Error('Unauthorized')

    const logId = parseInt(params.id)

    const { data, error } = await authenticatedSupabase
      .from('audit_log')
      .select(LOG_SELECT)
      .eq('log_id', logId)
      .single()

    if (error || !data) throwNotFoundError('Audit log')

    const logUserId = (data as unknown as AuditLog).user_id
    if (!logUserId) return successResponse(data as unknown as AuditLog)

    const { data: logUser, error: userError } = await authenticatedSupabase
      .from('user_accounts')
      .select('user_id, role')
      .eq('user_id', logUserId)
      .single()

    if (userError || !logUser) throwNotFoundError('User')

    const canView =
      user.role === 'admin' ||
      user.userId === logUserId ||
      (user.role === 'publisher' && logUser!.role === 'publisher') ||
      (user.role === 'uploader' && logUser!.role === 'uploader')

    if (!canView) throw new Error('Access denied')

    return successResponse(data as unknown as AuditLog)
  }, {
    params: t.Object({ id: t.String() })
  })