import { Elysia, t } from 'elysia'
import { authenticatedSupabase, supabase } from '@/backend/config/database'
import { authMiddleware, requireAdmin, requireAdminOrPublisher } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import { 
  CreateEventSchema, 
  UpdateEventSchema,
} from '@/backend/schemas/events'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

export const eventRoutes = new Elysia({ prefix: '/events' })
  .use(errorHandler)

  // Public routes - Get all events
  .get('/', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 10
    const search = query.search as string
    const fromDate = query.from_date as string
    const toDate = query.to_date as string
    const upcoming = query.upcoming as string

    // Build count query
    let countQuery = supabase
      .from('events')
      .select('*', { count: 'exact', head: true })

    if (search) {
      countQuery = countQuery.or(`title.ilike.%${search}%,description.ilike.%${search}%,location.ilike.%${search}%`)
    }
    if (fromDate) countQuery = countQuery.gte('start_datetime', fromDate)
    if (toDate) countQuery = countQuery.lte('end_datetime', toDate)
    if (upcoming === 'true') {
      countQuery = countQuery.gte('start_datetime', new Date().toISOString())
    }

    const { count, error: countError } = await countQuery

    if (countError) {
      throw new Error('Failed to fetch event count')
    }

    // Build data query
    const from = (page - 1) * limit
    const to = page * limit - 1

    let dataQuery = supabase
      .from('events')
      .select('*')

    if (search) {
      dataQuery = dataQuery.or(`title.ilike.%${search}%,description.ilike.%${search}%,location.ilike.%${search}%`)
    }
    if (fromDate) dataQuery = dataQuery.gte('start_datetime', fromDate)
    if (toDate) dataQuery = dataQuery.lte('end_datetime', toDate)
    if (upcoming === 'true') {
      dataQuery = dataQuery.gte('start_datetime', new Date().toISOString())
    }

    const { data, error } = await dataQuery
      .order('start_datetime', { ascending: upcoming === 'true' })
      .range(from, to)

    if (error) {
      throw new Error('Failed to fetch events')
    }

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  })

  // Public route - Get upcoming events
  .get('/upcoming', async ({ query }) => {
    const limit = parseInt(query.limit as string) || 5

    const { data, error } = await supabase
      .from('events')
      .select('*')
      .gte('start_datetime', new Date().toISOString())
      .order('start_datetime', { ascending: true })
      .limit(limit)

    if (error) {
      throw new Error('Failed to fetch upcoming events')
    }

    return successResponse(data || [])
  })

  // Public route - Get past events
  .get('/past', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 10

    // Get total count
    const { count, error: countError } = await supabase
      .from('events')
      .select('*', { count: 'exact', head: true })
      .lt('end_datetime', new Date().toISOString())

    if (countError) {
      throw new Error('Failed to fetch past event count')
    }

    // Get paginated data
    const from = (page - 1) * limit
    const to = page * limit - 1

    const { data, error } = await supabase
      .from('events')
      .select('*')
      .lt('end_datetime', new Date().toISOString())
      .order('start_datetime', { ascending: false })
      .range(from, to)

    if (error) {
      throw new Error('Failed to fetch past events')
    }

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  })

  // Public route - Get single event by ID
  .get('/:id', async ({ params }) => {
    const eventId = parseInt(params.id)

    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('event_id', eventId)
      .single()

    if (error || !data) {
      throwNotFoundError('Event')
    }

    return successResponse(data)
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Public route - Get event by slug
  .get('/slug/:slug', async ({ params }) => {
    const { slug } = params

    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('slug', slug)
      .single()

    if (error || !data) {
      throwNotFoundError('Event')
    }

    return successResponse(data)
  }, {
    params: t.Object({
      slug: t.String()
    })
  })

  // Protected routes - Require authentication
  .use(authMiddleware)
  .use(requireAdminOrPublisher())

  // Create new event
  .post('/', async ({ body, user }) => {
    const validated = CreateEventSchema.parse(body)

    // Validate start_datetime is before end_datetime
    if (new Date(validated.start_datetime) >= new Date(validated.end_datetime)) {
      throwValidationError('start_datetime must be before end_datetime')
    }

    // Check if slug already exists (if provided)
    if (validated.slug) {
      const { data: existingEvents } = await authenticatedSupabase
        .from('events')
        .select('event_id')
        .eq('slug', validated.slug)

      if (existingEvents && existingEvents.length > 0) {
        throwValidationError('Event with this slug already exists')
      }
    }

    // If image_media_id is provided, verify it exists
    if (validated.image_media_id) {
      const { data: mediaExists } = await authenticatedSupabase
        .from('media')
        .select('media_id')
        .eq('media_id', validated.image_media_id)
        .single()

      if (!mediaExists) {
        throwValidationError('Invalid image_media_id: Media not found')
      }
    }

    // Create event
    const { data, error } = await authenticatedSupabase
      .from('events')
      .insert({
        title: validated.title,
        slug: validated.slug,
        description: validated.description,
        start_datetime: new Date(validated.start_datetime).toISOString(),
        end_datetime: new Date(validated.end_datetime).toISOString(),
        location: validated.location,
        image_media_id: validated.image_media_id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select('*')
      .single()

    if (error || !data) {
      throw new Error('Failed to create event')
    }

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'CREATE',
      'event',
      data.event_id,
      {
        created_by: user.userId,
        title: validated.title,
        slug: validated.slug
      }
    )

    return successResponse(data, 'Event created successfully')
  }, {
    body: t.Object({
      title: t.String({ maxLength: 255 }),
      slug: t.Nullable(t.String({ maxLength: 255 })),
      description: t.Nullable(t.String()),
      start_datetime: t.String(),
      end_datetime: t.String(),
      location: t.Nullable(t.String({ maxLength: 255 })),
      image_media_id: t.Nullable(t.Number())
    })
  })

  // Update event
  .patch('/:id', async ({ params, body, user }) => {
    const eventId = parseInt(params.id)
    const validated = UpdateEventSchema.parse(body)

    // Check if event exists
    const { data: currentEvent, error: fetchError } = await authenticatedSupabase
      .from('events')
      .select('*')
      .eq('event_id', eventId)
      .single()

    if (fetchError || !currentEvent) {
      throwNotFoundError('Event')
    }

    // Validate start_datetime is before end_datetime
    const startDatetime = validated.start_datetime 
      ? new Date(validated.start_datetime) 
      : new Date(currentEvent.start_datetime)
    const endDatetime = validated.end_datetime 
      ? new Date(validated.end_datetime) 
      : new Date(currentEvent.end_datetime)

    if (startDatetime >= endDatetime) {
      throwValidationError('start_datetime must be before end_datetime')
    }

    // Check if slug is being changed and if it's already taken
    if (validated.slug && validated.slug !== currentEvent.slug) {
      const { data: existingEvents } = await authenticatedSupabase
        .from('events')
        .select('event_id')
        .eq('slug', validated.slug)

      if (existingEvents && existingEvents.length > 0) {
        throwValidationError('Event with this slug already exists')
      }
    }

    // If image_media_id is being updated, verify it exists
    if (validated.image_media_id) {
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
    if (validated.title) updateData.title = validated.title
    if (validated.slug !== undefined) updateData.slug = validated.slug
    if (validated.description !== undefined) updateData.description = validated.description
    if (validated.start_datetime) updateData.start_datetime = new Date(validated.start_datetime).toISOString()
    if (validated.end_datetime) updateData.end_datetime = new Date(validated.end_datetime).toISOString()
    if (validated.location !== undefined) updateData.location = validated.location
    if (validated.image_media_id !== undefined) updateData.image_media_id = validated.image_media_id

    // Update event
    const { data, error } = await authenticatedSupabase
      .from('events')
      .update(updateData)
      .eq('event_id', eventId)
      .select('*')
      .single()

    if (error || !data) {
      throw new Error('Failed to update event')
    }

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'UPDATE',
      'event',
      eventId,
      {
        updated_by: user.userId,
        changes: validated
      }
    )

    return successResponse(data, 'Event updated successfully')
  }, {
    params: t.Object({
      id: t.String()
    }),
    body: t.Object({
      title: t.Optional(t.String({ maxLength: 255 })),
      slug: t.Optional(t.Nullable(t.String({ maxLength: 255 }))),
      description: t.Optional(t.Nullable(t.String())),
      start_datetime: t.Optional(t.String()),
      end_datetime: t.Optional(t.String()),
      location: t.Optional(t.Nullable(t.String({ maxLength: 255 }))),
      image_media_id: t.Optional(t.Nullable(t.Number()))
    })
  })

  // Delete event - admin only
  .use(requireAdmin())
  .delete('/:id', async ({ params, user }) => {
    const eventId = parseInt(params.id)

    // Check if event exists
    const { data: existingEvent, error: fetchError } = await authenticatedSupabase
      .from('events')
      .select('event_id, title, slug')
      .eq('event_id', eventId)
      .single()

    if (fetchError || !existingEvent) {
      throwNotFoundError('Event')
    }

    // Hard delete
    const { error } = await authenticatedSupabase
      .from('events')
      .delete()
      .eq('event_id', eventId)

    if (error) {
      throw new Error('Failed to delete event')
    }

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'DELETE',
      'event',
      eventId,
      {
        deleted_by: user.userId,
        title: existingEvent!.title,
        slug: existingEvent!.slug
      }
    )

    return successResponse(null, 'Event deleted successfully')
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Bulk delete events - admin only
  .delete('/bulk', async ({ body, user }) => {
    const { event_ids } = body as { event_ids: number[] }

    if (!event_ids || !Array.isArray(event_ids) || event_ids.length === 0) {
      throwValidationError('event_ids must be a non-empty array')
    }

    // Delete events
    const { error } = await authenticatedSupabase
      .from('events')
      .delete()
      .in('event_id', event_ids)

    if (error) {
      throw new Error('Failed to bulk delete events')
    }

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'BULK_DELETE',
      'event',
      undefined,
      {
        deleted_by: user.userId,
        event_ids,
        count: event_ids.length
      }
    )

    return successResponse(null, `Successfully deleted ${event_ids.length} events`)
  }, {
    body: t.Object({
      event_ids: t.Array(t.Number())
    })
  })