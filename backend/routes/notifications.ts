// backend/routes/notifications.ts
import { Elysia, t } from 'elysia'
import { authenticatedSupabase, supabase } from '@/backend/config/database'
import { authMiddleware, requireAdmin, requireAnyRole } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import {
  CreateNotificationSchema,
  BulkNotificationSchema,
} from '@/backend/schemas/notifications'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

export const notificationRoutes = new Elysia({ prefix: '/notifications' })
  .use(errorHandler)
  .use(authMiddleware)
  .use(requireAnyRole()) // All authenticated users can access notifications

  // Get notifications for current user
  .get('/', async ({ query, user }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 20
    const unreadOnly = query.unread_only === 'true'

    // Build count query for user's notifications (user-specific + broadcast)
    let countQuery = supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .or(`user_id.eq.${user.userId},user_id.is.null`)

    if (unreadOnly) {
      countQuery = countQuery.eq('is_read', false)
    }

    const { count, error: countError } = await countQuery

    if (countError) {
      throw new Error('Failed to fetch notification count')
    }

    // Build data query
    const from = (page - 1) * limit
    const to = page * limit - 1

    let dataQuery = supabase
      .from('notifications')
      .select(`
        notification_id,
        title,
        message,
        type,
        is_read,
        related_entity,
        related_entity_id,
        action_url,
        created_at,
        read_at
      `)
      .or(`user_id.eq.${user.userId},user_id.is.null`)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (unreadOnly) {
      dataQuery = dataQuery.eq('is_read', false)
    }

    const { data, error } = await dataQuery

    if (error) {
      console.error('Notifications fetch error:', error)
      throw new Error('Failed to fetch notifications')
    }

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  })

  // Get unread count for current user
  .get('/unread-count', async ({ user }) => {
    const { count, error } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .or(`user_id.eq.${user.userId},user_id.is.null`)
      .eq('is_read', false)

    if (error) {
      console.error('Unread count error:', error)
      throw new Error('Failed to fetch unread count')
    }

    return successResponse({ unread_count: count || 0 })
  })

  // Mark notification as read
  .patch('/:id/read', async ({ params, user }) => {
    const notificationId = parseInt(params.id)

    if (isNaN(notificationId)) {
      throwValidationError('Invalid notification ID')
    }

    // Verify notification belongs to user or is broadcast
    const { data: existing, error: fetchError } = await supabase
      .from('notifications')
      .select('notification_id, user_id')
      .eq('notification_id', notificationId)
      .single()

    if (fetchError || !existing) {
      throwNotFoundError('Notification')
    }

    // Check if user has access (own notification or broadcast)
    if (existing!.user_id !== null && existing!.user_id !== user.userId) {
      throw new Error('Access denied')
    }

    const { data, error } = await supabase
      .from('notifications')
      .update({
        is_read: true,
        read_at: new Date().toISOString()
      })
      .eq('notification_id', notificationId)
      .select()
      .single()

    if (error) {
      console.error('Mark as read error:', error)
      throw new Error('Failed to mark notification as read')
    }

    return successResponse(data, 'Notification marked as read')
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Mark all notifications as read for current user
  .post('/mark-all-read', async ({ user }) => {
    const { error } = await supabase
      .from('notifications')
      .update({
        is_read: true,
        read_at: new Date().toISOString()
      })
      .or(`user_id.eq.${user.userId},user_id.is.null`)
      .eq('is_read', false)

    if (error) {
      console.error('Mark all as read error:', error)
      throw new Error('Failed to mark all notifications as read')
    }

    return successResponse({ success: true }, 'All notifications marked as read')
  })

  // Delete notification (user can delete their own)
  .delete('/:id', async ({ params, user }) => {
    const notificationId = parseInt(params.id)

    if (isNaN(notificationId)) {
      throwValidationError('Invalid notification ID')
    }

    // Verify notification belongs to user or is broadcast
    const { data: existing, error: fetchError } = await supabase
      .from('notifications')
      .select('notification_id, user_id')
      .eq('notification_id', notificationId)
      .single()

    if (fetchError || !existing) {
      throwNotFoundError('Notification')
    }

    // Check if user has access
    if (existing!.user_id !== null && existing!.user_id !== user.userId) {
      throw new Error('Access denied')
    }

    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('notification_id', notificationId)

    if (error) {
      console.error('Notification deletion error:', error)
      throw new Error('Failed to delete notification')
    }

    return successResponse({ notification_id: notificationId }, 'Notification deleted successfully')
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Admin routes - Create and manage all notifications
  .use(requireAdmin())

  // Create notification for specific user or broadcast
  .post('/', async ({ body, user }) => {
    const validation = CreateNotificationSchema.safeParse(body)

    if (!validation.success) {
      throwValidationError('Invalid notification data', validation.error.issues)
    }

    const notificationData = validation.data

    const { data, error } = await authenticatedSupabase
      .from('notifications')
      .insert({
        ...notificationData,
        created_at: new Date().toISOString()
      })
      .select()
      .single()

    if (error) {
      console.error('Notification creation error:', error)
      throw new Error('Failed to create notification')
    }

    await auditHelpers.logUserAction(
      user.userId, 
      'CREATE', 
      'notifications', 
      data.notification_id, {
      notification: notificationData
    })

    return successResponse(data, 'Notification created successfully')
  })

  // Bulk create notifications for multiple users
  .post('/bulk', async ({ body, user  }) => {
    const validation = BulkNotificationSchema.safeParse(body)

    if (!validation.success) {
      throwValidationError('Invalid bulk notification data', validation.error.issues)
    }

    const { title, message, type, user_ids, related_entity, related_entity_id, action_url } = validation.data!

    let targetUserIds: number[] = []

    if (user_ids && user_ids.length > 0) {
      // Send to specific users
      targetUserIds = user_ids
    } else {
      // Send to all users
      const { data: allUsers, error: usersError } = await authenticatedSupabase
        .from('user_accounts')
        .select('user_id')
        .eq('is_active', true)

      if (usersError) {
        throw new Error('Failed to fetch users')
      }

      targetUserIds = allUsers.map(u => u.user_id)
    }

    // Create notification for each user
    const notifications = targetUserIds.map(userId => ({
      user_id: userId,
      title,
      message,
      type,
      related_entity: related_entity || null,
      related_entity_id: related_entity_id || null,
      action_url: action_url || null,
      created_at: new Date().toISOString()
    }))

    const { data, error } = await authenticatedSupabase
      .from('notifications')
      .insert(notifications)
      .select('id') // Only select the ID to be more efficient

    if (error) {
      console.error('Bulk notification creation error:', error)
      throw new Error('Failed to create bulk notifications')
    }

    // Extract the IDs of the newly created notifications
    const createdNotificationIds = data.map(notification => notification.id)

    await auditHelpers.logUserAction(
      user.userId,
      'CREATE',
      'notifications',
      undefined, // Changed from null to undefined
      {
        bulk: true,
        count: data.length,
        title,
        type
      }
    )

    return successResponse({ count: data.length, notifications: data }, `${data.length} notifications created successfully`)
  })

  // Get all notifications (admin view)
  .get('/admin/all', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 50
    const userId = query.user_id as string

    let countQuery = authenticatedSupabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })

    if (userId) {
      countQuery = countQuery.eq('user_id', parseInt(userId))
    }

    const { count, error: countError } = await countQuery

    if (countError) {
      throw new Error('Failed to fetch notification count')
    }

    const from = (page - 1) * limit
    const to = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('notifications')
      .select(`
        notification_id,
        user_id,
        title,
        message,
        type,
        is_read,
        related_entity,
        related_entity_id,
        action_url,
        created_at,
        read_at,
        user:user_id (
          user_id,
          username
        )
      `)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (userId) {
      dataQuery = dataQuery.eq('user_id', parseInt(userId))
    }

    const { data, error } = await dataQuery

    if (error) {
      console.error('Admin notifications fetch error:', error)
      throw new Error('Failed to fetch notifications')
    }

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  })
