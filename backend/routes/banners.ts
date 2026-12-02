// backend/routes/banners.ts
import { Elysia, t } from 'elysia'

import { supabase } from '@/lib/supabase/client'
import { authenticatedSupabase } from '@/backend/config/database'
import { authMiddleware, requirePermission } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import {
  CreateBannerSchema,
  UpdateBannerSchema,
} from '@/backend/schemas/banners'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

const MEDIA_BUCKET = 'media'

/**
 * Extracts the storage object key (e.g. "banners/ab12cd34/summer-sale.webp")
 * from a Supabase public URL such as
 * https://<ref>.supabase.co/storage/v1/object/public/media/banners/ab12cd34/summer-sale.webp
 *
 * The key must NOT include the bucket name, because it is passed to
 * storage.from(bucket).remove([...]). Returns null if the URL isn't a public
 * URL for the given bucket.
 */
function getStorageKeyFromPublicUrl(fileUrl: string, bucket: string): string | null {
  try {
    const { pathname } = new URL(fileUrl)
    const marker = `/object/public/${bucket}/`
    const idx = pathname.indexOf(marker)
    if (idx === -1) return null

    const key = decodeURIComponent(pathname.slice(idx + marker.length))
    return key || null
  } catch {
    return null
  }
}

export const bannerRoutes = new Elysia({ prefix: '/banners' })
  .use(errorHandler)

  // Public routes - Get active banners only WITH MEDIA
  .get('/', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 10

    const { count, error: countError } = await supabase
      .from('banners')
      .select('*', { count: 'exact', head: true })
      .eq('active', true)

    if (countError) {
      throw new Error('Failed to fetch banner count')
    }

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
  .use(requirePermission('banners'))

  // Get all banners (including inactive) WITH MEDIA - for admin/publisher
  .get('/manage', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 100
    const active = query.active as string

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
    if (!user) {
      throw new Error('Unauthorized: User not found')
    }

    const validated = CreateBannerSchema.parse(body)

    // Verify that image_media_id exists and fetch its file_path
    const { data: mediaData } = await authenticatedSupabase
      .from('media')
      .select('media_id, file_path')
      .eq('media_id', validated.image_media_id)
      .single()

    if (!mediaData) {
      throwValidationError('Invalid image_media_id: Media not found')
    }

    const { data, error } = await authenticatedSupabase
      .from('banners')
      .insert({
        title: validated.title,
        description: validated.description,
        image_media_id: validated.image_media_id,
        file_path: mediaData!.file_path,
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
    if (!user) {
      throw new Error('Unauthorized: User not found')
    }

    const bannerId = parseInt(params.id)
    const validated = UpdateBannerSchema.parse(body)

    const { data: currentBanner, error: fetchError } = await authenticatedSupabase
      .from('banners')
      .select('*')
      .eq('banner_id', bannerId)
      .single()

    if (fetchError || !currentBanner) {
      throwNotFoundError('Banner')
    }

    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString()
    }

    if (validated.title !== undefined) updateData.title = validated.title
    if (validated.description !== undefined) updateData.description = validated.description
    if (validated.link_url !== undefined) updateData.link_url = validated.link_url
    if (validated.order_index !== undefined) updateData.order_index = validated.order_index
    if (validated.active !== undefined) updateData.active = validated.active

    // If image_media_id is being updated, verify it exists and sync file_path
    if (validated.image_media_id !== undefined) {
      const { data: mediaData } = await authenticatedSupabase
        .from('media')
        .select('media_id, file_path')
        .eq('media_id', validated.image_media_id)
        .single()

      if (!mediaData) {
        throwValidationError('Invalid image_media_id: Media not found')
      }

      updateData.image_media_id = validated.image_media_id
      updateData.file_path = mediaData!.file_path
    }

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

    const { error: deleteBannerError } = await authenticatedSupabase
      .from('banners')
      .delete()
      .eq('banner_id', bannerId)

    if (deleteBannerError) {
      throw new Error('Failed to delete banner record')
    }

    if (existingBanner!.image_media_id) {
      const { data: media } = await authenticatedSupabase
        .from('media')
        .select('file_path')
        .eq('media_id', existingBanner!.image_media_id)
        .single()

      if (media?.file_path) {
        const storageKey = getStorageKeyFromPublicUrl(media.file_path, MEDIA_BUCKET)

        if (storageKey) {
          const { error: removeError } = await authenticatedSupabase.storage
            .from(MEDIA_BUCKET)
            .remove([storageKey])

          if (removeError) {
            console.error('Failed to remove banner image from storage:', storageKey, removeError)
          }
        } else {
          console.error('Could not derive storage key from file_path:', media.file_path)
        }

        await authenticatedSupabase
          .from('media')
          .delete()
          .eq('media_id', existingBanner!.image_media_id)
      }
    }

    await auditHelpers.logUserAction(
      user.userId,
      'DELETE',
      'banner',
      bannerId,
      {
        deleted_by: user.userId,
        title: existingBanner!.title
      }
    )

    return successResponse(null, 'Banner deleted successfully')
  }, {
    params: t.Object({
      id: t.String()
    })
  })