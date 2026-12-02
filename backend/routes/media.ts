import { Elysia, t } from 'elysia'

// Public (anon) client: read-only routes below
import { supabase } from '@/lib/supabase/client'

// Server-only service-role client: used for the write route
import { authenticatedSupabase } from '@/backend/config/database'

import { authMiddleware, assertUser } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import {
  errorHandler,
  throwValidationError,
  throwNotFoundError,
  throwAuthorizationError
} from '@/backend/middleware/error'
import { CreateMediaSchema } from '@/backend/schemas/media'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

// The admin UI only creates media rows (BannerSection, NewsSection) after an
// upload. Update and delete routes were unused and have been removed; articles
// and banners clean up their own media. Writes are limited to the sections
// that actually use them.
const MEDIA_WRITE_SECTIONS = ['news', 'banners'] as const

const MAX_LIMIT = 100

export const mediaRoutes = new Elysia({ prefix: '/media' })
  .use(errorHandler)

  // ── Public reads ────────────────────────────────────────────────────────────

  .get('/', async ({ query }) => {
    const page  = Math.max(parseInt(query.page as string) || 1, 1)
    const limit = Math.min(Math.max(parseInt(query.limit as string) || 10, 1), MAX_LIMIT)

    const mediaType        = query.media_type        as string | undefined
    const relatedArticleId = query.related_article_id as string | undefined
    const relatedEventId   = query.related_event_id   as string | undefined
    const relatedBannerId  = query.related_banner_id  as string | undefined

    const articleId = relatedArticleId ? parseInt(relatedArticleId) : undefined
    const eventId   = relatedEventId   ? parseInt(relatedEventId)   : undefined
    const bannerId  = relatedBannerId  ? parseInt(relatedBannerId)  : undefined

    if ([articleId, eventId, bannerId].some((v) => v !== undefined && Number.isNaN(v))) {
      throwValidationError('Related ids must be numbers')
    }

    let countQuery = supabase.from('media').select('*', { count: 'exact', head: true })
    if (mediaType)               countQuery = countQuery.eq('media_type',         mediaType)
    if (articleId !== undefined) countQuery = countQuery.eq('related_article_id', articleId)
    if (eventId   !== undefined) countQuery = countQuery.eq('related_event_id',   eventId)
    if (bannerId  !== undefined) countQuery = countQuery.eq('related_banner_id',  bannerId)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch media count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = supabase.from('media').select('*').order('order_index', { ascending: true }).range(from, to)
    if (mediaType)               dataQuery = dataQuery.eq('media_type',         mediaType)
    if (articleId !== undefined) dataQuery = dataQuery.eq('related_article_id', articleId)
    if (eventId   !== undefined) dataQuery = dataQuery.eq('related_event_id',   eventId)
    if (bannerId  !== undefined) dataQuery = dataQuery.eq('related_banner_id',  bannerId)

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch media')

    return formatPaginationResponse({ data: (data || []) as unknown[], page, limit, total: count || 0 })
  })

  .get('/:id', async ({ params }) => {
    const mediaId = parseInt(params.id)
    if (Number.isNaN(mediaId)) throwValidationError('Invalid media id')

    const { data, error } = await supabase.from('media').select('*').eq('media_id', mediaId).single()
    if (error || !data) throwNotFoundError('Media')
    return successResponse(data)
  }, {
    params: t.Object({ id: t.String() })
  })

  // ── Protected write ─────────────────────────────────────────────────────────

  .use(authMiddleware)

  .post('/', async ({ body, user }) => {
    assertUser(user)

    // Only users who manage news or banners may register media rows.
    const permissions = user.permissions ?? []
    if (!MEDIA_WRITE_SECTIONS.some((section) => permissions.includes(section))) {
      throwAuthorizationError('You need the News or Banners permission to add media')
    }

    const parsed = CreateMediaSchema.safeParse(body)
    if (!parsed.success) throwValidationError('Invalid media data', parsed.error.issues)
    const validated = parsed.data!

    const now = new Date().toISOString()

    const { data, error } = await authenticatedSupabase
      .from('media')
      .insert({
        file_path:           validated.file_path,
        media_type:          validated.media_type,
        caption:             validated.caption,
        uploaded_by:         user.userId,
        related_article_id:  validated.related_article_id,
        related_event_id:    validated.related_event_id,
        related_banner_id:   validated.related_banner_id,
        related_official_id: validated.related_official_id,
        related_seal_id:     validated.related_seal_id,
        order_index:         validated.order_index,
        created_at:          now,
        updated_at:          now
      })
      .select('*')
      .single()

    if (error || !data) throw new Error('Failed to create media')

    await auditHelpers.logFileUpload(user.userId, validated.media_type, validated.file_path, data.media_id)
    await auditHelpers.logUserAction(user.userId, 'CREATE', 'media', data.media_id, {
      created_by: user.userId,
      media_type: validated.media_type,
      file_path:  validated.file_path
    })

    return successResponse(data, 'Media created successfully')
  }, {
    body: t.Object({
      file_path:           t.Optional(t.String()),
      media_type:          t.Union([t.Literal('image'), t.Literal('video'), t.Literal('audio')]),
      caption:             t.Optional(t.Nullable(t.String())),
      related_article_id:  t.Optional(t.Nullable(t.Number())),
      related_event_id:    t.Optional(t.Nullable(t.Number())),
      related_banner_id:   t.Optional(t.Nullable(t.Number())),
      related_official_id: t.Optional(t.Nullable(t.Number())),
      related_seal_id:     t.Optional(t.Nullable(t.Number())),
      order_index:         t.Optional(t.Number({ default: 0 }))
    })
  })
