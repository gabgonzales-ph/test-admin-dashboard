import { Elysia, t } from 'elysia'

// 1. Get the public client from the new safe location
import { supabase } from '@/lib/supabase/client' 

// 2. Get the admin/authenticated client from the server-only config
import { authenticatedSupabase } from '@/backend/config/database'

// ADDED: requireAdmin, requireAnyRole, and assertUser to the imports
import { authMiddleware, requireAdmin, requireAnyRole, assertUser } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import { CreateNotificationSchema, BulkNotificationSchema } from '@/backend/schemas/notifications'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

export const notificationRoutes = new Elysia({ prefix: '/notifications' })
  .use(errorHandler)
  .use(authMiddleware)
  .use(requireAnyRole()) // Now imported correctly

  .get('/', async ({ query, user }) => {
    assertUser(user)
    const page      = parseInt(query.page as string) || 1
    const limit     = parseInt(query.limit as string) || 20
    const unreadOnly = query.unread_only === 'true'

    let countQuery = supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .or(`user_id.eq.${user.userId},user_id.is.null`)

    if (unreadOnly) countQuery = countQuery.eq('is_read', false)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch notification count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = supabase
      .from('notifications')
      .select(`
        notification_id, title, message, type, is_read,
        related_entity, related_entity_id, action_url, created_at, read_at
      `)
      .or(`user_id.eq.${user.userId},user_id.is.null`)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (unreadOnly) dataQuery = dataQuery.eq('is_read', false)

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch notifications')

    return formatPaginationResponse({ data: (data || []) as unknown[], page, limit, total: count || 0 })
  })

  .get('/unread-count', async ({ user }) => {
    assertUser(user)
    const { count, error } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .or(`user_id.eq.${user.userId},user_id.is.null`)
      .eq('is_read', false)

    if (error) throw new Error('Failed to fetch unread count')

    return successResponse({ unread_count: count || 0 })
  })

  .patch('/:id/read', async ({ params, user }) => {
    assertUser(user)
    const notificationId = parseInt(params.id)
    if (isNaN(notificationId)) throwValidationError('Invalid notification ID')

    const { data: existing, error: fetchError } = await supabase
      .from('notifications')
      .select('notification_id, user_id')
      .eq('notification_id', notificationId)
      .single()

    if (fetchError || !existing) throwNotFoundError('Notification')

    if (existing!.user_id !== null && existing!.user_id !== user.userId) {
      throw new Error('Access denied')
    }

    const { data, error } = await supabase
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('notification_id', notificationId)
      .select()
      .single()

    if (error) throw new Error('Failed to mark notification as read')

    return successResponse(data, 'Notification marked as read')
  }, {
    params: t.Object({ id: t.String() })
  })

  .post('/mark-all-read', async ({ user }) => {
    assertUser(user)
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .or(`user_id.eq.${user.userId},user_id.is.null`)
      .eq('is_read', false)

    if (error) throw new Error('Failed to mark all notifications as read')

    return successResponse({ success: true }, 'All notifications marked as read')
  })

  .delete('/:id', async ({ params, user }) => {
    assertUser(user)
    const notificationId = parseInt(params.id)
    if (isNaN(notificationId)) throwValidationError('Invalid notification ID')

    const { data: existing, error: fetchError } = await supabase
      .from('notifications')
      .select('notification_id, user_id')
      .eq('notification_id', notificationId)
      .single()

    if (fetchError || !existing) throwNotFoundError('Notification')

    if (existing!.user_id !== null && existing!.user_id !== user.userId) {
      throw new Error('Access denied')
    }

    const { error } = await supabase.from('notifications').delete().eq('notification_id', notificationId)
    if (error) throw new Error('Failed to delete notification')

    return successResponse({ notification_id: notificationId }, 'Notification deleted successfully')
  }, {
    params: t.Object({ id: t.String() })
  })

  .use(requireAdmin()) // Now imported correctly

  .post('/', async ({ body, user }) => {
    assertUser(user)
    const validation = CreateNotificationSchema.safeParse(body)
    if (!validation.success) throwValidationError('Invalid notification data', validation.error.issues)

    const notificationData = validation.data!

    const { data, error } = await authenticatedSupabase
      .from('notifications')
      .insert({ ...notificationData, created_at: new Date().toISOString() })
      .select()
      .single()

    if (error) throw new Error('Failed to create notification')

    await auditHelpers.logUserAction(user.userId, 'CREATE', 'notifications', data.notification_id, {
      notification: notificationData
    })

    return successResponse(data, 'Notification created successfully')
  })

  .post('/bulk', async ({ body, user }) => {
    assertUser(user)
    const validation = BulkNotificationSchema.safeParse(body)
    if (!validation.success) throwValidationError('Invalid bulk notification data', validation.error.issues)

    const { title, message, type, user_ids, related_entity, related_entity_id, action_url } = validation.data!

    let targetUserIds: number[] = []

    if (user_ids && user_ids.length > 0) {
      targetUserIds = user_ids
    } else {
      const { data: allUsers, error: usersError } = await authenticatedSupabase
        .from('user_accounts').select('user_id').eq('is_active', true)

      if (usersError) throw new Error('Failed to fetch users')
      targetUserIds = allUsers.map(u => u.user_id)
    }

    const notifications = targetUserIds.map(userId => ({
      user_id:           userId,
      title,
      message,
      type,
      related_entity:    related_entity    || null,
      related_entity_id: related_entity_id || null,
      action_url:        action_url        || null,
      created_at:        new Date().toISOString()
    }))

    const { data, error } = await authenticatedSupabase
      .from('notifications')
      .insert(notifications)
      .select('id') // Note: change to 'notification_id' if that is your PK name

    if (error) throw new Error('Failed to create bulk notifications')

    await auditHelpers.logUserAction(user.userId, 'CREATE', 'notifications', undefined, {
      bulk: true, count: data.length, title, type
    })

    return successResponse({ count: data.length, notifications: data }, `${data.length} notifications created successfully`)
  })

  .get('/admin/all', async ({ query }) => {
    const page   = parseInt(query.page as string) || 1
    const limit  = parseInt(query.limit as string) || 50
    const userId = query.user_id as string

    let countQuery = authenticatedSupabase
      .from('notifications').select('*', { count: 'exact', head: true })

    if (userId) countQuery = countQuery.eq('user_id', parseInt(userId))

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch notification count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('notifications')
      .select(`
        notification_id, user_id, title, message, type, is_read,
        related_entity, related_entity_id, action_url, created_at, read_at,
        user:user_id ( user_id, username )
      `)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (userId) dataQuery = dataQuery.eq('user_id', parseInt(userId))

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch notifications')

    return formatPaginationResponse({ data: (data || []) as unknown[], page, limit, total: count || 0 })
  })