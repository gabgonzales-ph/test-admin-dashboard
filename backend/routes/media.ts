import { Elysia, t } from 'elysia'
import { authenticatedSupabase, supabase } from '../config/database'
import { authMiddleware, requireAdmin, requireAdminOrPublisher } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import {
  CreateMediaSchema,
  UpdateMediaSchema,
} from '@/backend/schemas/media'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

export const mediaRoutes = new Elysia({ prefix: '/media' })
  .use(errorHandler)

  // Public routes - Get all media
  .get('/', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 10
    const mediaType = query.media_type as string
    const relatedArticleId = query.related_article_id as string
    const relatedEventId = query.related_event_id as string
    const relatedBannerId = query.related_banner_id as string

    // Build count query
    let countQuery = supabase
      .from('media')
      .select('*', { count: 'exact', head: true })

    if (mediaType) countQuery = countQuery.eq('media_type', mediaType)
    if (relatedArticleId) countQuery = countQuery.eq('related_article_id', parseInt(relatedArticleId))
    if (relatedEventId) countQuery = countQuery.eq('related_event_id', parseInt(relatedEventId))
    if (relatedBannerId) countQuery = countQuery.eq('related_banner_id', parseInt(relatedBannerId))

    const { count, error: countError } = await countQuery

    if (countError) {
      throw new Error('Failed to fetch media count')
    }

    // Build data query
    const from = (page - 1) * limit
    const to = page * limit - 1

    let dataQuery = supabase
      .from('media')
      .select('*')
      .order('order_index', { ascending: true })
      .range(from, to)

    if (mediaType) dataQuery = dataQuery.eq('media_type', mediaType)
    if (relatedArticleId) dataQuery = dataQuery.eq('related_article_id', parseInt(relatedArticleId))
    if (relatedEventId) dataQuery = dataQuery.eq('related_event_id', parseInt(relatedEventId))
    if (relatedBannerId) dataQuery = dataQuery.eq('related_banner_id', parseInt(relatedBannerId))

    const { data, error } = await dataQuery

    if (error) {
      throw new Error('Failed to fetch media')
    }

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  })

  // Public route - Get single media by ID
  .get('/:id', async ({ params }) => {
    const mediaId = parseInt(params.id)

    const { data, error } = await supabase
      .from('media')
      .select('*')
      .eq('media_id', mediaId)
      .single()

    if (error || !data) {
      throwNotFoundError('Media')
    }

    return successResponse(data)
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Protected routes - Require authentication
  .use(authMiddleware)

  // Create new media
  .post('/', async ({ body, user }) => {
    const validated = CreateMediaSchema.parse(body)

    // Create media
    const { data, error } = await authenticatedSupabase
      .from('media')
      .insert({
        file_path: validated.file_path,
        media_type: validated.media_type,
        caption: validated.caption,
        uploaded_by: user.userId,
        related_article_id: validated.related_article_id,
        related_event_id: validated.related_event_id,
        related_banner_id: validated.related_banner_id,
        related_official_id: validated.related_official_id,
        related_seal_id: validated.related_seal_id,
        order_index: validated.order_index,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select('*')
      .single()

    if (error || !data) {
      throw new Error('Failed to create media')
    }

    // Log file upload
await auditHelpers.logFileUpload(user.userId, validated.media_type, validated.file_path, data.media_id)

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'CREATE',
      'media',
      data.media_id,
      {
        created_by: user.userId,
        media_type: validated.media_type,
        file_path: validated.file_path
      }
    )

    return successResponse(data, 'Media created successfully')
  }, {
    body: t.Object({
      file_path: t.Optional(t.String()),
      media_type: t.Union([t.Literal('image'), t.Literal('video'), t.Literal('audio')]),
      caption: t.Optional(t.Nullable(t.String())),
      related_article_id: t.Optional(t.Nullable(t.Number())),
      related_event_id: t.Optional(t.Nullable(t.Number())),
      related_banner_id: t.Optional(t.Nullable(t.Number())),
      related_official_id: t.Optional(t.Nullable(t.Number())),
      related_seal_id: t.Optional(t.Nullable(t.Number())),
      order_index: t.Optional(t.Number({ default: 0 }))
    })
  })

  // Update media
  .patch('/:id', async ({ params, body, user }) => {
    const mediaId = parseInt(params.id)
    const validated = UpdateMediaSchema.parse(body)

    // Check if media exists
    const { data: currentMedia, error: fetchError } = await authenticatedSupabase
      .from('media')
      .select('*')
      .eq('media_id', mediaId)
      .single()

    if (fetchError || !currentMedia) {
      throwNotFoundError('Media')
    }

    // Uploaders can only update their own uploads
    if (user.role === 'uploader' && currentMedia.uploaded_by !== user.userId) {
      throwValidationError('You can only update your own media')
    }

    // Build update object
    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString()
    }
    if (validated.file_path) updateData.file_path = validated.file_path
    if (validated.media_type) updateData.media_type = validated.media_type
    if (validated.caption !== undefined) updateData.caption = validated.caption
    if (validated.related_article_id !== undefined) updateData.related_article_id = validated.related_article_id
    if (validated.related_event_id !== undefined) updateData.related_event_id = validated.related_event_id
    if (validated.related_banner_id !== undefined) updateData.related_banner_id = validated.related_banner_id
    if (validated.related_official_id !== undefined) updateData.related_official_id = validated.related_official_id
    if (validated.related_seal_id !== undefined) updateData.related_seal_id = validated.related_seal_id
    if (validated.order_index !== undefined) updateData.order_index = validated.order_index

    // Update media
    const { data, error } = await authenticatedSupabase
      .from('media')
      .update(updateData)
      .eq('media_id', mediaId)
      .select('*')
      .single()

    if (error || !data) {
      throw new Error('Failed to update media')
    }

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'UPDATE',
      'media',
      mediaId,
      {
        updated_by: user.userId,
        changes: validated
      }
    )

    return successResponse(data, 'Media updated successfully')
  }, {
    params: t.Object({
      id: t.String()
    }),
    body: t.Object({
      file_path: t.Optional(t.String()),
      media_type: t.Optional(t.Union([t.Literal('image'), t.Literal('video'), t.Literal('audio')])),
      caption: t.Optional(t.Nullable(t.String())),
      related_article_id: t.Optional(t.Nullable(t.Number())),
      related_event_id: t.Optional(t.Nullable(t.Number())),
      related_banner_id: t.Optional(t.Nullable(t.Number())),
      related_official_id: t.Optional(t.Nullable(t.Number())),
      related_seal_id: t.Optional(t.Nullable(t.Number())),
      order_index: t.Optional(t.Number())
    })
  })

  // Delete media - admin and publisher
  .use(requireAdminOrPublisher())
  .delete('/:id', async ({ params, user }) => {
    const mediaId = parseInt(params.id)

    // Check if media exists
    const { data: existingMedia, error: fetchError } = await authenticatedSupabase
      .from('media')
      .select('media_id, file_path, media_type')
      .eq('media_id', mediaId)
      .single()

    if (fetchError || !existingMedia) {
      throwNotFoundError('Media')
    }

    // Hard delete
    const { error } = await authenticatedSupabase
      .from('media')
      .delete()
      .eq('media_id', mediaId)

    if (error) {
      throw new Error('Failed to delete media')
    }

    // Log file deletion
await auditHelpers.logFileDelete(user.userId, existingMedia!.media_type, existingMedia!.file_path, existingMedia!.media_id)

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'DELETE',
      'media',
      mediaId,
      {
        deleted_by: user.userId,
        file_path: existingMedia!.file_path,
        media_type: existingMedia!.media_type
      }
    )

    return successResponse(null, 'Media deleted successfully')
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Bulk delete media - admin only
  .use(requireAdmin())
  .delete('/bulk', async ({ body, user }) => {
    const { media_ids } = body as { media_ids: number[] }

    if (!media_ids || !Array.isArray(media_ids) || media_ids.length === 0) {
      throwValidationError('media_ids must be a non-empty array')
    }

    // Delete media
    const { error } = await authenticatedSupabase
      .from('media')
      .delete()
      .in('media_id', media_ids)

    if (error) {
      throw new Error('Failed to bulk delete media')
    }

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'BULK_DELETE',
      'media',
      undefined,
      {
        deleted_by: user.userId,
        media_ids,
        count: media_ids.length
      }
    )

    return successResponse(null, `Successfully deleted ${media_ids.length} media items`)
  }, {
    body: t.Object({
      media_ids: t.Array(t.Number())
    })
  })