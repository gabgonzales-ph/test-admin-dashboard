//src/backend/routes/transparency.ts

import { Elysia, t } from 'elysia'

// 1. Get the public client from the new safe location
import { supabase } from '@/lib/supabase/client' 

// 2. Get the admin/authenticated client from the server-only config
import { authenticatedSupabase } from '@/backend/config/database'

import { authMiddleware, requirePermission, assertUser } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import { 
  CreateTransparencyDocumentSchema, 
  UpdateTransparencyDocumentSchema, 
  TRANSPARENCY_CATEGORIES,
  CATEGORY_FOLDER_MAP 
} from '@/backend/schemas/transparency'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

type TransparencyStatus = 'active' | 'repealed'

function getFolderForCategory(category: string): string {
  return `transparency/${CATEGORY_FOLDER_MAP[category] ?? category}`
}

/**
 * Generates a public URL for the storage object.
 */
function getPublicUrl(filePath: string): string | null {
  if (!filePath) return null
  
  const { data } = supabase.storage
    .from('documents')
    .getPublicUrl(filePath)
    
  return data?.publicUrl ?? null
}

function enrichDocument(doc: Record<string, unknown>) {
  return {
    ...doc,
    year: doc.date_passed
      ? new Date(doc.date_passed as string).getFullYear()
      : null,
    pdf_url: doc.document_path
      ? getPublicUrl(doc.document_path as string)
      : null,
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
  const lastDay = new Date(y, m, 0).getDate() // day 0 of next month = last day of this month
  const to = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return { from, to }
}

export const transparencyRoutes = new Elysia({ prefix: '/transparency' })
  .use(errorHandler)

  // ── Public ────────────────────────────────────────────────────────────────

  .get('/public', async ({ query }) => {
    const page     = parseInt(query.page     as string) || 1
    const limit    = parseInt(query.limit    as string) || 100
    const category = query.category as string | undefined
    const year     = query.year     as string | undefined
    const month    = query.month    as string | undefined
    const search   = query.search   as string | undefined

    let countQuery = supabase
      .from('transparency')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active')
      .eq('is_archived', false)

    if (category) countQuery = countQuery.eq('category', category)
    if (year) {
      const { from, to } = getMonthYearRange(year, month)
      countQuery = countQuery.gte('date_passed', from).lte('date_passed', to)
    }
    if (search)   countQuery = countQuery.ilike('title', `%${search}%`)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch transparency count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = supabase
      .from('transparency')
      .select('document_id, category, title, date_passed, document_path, status, created_at')
      .eq('status', 'active')
      .eq('is_archived', false)
      .order('date_passed', { ascending: false })
      .range(from, to)

    if (category) dataQuery = dataQuery.eq('category', category)
    if (year) {
      const { from: rangeFrom, to: rangeTo } = getMonthYearRange(year, month)
      dataQuery = dataQuery.gte('date_passed', rangeFrom).lte('date_passed', rangeTo)
    }
    if (search)   dataQuery = dataQuery.ilike('title', `%${search}%`)

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch transparency documents')

    const enriched = (data || []).map(enrichDocument)

    return formatPaginationResponse({ data: enriched as unknown[], page, limit, total: count || 0 })
  })

  // ── Authenticated ─────────────────────────────────────────────────────────

  .use(authMiddleware)
  .use(requirePermission('transparency'))

  .get('/', async ({ query, user }) => {
    assertUser(user)
    const page     = parseInt(query.page     as string) || 1
    const limit    = parseInt(query.limit    as string) || 10
    const category = query.category as string | undefined
    const status   = query.status   as TransparencyStatus | undefined
    const year     = query.year     as string | undefined
    const month    = query.month    as string | undefined
    const search   = query.search   as string | undefined

    let countQuery = authenticatedSupabase
      .from('transparency')
      .select('*', { count: 'exact', head: true })
      .eq('is_archived', false)

    if (user.role === 'uploader') countQuery = countQuery.eq('uploaded_by', user.userId)
    if (category) countQuery = countQuery.eq('category', category)
    if (status)   countQuery = countQuery.eq('status', status)
    if (year) {
      const { from, to } = getMonthYearRange(year, month)
      countQuery = countQuery.gte('date_passed', from).lte('date_passed', to)
    }
    if (search)   countQuery = countQuery.ilike('title', `%${search}%`)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch transparency count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('transparency')
      .select(`
        document_id, category, title, date_passed, document_path,
        status, is_archived, uploaded_by, created_at, updated_at,
        uploader:uploaded_by ( user_id, username )
      `)
      .eq('is_archived', false)
      .order('date_passed', { ascending: false })
      .range(from, to)

    if (user.role === 'uploader') dataQuery = dataQuery.eq('uploaded_by', user.userId)
    if (category) dataQuery = dataQuery.eq('category', category)
    if (status)   dataQuery = dataQuery.eq('status', status)
    if (year) {
      const { from: rangeFrom, to: rangeTo } = getMonthYearRange(year, month)
      dataQuery = dataQuery.gte('date_passed', rangeFrom).lte('date_passed', rangeTo)
    }
    if (search)   dataQuery = dataQuery.ilike('title', `%${search}%`)

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch transparency documents')

    const enriched = (data || []).map(enrichDocument)

    return formatPaginationResponse({ data: enriched as unknown[], page, limit, total: count || 0 })
  })

  // ── Archives ─────────────────────────────────────────────────────────────

  .get('/archives', async ({ query, user }) => {
    assertUser(user)
    const page     = parseInt(query.page     as string) || 1
    const limit    = parseInt(query.limit    as string) || 10
    const category = query.category as string | undefined
    const year     = query.year     as string | undefined
    const month    = query.month    as string | undefined
    const search   = query.search   as string | undefined

    let countQuery = authenticatedSupabase
      .from('transparency')
      .select('*', { count: 'exact', head: true })
      .eq('is_archived', true)

    if (user.role === 'uploader') countQuery = countQuery.eq('uploaded_by', user.userId)
    if (category) countQuery = countQuery.eq('category', category)
    if (year) {
      const { from, to } = getMonthYearRange(year, month)
      countQuery = countQuery.gte('date_passed', from).lte('date_passed', to)
    }
    if (search)   countQuery = countQuery.ilike('title', `%${search}%`)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch archived document count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('transparency')
      .select(`
        document_id, category, title, date_passed, document_path,
        status, is_archived, archived_at, uploaded_by, created_at, updated_at,
        uploader:uploaded_by ( user_id, username )
      `)
      .eq('is_archived', true)
      .order('archived_at', { ascending: false })
      .range(from, to)

    if (user.role === 'uploader') dataQuery = dataQuery.eq('uploaded_by', user.userId)
    if (category) dataQuery = dataQuery.eq('category', category)
    if (year) {
      const { from: rangeFrom, to: rangeTo } = getMonthYearRange(year, month)
      dataQuery = dataQuery.gte('date_passed', rangeFrom).lte('date_passed', rangeTo)
    }
    if (search)   dataQuery = dataQuery.ilike('title', `%${search}%`)

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch archived documents')

    const enriched = (data || []).map(enrichDocument)

    return formatPaginationResponse({ data: enriched as unknown[], page, limit, total: count || 0 })
  })

  .get('/:id', async ({ params, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid document ID')

    const { data, error } = await authenticatedSupabase
      .from('transparency')
      .select(`
        document_id, category, title, date_passed, document_path,
        status, is_archived, uploaded_by, created_at, updated_at,
        uploader:uploaded_by ( user_id, username )
      `)
      .eq('document_id', id)
      .single()

    if (error || !data) throwNotFoundError('Transparency document')

    if (user.role === 'uploader' && data!.uploaded_by !== user.userId) {
      throw new Error('Access denied.')
    }

    await auditHelpers.logUserAction(user.userId, 'READ', 'transparency', id)

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>))
  }, {
    params: t.Object({ id: t.String() })
  })

  .post('/', async ({ body, user }) => {
    assertUser(user)
    const validation = CreateTransparencyDocumentSchema.safeParse(body)
    if (!validation.success) throwValidationError('Invalid document data', validation.error.issues)

    const docData = validation.data!

    if (docData.document_path && docData.category) {
      const folder = getFolderForCategory(docData.category)
      const basename = docData.document_path.split('/').pop()!
      docData.document_path = `${folder}/${basename}`
    }

    const { data, error } = await authenticatedSupabase
      .from('transparency')
      .insert({
        ...docData,
        uploaded_by: user.userId,
        is_archived: false,
        created_at:  new Date().toISOString(),
        updated_at:  new Date().toISOString(),
      })
      .select()
      .single()

    if (error) throw new Error('Failed to create transparency document')

    await auditHelpers.logUserAction(user.userId, 'CREATE', 'transparency', data.document_id, {
      document: docData,
    })

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>), 'Document created successfully')
  })

  .patch('/:id', async ({ params, body, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid document ID')

    const validation = UpdateTransparencyDocumentSchema.safeParse(body)
    if (!validation.success) throwValidationError('Invalid document data', validation.error.issues)

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('transparency')
      .select('document_id, uploaded_by, document_path, category')
      .eq('document_id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Transparency document')

    if (user.role === 'uploader' && existing!.uploaded_by !== user.userId) {
      throw new Error('Access denied.')
    }

    if (validation.data!.document_path) {
      const resolvedCategory = validation.data!.category ?? existing!.category
      const folder   = getFolderForCategory(resolvedCategory)
      const basename = validation.data!.document_path.split('/').pop()!
      validation.data!.document_path = `${folder}/${basename}`
    }

    if (
      validation.data!.document_path &&
      existing!.document_path &&
      validation.data!.document_path !== existing!.document_path
    ) {
      await authenticatedSupabase.storage
        .from('documents')
        .remove([existing!.document_path])
    }

    const { data, error } = await authenticatedSupabase
      .from('transparency')
      .update({ ...validation.data, updated_at: new Date().toISOString() })
      .eq('document_id', id)
      .select()
      .single()

    if (error) throw new Error('Failed to update transparency document')

    await auditHelpers.logUserAction(user.userId, 'UPDATE', 'transparency', id, {
      changes: validation.data,
    })

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>), 'Document updated successfully')
  }, {
    params: t.Object({ id: t.String() })
  })

  // ── Archive (soft delete) ────────────────────────────────────────────────

  .delete('/:id', async ({ params, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid document ID')

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('transparency')
      .select('document_id, title, is_archived')
      .eq('document_id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Transparency document')

    if (existing!.is_archived) throwValidationError('Document is already archived')

    // Note: the file in storage is intentionally kept — archiving is not deletion.
    // Archived documents are automatically repealed, regardless of their prior status.
    const now = new Date().toISOString()
    const { data, error } = await authenticatedSupabase
      .from('transparency')
      .update({ is_archived: true, archived_at: now, status: 'repealed', updated_at: now })
      .eq('document_id', id)
      .select()
      .single()

    if (error) throw new Error('Failed to archive transparency document')

    await auditHelpers.logUserAction(user.userId, 'ARCHIVE', 'transparency', id, {
      archived_document: { title: existing!.title },
    })

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>), 'Document archived successfully')
  }, {
    params: t.Object({ id: t.String() })
  })

  // ── Restore from archives ────────────────────────────────────────────────

  .patch('/:id/restore', async ({ params, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid document ID')

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('transparency')
      .select('document_id, title, is_archived')
      .eq('document_id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Transparency document')

    if (!existing!.is_archived) throwValidationError('Document is not archived')

    const { data, error } = await authenticatedSupabase
      .from('transparency')
      .update({ is_archived: false, archived_at: null, updated_at: new Date().toISOString() })
      .eq('document_id', id)
      .select()
      .single()

    if (error) throw new Error('Failed to restore transparency document')

    await auditHelpers.logUserAction(user.userId, 'RESTORE', 'transparency', id, {
      restored_document: { title: existing!.title },
    })

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>), 'Document restored successfully')
  }, {
    params: t.Object({ id: t.String() })
  })