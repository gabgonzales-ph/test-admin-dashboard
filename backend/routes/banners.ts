// backend/routes/banners.ts
import { Elysia, t } from 'elysia'

// 1. Get the public client from the new safe location
import { supabase } from '@/lib/supabase/client' 

// 2. Get the admin/authenticated client from the server-only config
import { authenticatedSupabase } from '@/backend/config/database'

import { authMiddleware, requireAdminOrPublisher } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import {
  CreateBannerSchema,
  UpdateBannerSchema,
} from '@/backend/schemas/banners'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

export const bannerRoutes = new Elysia({ prefix: '/banners' })
  .use(errorHandler)

  // Public routes - Get active banners only WITH MEDIA
  .get('/', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 10

    // Get total count of active banners
    const { count, error: countError } = await supabase
      .from('banners')
      .select('*', { count: 'exact', head: true })
      .eq('active', true)

    if (countError) {
      throw new Error('Failed to fetch banner count')
    }

    // Get paginated active banners ordered by order_index WITH MEDIA JOIN
    const from = (page - 1) * limit
    const to = page * limit - 1

    const { data, error } = await supabase
      .from('banners')
      .select(`
        *,
        media:image_media_id (
          media_id,
          file_path,
          caption,
          media_type
        )
      `)
      .eq('active', true)
      .order('order_index', { ascending: true })
      .range(from, to)

    if (error) {
      throw new Error('Failed to fetch banners')
    }

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  })

  // Public route - Get single active banner by ID WITH MEDIA
  .get('/:id', async ({ params }) => {
    const bannerId = parseInt(params.id)

    const { data, error } = await supabase
      .from('banners')
      .select(`
        *,
        media:image_media_id (
          media_id,
          file_path,
          caption,
          media_type
        )
      `)
      .eq('banner_id', bannerId)
      .eq('active', true)
      .single()

    if (error || !data) {
      throwNotFoundError('Banner')
    }

    return successResponse(data)
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Protected routes - Require authentication
  .use(authMiddleware)
  .use(requireAdminOrPublisher()) // This applies to all routes below

  // Get all banners (including inactive) WITH MEDIA - for admin/publisher
  .get('/manage', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 100
    const active = query.active as string

    // Build count query
    let countQuery = authenticatedSupabase
      .from('banners')
      .select('*', { count: 'exact', head: true })

    if (active !== undefined) {
      countQuery = countQuery.eq('active', active === 'true')
    }

    const { count, error: countError } = await countQuery

    if (countError) {
      throw new Error('Failed to fetch banner count')
    }

    // Build data query WITH MEDIA JOIN
    const from = (page - 1) * limit
    const to = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('banners')
      .select(`
        *,
        media:image_media_id (
          media_id,
          file_path,
          caption,
          media_type
        )
      `)
      .order('order_index', { ascending: true })
      .range(from, to)

    if (active !== undefined) {
      dataQuery = dataQuery.eq('active', active === 'true')
    }

    const { data, error } = await dataQuery

    if (error) {
      console.error('Banner fetch error:', error)
      throw new Error('Failed to fetch banners')
    }

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  })

  // Create new banner
  .post('/', async ({ body, user }) => {
    // Guard clause for TypeScript
    if (!user) {
      throw new Error('Unauthorized: User not found')
    }

    const validated = CreateBannerSchema.parse(body)

    // Verify that image_media_id exists
    const { data: mediaExists } = await authenticatedSupabase
      .from('media')
      .select('media_id')
      .eq('media_id', validated.image_media_id)
      .single()

    if (!mediaExists) {
      throwValidationError('Invalid image_media_id: Media not found')
    }

    // Create banner
    const { data, error } = await authenticatedSupabase
      .from('banners')
      .insert({
        title: validated.title,
        description: validated.description,
        image_media_id: validated.image_media_id,
        link_url: validated.link_url,
        order_index: validated.order_index,
        active: validated.active,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select(`
        *,
        media:image_media_id (
          media_id,
          file_path,
          caption,
          media_type
        )
      `)
      .single()

    if (error || !data) {
      console.error('Banner creation error:', error)
      throw new Error('Failed to create banner')
    }

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'CREATE',
      'banner',
      data.banner_id,
      {
        created_by: user.userId,
        title: validated.title,
        image_media_id: validated.image_media_id
      }
    )

    return successResponse(data, 'Banner created successfully')
  }, {
    body: t.Object({
      title: t.Nullable(t.String({ maxLength: 255 })),
      description: t.Nullable(t.String()),
      image_media_id: t.Number(),
      link_url: t.Nullable(t.String({ maxLength: 255 })),
      order_index: t.Number({ default: 0 }),
      active: t.Boolean({ default: true })
    })
  })

  // Update banner
  .patch('/:id', async ({ params, body, user }) => {
    // Guard clause for TypeScript
    if (!user) {
      throw new Error('Unauthorized: User not found')
    }

    const bannerId = parseInt(params.id)
    const validated = UpdateBannerSchema.parse(body)

    // Check if banner exists
    const { data: currentBanner, error: fetchError } = await authenticatedSupabase
      .from('banners')
      .select('*')
      .eq('banner_id', bannerId)
      .single()

    if (fetchError || !currentBanner) {
      throwNotFoundError('Banner')
    }

    // If image_media_id is being updated, verify it exists
    if (validated.image_media_id !== undefined) {
      const { data: mediaExists } = await authenticatedSupabase
        .from('media')
        .select('media_id')
        .eq('media_id', validated.image_media_id)
        .single()

      if (!mediaExists) {
        throwValidationError('Invalid image_media_id: Media not found')
      }
    }

    // Build update object
    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString()
    }
    if (validated.title !== undefined) updateData.title = validated.title
    if (validated.description !== undefined) updateData.description = validated.description
    // FIX: Using undefined check instead of truthy check
    if (validated.image_media_id !== undefined) updateData.image_media_id = validated.image_media_id
    if (validated.link_url !== undefined) updateData.link_url = validated.link_url
    if (validated.order_index !== undefined) updateData.order_index = validated.order_index
    if (validated.active !== undefined) updateData.active = validated.active

    // Update banner WITH MEDIA JOIN
    const { data, error } = await authenticatedSupabase
      .from('banners')
      .update(updateData)
      .eq('banner_id', bannerId)
      .select(`
        *,
        media:image_media_id (
          media_id,
          file_path,
          caption,
          media_type
        )
      `)
      .single()

    if (error || !data) {
      console.error('Banner update error:', error)
      throw new Error('Failed to update banner')
    }

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'UPDATE',
      'banner',
      bannerId,
      {
        updated_by: user.userId,
        changes: validated
      }
    )

    return successResponse(data, 'Banner updated successfully')
  }, {
    params: t.Object({
      id: t.String()
    }),
    body: t.Object({
      title: t.Optional(t.Nullable(t.String({ maxLength: 255 }))),
      description: t.Optional(t.Nullable(t.String())),
      image_media_id: t.Optional(t.Number()),
      link_url: t.Optional(t.Nullable(t.String({ maxLength: 255 }))),
      order_index: t.Optional(t.Number()),
      active: t.Optional(t.Boolean())
    })
  })

  // Delete banner
  .delete('/:id', async ({ params, user }) => {
    // Guard clause for TypeScript
    if (!user) {
      throw new Error('Unauthorized: User not found')
    }

    const bannerId = parseInt(params.id)

    const { data: existingBanner, error: fetchError } = await authenticatedSupabase
      .from('banners')
      .select('banner_id, title, image_media_id')
      .eq('banner_id', bannerId)
      .single()

    if (fetchError || !existingBanner) {
      throwNotFoundError('Banner')
    }

    // ✅ FIX 1: Delete banner record first
    const { error: deleteBannerError } = await authenticatedSupabase
      .from('banners')
      .delete()
      .eq('banner_id', bannerId)

    if (deleteBannerError) {
      throw new Error('Failed to delete banner record')
    }

  // ✅ FIX 2: Clean up media only after banner is confirmed deleted
  // Use '!' to tell TypeScript existingBanner is not null
  if (existingBanner!.image_media_id) { 
    const { data: media } = await authenticatedSupabase
      .from('media')
      .select('file_path')
      .eq('media_id', existingBanner!.image_media_id) // Add '!' here too
      .single()

    if (media?.file_path) {
      try {
        const url = new URL(media.file_path)
        const pathToDelete = decodeURIComponent(url.pathname.substring(url.pathname.indexOf('media/')))

        if (pathToDelete) {
          await authenticatedSupabase.storage.from('media').remove([pathToDelete])
        }
      } catch (e) {
        console.error('Could not parse URL or delete from storage:', e)
      }

      await authenticatedSupabase
        .from('media')
        .delete()
        .eq('media_id', existingBanner!.image_media_id) // Add '!' here too
    }
  }

  // Log audit action
  await auditHelpers.logUserAction(
    user.userId,
    'DELETE',
    'banner',
    bannerId,
    {
      deleted_by: user.userId,
      title: existingBanner!.title // Add '!' here too
    }
  )

  return successResponse(null, 'Banner deleted successfully')
}, {
  params: t.Object({
    id: t.String()
  })
})