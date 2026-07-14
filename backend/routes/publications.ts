import { Elysia, t } from 'elysia'

import { supabase } from '@/lib/supabase/client'
import { authenticatedSupabase } from '@/backend/config/database'

import { authMiddleware, requirePermission, requireAdmin, assertUser } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { AppError, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import { CreatePublicationSchema, UpdatePublicationSchema } from '@/backend/schemas/publications'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

const PUBLICATIONS_BUCKET = 'documents'
const PUBLICATIONS_FOLDER = 'publications'

function getPublicUrl(filePath: string): string | null {
  if (!filePath) return null
  const { data } = supabase.storage
    .from(PUBLICATIONS_BUCKET)
    .getPublicUrl(filePath)
  return data?.publicUrl ?? null
}

// Mirrors forms.ts's getFolderForCategory — rebuilds the path server-side so
// the stored file_path always lives under publications/, regardless of what
// the client sends. Keeps it consistent with what /upload/publications
// already produced and prevents a client from pointing file_path elsewhere.
function normalizeFilePath(filePath: string): string {
  const basename = filePath.split('/').pop()!
  return `${PUBLICATIONS_FOLDER}/${basename}`
}

export const publicationRoutes = new Elysia({ prefix: '/publications' })

  // ── Public: List (active only) ─────────────────────────────────────────────

  .get('/', async ({ query }) => {
    const page   = parseInt(query.page   as string) || 1
    const limit  = parseInt(query.limit  as string) || 10
    const search = query.search as string | undefined
    const year   = query.year   as string | undefined
    const month  = query.month  as string | undefined

    let countQuery = supabase
      .from('publications')
      .select('*', { count: 'exact', head: true })
      .eq('is_archived', false)

    if (search) countQuery = countQuery.ilike('filename', `%${search}%`)
    if (year && month) {
      const y = parseInt(year), m = parseInt(month)
      countQuery = countQuery
        .gte('created_at', new Date(y, m - 1, 1).toISOString())
        .lt('created_at',  new Date(y, m,     1).toISOString())
    } else if (year) {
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
      .select('publication_id, filename, file_path, uploaded_by, is_archived, archived_at, created_at, updated_at')
      .eq('is_archived', false)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (search) dataQuery = dataQuery.ilike('filename', `%${search}%`)
    if (year && month) {
      const y = parseInt(year), m = parseInt(month)
      dataQuery = dataQuery
        .gte('created_at', new Date(y, m - 1, 1).toISOString())
        .lt('created_at',  new Date(y, m,     1).toISOString())
    } else if (year) {
      dataQuery = dataQuery
        .gte('created_at', `${year}-01-01T00:00:00.000Z`)
        .lt('created_at',  `${parseInt(year) + 1}-01-01T00:00:00.000Z`)
    }

    let { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch publications')

    // Month-only filter: Supabase JS v2 lacks extract(), so filter post-fetch
    if (!year && month) {
      const m = parseInt(month)
      data = (data || []).filter(p => new Date(p.created_at).getMonth() + 1 === m)
    }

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

  // ── Public: Single ──────────────────────────────────────────────────────────

  .get('/:id', async ({ params }) => {
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid publication ID')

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

  // ── Auth + permission gate (applies to all routes below) ───────────────────
  // Note: /archives is a static path, so Elysia's router matches it ahead of
  // the dynamic /:id above regardless of declaration order — no shadowing.

  .use(authMiddleware)
  .use(requirePermission('publications'))

  .get('/archives', async ({ query, user }) => {
    assertUser(user)
    const page   = parseInt(query.page   as string) || 1
    const limit  = parseInt(query.limit  as string) || 10
    const search = query.search as string | undefined
    const year   = query.year   as string | undefined
    const month  = query.month  as string | undefined

    let countQuery = authenticatedSupabase
      .from('publications')
      .select('*', { count: 'exact', head: true })
      .eq('is_archived', true)

    if (search) countQuery = countQuery.ilike('filename', `%${search}%`)
    if (year && month) {
      const y = parseInt(year), m = parseInt(month)
      countQuery = countQuery
        .gte('created_at', new Date(y, m - 1, 1).toISOString())
        .lt('created_at',  new Date(y, m,     1).toISOString())
    } else if (year) {
      countQuery = countQuery
        .gte('created_at', `${year}-01-01T00:00:00.000Z`)
        .lt('created_at',  `${parseInt(year) + 1}-01-01T00:00:00.000Z`)
    }

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch archived publication count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('publications')
      .select('publication_id, filename, file_path, uploaded_by, is_archived, archived_at, created_at, updated_at')
      .eq('is_archived', true)
      .order('archived_at', { ascending: false })
      .range(from, to)

    if (search) dataQuery = dataQuery.ilike('filename', `%${search}%`)
    if (year && month) {
      const y = parseInt(year), m = parseInt(month)
      dataQuery = dataQuery
        .gte('created_at', new Date(y, m - 1, 1).toISOString())
        .lt('created_at',  new Date(y, m,     1).toISOString())
    } else if (year) {
      dataQuery = dataQuery
        .gte('created_at', `${year}-01-01T00:00:00.000Z`)
        .lt('created_at',  `${parseInt(year) + 1}-01-01T00:00:00.000Z`)
    }

    let { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch archived publications')

    if (!year && month) {
      const m = parseInt(month)
      data = (data || []).filter(p => new Date(p.created_at).getMonth() + 1 === m)
    }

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

  // ── Create ──────────────────────────────────────────────────────────────────

  .post('/', async ({ body, user }) => {
    assertUser(user)
    const validated = CreatePublicationSchema.parse(body)

    const filePath = normalizeFilePath(validated.file_path)

    const { data, error } = await authenticatedSupabase
      .from('publications')
      .insert({
        filename:    validated.filename,
        file_path:   filePath,
        uploaded_by: user.userId,
        is_archived: false,
        created_at:  new Date().toISOString(),
        updated_at:  new Date().toISOString(),
      })
      .select('*')
      .single()

    if (error || !data) {
      console.error('Publications insert error:', error)
      throw new Error('Failed to create publication')
    }

    await auditHelpers.logFileUpload(user.userId, 'pdf', filePath, data.publication_id)
    await auditHelpers.logUserAction(user.userId, 'CREATE', 'publication', data.publication_id, {
      created_by: user.userId,
      filename:   validated.filename,
    })

    return successResponse(
      { ...data, pdf_url: getPublicUrl(data.file_path) },
      'Publication created successfully',
    )
  }, {
    body: t.Object({
      filename:  t.String({ minLength: 1, maxLength: 255 }),
      file_path: t.String({ minLength: 1, maxLength: 500 }),
    })
  })

  // ── Update ──────────────────────────────────────────────────────────────────

  .patch('/:id', async ({ params, body, user }) => {
    assertUser(user)
    const id        = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid publication ID')
    const validated = UpdatePublicationSchema.parse(body)

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('publications')
      .select('*')
      .eq('publication_id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Publication')

    const newFilePath = validated.file_path ? normalizeFilePath(validated.file_path) : undefined

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (validated.filename) updateData.filename  = validated.filename
    if (newFilePath)        updateData.file_path = newFilePath

    const { data, error } = await authenticatedSupabase
      .from('publications')
      .update(updateData)
      .eq('publication_id', id)
      .select('*')
      .single()

    if (error || !data) throw new Error('Failed to update publication')

    if (newFilePath && newFilePath !== existing!.file_path) {
      await authenticatedSupabase.storage.from(PUBLICATIONS_BUCKET).remove([existing!.file_path])
      await auditHelpers.logFileUpload(user.userId, 'pdf', newFilePath, id)
      await auditHelpers.logFileDelete(user.userId, 'pdf', existing!.file_path, id)
    }

    await auditHelpers.logUserAction(user.userId, 'UPDATE', 'publication', id, {
      updated_by: user.userId,
      changes:    validated,
    })

    return successResponse(
      { ...data, pdf_url: getPublicUrl(data.file_path) },
      'Publication updated successfully',
    )
  }, {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      filename:  t.Optional(t.String({ minLength: 1, maxLength: 255 })),
      file_path: t.Optional(t.String({ minLength: 1, maxLength: 500 })),
    })
  })

  // ── Archive (soft delete) ────────────────────────────────────────────────
  // Note: bulk delete has been removed — it was unused in the UI. Deleting a
  // publication now archives it (file kept in storage) instead of a hard delete.

  .delete('/:id', async ({ params, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid publication ID')

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('publications')
      .select('publication_id, filename, file_path, is_archived')
      .eq('publication_id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Publication')

    if (existing!.is_archived) throwValidationError('Publication is already archived')

    const now = new Date().toISOString()
    const { data, error } = await authenticatedSupabase
      .from('publications')
      .update({ is_archived: true, archived_at: now, updated_at: now })
      .eq('publication_id', id)
      .select('*')
      .single()

    if (error) throw new Error('Failed to archive publication')

    await auditHelpers.logUserAction(user.userId, 'ARCHIVE', 'publication', id, {
      archived_by: user.userId,
      filename:    existing!.filename,
    })

    return successResponse(
      { ...data, pdf_url: getPublicUrl(data!.file_path) },
      'Publication archived successfully',
    )
  }, {
    params: t.Object({ id: t.String() })
  })

  // ── Restore from archives ────────────────────────────────────────────────

  .patch('/:id/restore', async ({ params, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid publication ID')

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('publications')
      .select('publication_id, filename, is_archived')
      .eq('publication_id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Publication')

    if (!existing!.is_archived) throwValidationError('Publication is not archived')

    const { data, error } = await authenticatedSupabase
      .from('publications')
      .update({ is_archived: false, archived_at: null, updated_at: new Date().toISOString() })
      .eq('publication_id', id)
      .select('*')
      .single()

    if (error) throw new Error('Failed to restore publication')

    await auditHelpers.logUserAction(user.userId, 'RESTORE', 'publication', id, {
      restored_by: user.userId,
      filename:    existing!.filename,
    })

    return successResponse(
      { ...data, pdf_url: getPublicUrl(data!.file_path) },
      'Publication restored successfully',
    )
  }, {
    params: t.Object({ id: t.String() })
  })