import { Elysia, t } from 'elysia'
import { authenticatedSupabase, supabase } from '@/backend/config/database'
import { authMiddleware, requireAdmin, requireAdminOrPublisher } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import { CreatePublicationSchema, UpdatePublicationSchema } from '@/backend/schemas/publications'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

/**
 * Retrieves a public URL for the given file path from the 'vacancies' bucket.
 * Ensure the bucket is set to 'Public' in the Supabase Dashboard.
 */
function getPublicUrl(filePath: string): string | null {
  if (!filePath) return null
  const { data } = authenticatedSupabase.storage
    .from('vacancies')
    .getPublicUrl(filePath)
  return data?.publicUrl ?? null
}

export const publicationRoutes = new Elysia({ prefix: '/publications' })

  // ─── List Publications ─────────────────────────────────────────────────────
  .get('/', async ({ query }) => {
    const page   = parseInt(query.page   as string) || 1
    const limit  = parseInt(query.limit  as string) || 10
    const search = query.search as string | undefined
    const year   = query.year   as string | undefined

    let countQuery = supabase
      .from('publications')
      .select('*', { count: 'exact', head: true })

    if (search) countQuery = countQuery.ilike('title', `%${search}%`)
    if (year) {
      countQuery = countQuery
        .gte('created_at', `${year}-01-01T00:00:00.000Z`)
        .lt('created_at',  `${parseInt(year) + 1}-01-01T00:00:00.000Z`)
    }

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch publication count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = supabase
      .from('publications')
      .select('publication_id, title, file_path, uploaded_by, created_at, updated_at')
      .order('created_at', { ascending: false })
      .range(from, to)

    if (search) dataQuery = dataQuery.ilike('title', `%${search}%`)
    if (year) {
      dataQuery = dataQuery
        .gte('created_at', `${year}-01-01T00:00:00.000Z`)
        .lt('created_at',  `${parseInt(year) + 1}-01-01T00:00:00.000Z`)
    }

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch publications')

    const enriched = (data || []).map(pub => ({
      ...pub,
      pdf_url: getPublicUrl(pub.file_path),
    }))

    return formatPaginationResponse({
      data:  enriched as unknown[],
      page,
      limit,
      total: count || 0,
    })
  })

  // ─── Get Single Publication ────────────────────────────────────────────────
  .get('/:id', async ({ params }) => {
    const id = parseInt(params.id)

    const { data, error } = await supabase
      .from('publications')
      .select('*')
      .eq('publication_id', id)
      .single()

    if (error || !data) throwNotFoundError('Publication')

    return successResponse({ ...data, pdf_url: getPublicUrl(data!.file_path) })
  }, {
    params: t.Object({ id: t.String() })
  })

  .use(authMiddleware)

  // ─── Create Publication ────────────────────────────────────────────────────
  .post('/', async ({ body, user }) => {
    const validated = CreatePublicationSchema.parse(body)

    const { data, error } = await authenticatedSupabase
      .from('publications')
      .insert({
        title:       validated.title,
        file_path:   validated.file_path,
        uploaded_by: user.userId,
        created_at:  new Date().toISOString(),
        updated_at:  new Date().toISOString(),
      })
      .select('*')
      .single()

    if (error || !data) {
      console.error('Publications insert error:', error)
      throw new Error('Failed to create publication')
    }

    await auditHelpers.logFileUpload(user.userId, 'pdf', validated.file_path, data.publication_id)
    await auditHelpers.logUserAction(user.userId, 'CREATE', 'publication', data.publication_id, {
      created_by: user.userId,
      title:      validated.title,
    })

    return successResponse({ ...data, pdf_url: getPublicUrl(data.file_path) }, 'Publication created successfully')
  }, {
    body: t.Object({
      title:     t.String({ minLength: 1, maxLength: 255 }),
      file_path: t.String({ minLength: 1, maxLength: 500 }),
    })
  })

  // ─── Update Publication ────────────────────────────────────────────────────
  .patch('/:id', async ({ params, body, user }) => {
    const id        = parseInt(params.id)
    const validated = UpdatePublicationSchema.parse(body)

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('publications')
      .select('*')
      .eq('publication_id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Publication')

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (validated.title)     updateData.title     = validated.title
    if (validated.file_path) updateData.file_path = validated.file_path

    // 1. Update Database first to ensure data integrity
    const { data, error } = await authenticatedSupabase
      .from('publications')
      .update(updateData)
      .eq('publication_id', id)
      .select('*')
      .single()

    if (error || !data) throw new Error('Failed to update publication')

    // 2. Storage management & Auditing: Only remove old file if the path has changed
    if (validated.file_path && validated.file_path !== existing!.file_path) {
      // Remove old file
      await authenticatedSupabase.storage
        .from('vacancies')
        .remove([existing!.file_path])

      // Audit both actions
      await auditHelpers.logFileUpload(user.userId, 'pdf', validated.file_path, id)
      await auditHelpers.logFileDelete(user.userId, 'pdf', existing!.file_path, id)
    }

    await auditHelpers.logUserAction(user.userId, 'UPDATE', 'publication', id, {
      updated_by: user.userId,
      changes:    validated,
    })

    return successResponse({ ...data, pdf_url: getPublicUrl(data.file_path) }, 'Publication updated successfully')
  }, {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      title:     t.Optional(t.String({ minLength: 1, maxLength: 255 })),
      file_path: t.Optional(t.String({ minLength: 1, maxLength: 500 })),
    })
  })

  .use(requireAdminOrPublisher())

  // ─── Delete Single Publication ─────────────────────────────────────────────
  .delete('/:id', async ({ params, user }) => {
    const id = parseInt(params.id)

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('publications')
      .select('publication_id, title, file_path')
      .eq('publication_id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Publication')

    // Remove from storage
    await authenticatedSupabase.storage
      .from('vacancies')
      .remove([existing!.file_path])

    // Delete from database
    const { error } = await authenticatedSupabase
      .from('publications')
      .delete()
      .eq('publication_id', id)

    if (error) throw new Error('Failed to delete publication')

    await auditHelpers.logFileDelete(user.userId, 'pdf', existing!.file_path, existing!.publication_id)
    await auditHelpers.logUserAction(user.userId, 'DELETE', 'publication', id, {
      deleted_by: user.userId,
      title:      existing!.title,
      file_path:  existing!.file_path,
    })

    return successResponse(null, 'Publication deleted successfully')
  }, {
    params: t.Object({ id: t.String() })
  })

  .use(requireAdmin())

  // ─── Bulk Delete Publications ──────────────────────────────────────────────
  .delete('/bulk', async ({ body, user }) => {
    const { publication_ids } = body as { publication_ids: number[] }

    if (!Array.isArray(publication_ids) || publication_ids.length === 0) {
      throwValidationError('publication_ids must be a non-empty array')
    }

    // Fetch records first to get file paths for storage cleanup and auditing
    const { data: records } = await authenticatedSupabase
      .from('publications')
      .select('publication_id, file_path')
      .in('publication_id', publication_ids)

    if (records && records.length > 0) {
      // Cleanup storage
      await authenticatedSupabase.storage
        .from('vacancies')
        .remove(records.map(r => r.file_path))

      // Audit each file deletion individually
      await Promise.all(
        records.map((r) =>
          auditHelpers.logFileDelete(user.userId, 'pdf', r.file_path, r.publication_id)
        )
      )
    }

    // Delete from database
    const { error } = await authenticatedSupabase
      .from('publications')
      .delete()
      .in('publication_id', publication_ids)

    if (error) throw new Error('Failed to bulk delete publications')

    await auditHelpers.logUserAction(user.userId, 'BULK_DELETE', 'publication', undefined, {
      deleted_by:      user.userId,
      publication_ids,
      count:           publication_ids.length,
    })

    return successResponse(null, `Successfully deleted ${publication_ids.length} publications`)
  }, {
    body: t.Object({
      publication_ids: t.Array(t.Number())
    })
  })