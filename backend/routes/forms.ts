import { Elysia, t } from 'elysia'
import { supabase } from '@/lib/supabase/client'
import { authenticatedSupabase } from '@/backend/config/database'
import { authMiddleware, requirePermission, assertUser } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import {
  CreateFormDocumentSchema,
  UpdateFormDocumentSchema,
  CATEGORY_FOLDER_MAP,
} from '@/backend/schemas/forms'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

type FormStatus = 'active' | 'repealed'

function getFolderForCategory(categorySlug: string): string {
  return `forms/${CATEGORY_FOLDER_MAP[categorySlug] ?? categorySlug}`
}

function getPublicUrl(filePath: string): string | null {
  if (!filePath) return null
  const { data } = supabase.storage.from('documents').getPublicUrl(filePath)
  return data?.publicUrl ?? null
}

function enrichDocument(doc: Record<string, unknown>) {
  return {
    ...doc,
    year: doc.date_issued
      ? new Date(doc.date_issued as string).getFullYear()
      : null,
    pdf_url: doc.file_url ? getPublicUrl(doc.file_url as string) : null,
  }
}

/**
 * Builds an inclusive [start, end] date range for a given year and
 * optional 1-12 month. Falls back to the whole year if month is absent.
 */
function getMonthYearRange(year: string, month?: string) {
  const y = parseInt(year)
  if (!month) {
    return { from: `${y}-01-01`, to: `${y}-12-31` }
  }
  const m = parseInt(month)
  const from = `${y}-${String(m).padStart(2, '0')}-01`
  const lastDay = new Date(y, m, 0).getDate()
  const to = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return { from, to }
}

export const formsRoutes = new Elysia({ prefix: '/forms' })
  .use(errorHandler)

  // ── Public ────────────────────────────────────────────────────────────────

  .get('/public', async ({ query }) => {
    const page     = parseInt(query.page   as string) || 1
    const limit    = parseInt(query.limit  as string) || 100
    const category = query.category as string | undefined
    const year     = query.year     as string | undefined
    const month    = query.month    as string | undefined
    const search   = query.search   as string | undefined

    let countQuery = supabase
      .from('forms')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active')
      .eq('is_archived', false)

    if (category) countQuery = countQuery.eq('category', category)
    if (year) {
      const { from, to } = getMonthYearRange(year, month)
      countQuery = countQuery.gte('date_issued', from).lte('date_issued', to)
    }
    if (search)   countQuery = countQuery.ilike('title', `%${search}%`)

    const { count, error: countError } = await countQuery
    if (countError) {
      console.error('[DB ERROR] Public Count:', countError.message)
      throw new Error(`Count failed: ${countError.message}`)
    }

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = supabase
      .from('forms')
      .select('id, category, title, date_issued, file_url, status, created_at')
      .eq('status', 'active')
      .eq('is_archived', false)
      .order('date_issued', { ascending: false })
      .range(from, to)

    if (category) dataQuery = dataQuery.eq('category', category)
    if (year) {
      const { from: rangeFrom, to: rangeTo } = getMonthYearRange(year, month)
      dataQuery = dataQuery.gte('date_issued', rangeFrom).lte('date_issued', rangeTo)
    }
    if (search)   dataQuery = dataQuery.ilike('title', `%${search}%`)

    const { data, error } = await dataQuery
    if (error) {
      console.error('[DB ERROR] Public Data:', error.message)
      throw new Error(`Fetch failed: ${error.message}`)
    }

    return formatPaginationResponse({
      data: (data || []).map(enrichDocument) as unknown[],
      page,
      limit,
      total: count || 0,
    })
  })

  // ── Authenticated ─────────────────────────────────────────────────────────

  .use(authMiddleware)
  .use(requirePermission('downloadable-forms'))

  .get('/', async ({ query, user }) => {
    assertUser(user)
    const page     = parseInt(query.page   as string) || 1
    const limit    = parseInt(query.limit  as string) || 10
    const category = query.category as string | undefined
    const status   = query.status   as FormStatus | undefined
    const year     = query.year     as string | undefined
    const month    = query.month    as string | undefined
    const search   = query.search   as string | undefined

    let countQuery = authenticatedSupabase
      .from('forms')
      .select('id', { count: 'exact', head: true })
      .eq('is_archived', false)

    if (category) countQuery = countQuery.eq('category', category)
    if (status)   countQuery = countQuery.eq('status', status)
    if (year) {
      const { from, to } = getMonthYearRange(year, month)
      countQuery = countQuery.gte('date_issued', from).lte('date_issued', to)
    }
    if (search)   countQuery = countQuery.ilike('title', `%${search}%`)

    const { count, error: countError } = await countQuery
    if (countError) {
      console.error('[DB ERROR] Admin Count:', countError.message)
      throw new Error(`Count failed: ${countError.message}`)
    }

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('forms')
      .select('id, category, title, date_issued, file_url, status, is_archived, archived_at, created_at, updated_at')
      .eq('is_archived', false)
      .order('date_issued', { ascending: false })
      .range(from, to)

    if (category) dataQuery = dataQuery.eq('category', category)
    if (status)   dataQuery = dataQuery.eq('status', status)
    if (year) {
      const { from: rangeFrom, to: rangeTo } = getMonthYearRange(year, month)
      dataQuery = dataQuery.gte('date_issued', rangeFrom).lte('date_issued', rangeTo)
    }
    if (search)   dataQuery = dataQuery.ilike('title', `%${search}%`)

    const { data, error } = await dataQuery
    if (error) {
      console.error('[DB ERROR] Admin Data:', error.message)
      throw new Error(`Fetch failed: ${error.message}`)
    }

    return formatPaginationResponse({
      data: (data || []).map(enrichDocument) as unknown[],
      page,
      limit,
      total: count || 0,
    })
  })

  // ── Archives ─────────────────────────────────────────────────────────────

  .get('/archives', async ({ query, user }) => {
    assertUser(user)
    const page     = parseInt(query.page   as string) || 1
    const limit    = parseInt(query.limit  as string) || 10
    const category = query.category as string | undefined
    const year     = query.year     as string | undefined
    const month    = query.month    as string | undefined
    const search   = query.search   as string | undefined

    let countQuery = authenticatedSupabase
      .from('forms')
      .select('id', { count: 'exact', head: true })
      .eq('is_archived', true)

    if (category) countQuery = countQuery.eq('category', category)
    if (year) {
      const { from, to } = getMonthYearRange(year, month)
      countQuery = countQuery.gte('date_issued', from).lte('date_issued', to)
    }
    if (search)   countQuery = countQuery.ilike('title', `%${search}%`)

    const { count, error: countError } = await countQuery
    if (countError) {
      console.error('[DB ERROR] Archives Count:', countError.message)
      throw new Error(`Count failed: ${countError.message}`)
    }

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('forms')
      .select('id, category, title, date_issued, file_url, status, is_archived, archived_at, created_at, updated_at')
      .eq('is_archived', true)
      .order('archived_at', { ascending: false })
      .range(from, to)

    if (category) dataQuery = dataQuery.eq('category', category)
    if (year) {
      const { from: rangeFrom, to: rangeTo } = getMonthYearRange(year, month)
      dataQuery = dataQuery.gte('date_issued', rangeFrom).lte('date_issued', rangeTo)
    }
    if (search)   dataQuery = dataQuery.ilike('title', `%${search}%`)

    const { data, error } = await dataQuery
    if (error) {
      console.error('[DB ERROR] Archives Data:', error.message)
      throw new Error(`Fetch failed: ${error.message}`)
    }

    return formatPaginationResponse({
      data: (data || []).map(enrichDocument) as unknown[],
      page,
      limit,
      total: count || 0,
    })
  })

  .get('/:id', async ({ params, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid document ID')

    const { data, error } = await authenticatedSupabase
      .from('forms')
      .select('id, category, title, date_issued, file_url, status, is_archived, archived_at, created_at, updated_at')
      .eq('id', id)
      .single()

    if (error || !data) {
      if (error) console.error('[DB ERROR] Get ID:', error.message)
      throwNotFoundError('Form document')
    }

    await auditHelpers.logUserAction(user.userId, 'READ', 'forms', id)

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>))
  }, {
    params: t.Object({ id: t.String() })
  })

  .post('/', async ({ body, user }) => {
    assertUser(user)
    const validation = CreateFormDocumentSchema.safeParse(body)
    if (!validation.success) throwValidationError('Invalid form data', validation.error.issues)

    const docData = validation.data!

    if (docData.file_url && docData.category) {
      const folder   = getFolderForCategory(docData.category)
      const basename = docData.file_url.split('/').pop()!
      docData.file_url = `${folder}/${basename}`
    }

    const { data, error } = await authenticatedSupabase
      .from('forms')
      .insert({
        ...docData,
        is_archived: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single()

    if (error) {
      console.error('[DB ERROR] Create:', error.message)
      throw new Error(`Create failed: ${error.message}`)
    }

    await auditHelpers.logUserAction(user.userId, 'CREATE', 'forms', data.id, { document: docData })

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>), 'FORM CREATED SUCCESSFULLY')
  })

  .patch('/:id', async ({ params, body, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid document ID')

    const validation = UpdateFormDocumentSchema.safeParse(body)
    if (!validation.success) throwValidationError('Invalid form data', validation.error.issues)

    const updateData = validation.data!

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('forms')
      .select('id, file_url, category')
      .eq('id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Form document')

    if (updateData.file_url) {
      const slug = updateData.category ?? existing!.category
      if (slug) {
        const folder   = getFolderForCategory(slug)
        const basename = updateData.file_url.split('/').pop()!
        updateData.file_url = `${folder}/${basename}`
      }

      if (existing!.file_url && updateData.file_url !== existing!.file_url) {
        await authenticatedSupabase.storage.from('documents').remove([existing!.file_url])
      }
    }

    const { data, error } = await authenticatedSupabase
      .from('forms')
      .update({ ...updateData, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('[DB ERROR] Update:', error.message)
      throw new Error(`Update failed: ${error.message}`)
    }

    await auditHelpers.logUserAction(user.userId, 'UPDATE', 'forms', id, { changes: updateData })

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>), 'FORM UPDATED SUCCESSFULLY')
  }, {
    params: t.Object({ id: t.String() })
  })

  // ── Archive (soft delete) ────────────────────────────────────────────────

  .delete('/:id', async ({ params, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid document ID')

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('forms')
      .select('id, title, is_archived')
      .eq('id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Form document')

    if (existing!.is_archived) throwValidationError('Document is already archived')

    // Note: the file in storage is intentionally kept — archiving is not deletion.
    const now = new Date().toISOString()
    const { data, error } = await authenticatedSupabase
      .from('forms')
      .update({ is_archived: true, archived_at: now, status: 'repealed', updated_at: now })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('[DB ERROR] Archive:', error.message)
      throw new Error(`Archive failed: ${error.message}`)
    }

    await auditHelpers.logUserAction(user.userId, 'ARCHIVE', 'forms', id, {
      archived_document: { title: existing!.title },
    })

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>), 'FORM ARCHIVED SUCCESSFULLY')
  }, {
    params: t.Object({ id: t.String() })
  })

  // ── Restore from archives ────────────────────────────────────────────────

  .patch('/:id/restore', async ({ params, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid document ID')

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('forms')
      .select('id, title, is_archived')
      .eq('id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Form document')

    if (!existing!.is_archived) throwValidationError('Document is not archived')

    const { data, error } = await authenticatedSupabase
      .from('forms')
      .update({ is_archived: false, archived_at: null, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('[DB ERROR] Restore:', error.message)
      throw new Error(`Restore failed: ${error.message}`)
    }

    await auditHelpers.logUserAction(user.userId, 'RESTORE', 'forms', id, {
      restored_document: { title: existing!.title },
    })

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>), 'FORM RESTORED SUCCESSFULLY')
  }, {
    params: t.Object({ id: t.String() })
  })