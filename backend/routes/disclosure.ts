import { Elysia, t } from 'elysia'

// 1. Get the public client from the new safe location
import { supabase } from '@/lib/supabase/client' 

// 2. Get the admin/authenticated client from the server-only config
import { authenticatedSupabase } from '@/backend/config/database'

// ADDED requireAdminOrUploader to the imports below
import { authMiddleware, requireAdmin, requireAdminOrUploader, assertUser } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import { 
  CreateDisclosureDocumentSchema, 
  UpdateDisclosureDocumentSchema, 
  DISCLOSURE_CATEGORIES,
  CATEGORY_FOLDER_MAP 
} from '@/backend/schemas/transparency/disclosure'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

type DisclosureStatus = 'active' | 'repealed'

function getFolderForCategory(category: string): string {
  return CATEGORY_FOLDER_MAP[category] ?? category
}

/**
 * Generates a public URL for the storage object.
 */
function getPublicUrl(filePath: string): string | null {
  if (!filePath) return null
  
  const { data } = supabase.storage
    .from('disclosure')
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

export const disclosureRoutes = new Elysia({ prefix: '/disclosure' })
  .use(errorHandler)

  // ── Public ────────────────────────────────────────────────────────────────

  .get('/public', async ({ query }) => {
    const page     = parseInt(query.page     as string) || 1
    const limit    = parseInt(query.limit    as string) || 100
    const category = query.category as string | undefined
    const year     = query.year     as string | undefined
    const search   = query.search   as string | undefined

    let countQuery = supabase
      .from('disclosure')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active')

    if (category) countQuery = countQuery.eq('category', category)
    if (year)     countQuery = countQuery
      .gte('date_passed', `${year}-01-01`)
      .lte('date_passed', `${year}-12-31`)
    if (search)   countQuery = countQuery.ilike('title', `%${search}%`)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch disclosure count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = supabase
      .from('disclosure')
      .select('document_id, category, title, date_passed, document_path, status, created_at')
      .eq('status', 'active')
      .order('date_passed', { ascending: false })
      .range(from, to)

    if (category) dataQuery = dataQuery.eq('category', category)
    if (year)     dataQuery = dataQuery
      .gte('date_passed', `${year}-01-01`)
      .lte('date_passed', `${year}-12-31`)
    if (search)   dataQuery = dataQuery.ilike('title', `%${search}%`)

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch disclosure documents')

    const enriched = (data || []).map(enrichDocument)

    return formatPaginationResponse({ data: enriched as unknown[], page, limit, total: count || 0 })
  })

  // ── Authenticated ─────────────────────────────────────────────────────────

  .use(authMiddleware)
  .use(requireAdminOrUploader())

  .get('/', async ({ query, user }) => {
    assertUser(user)
    const page     = parseInt(query.page     as string) || 1
    const limit    = parseInt(query.limit    as string) || 10
    const category = query.category as string | undefined
    const status   = query.status   as DisclosureStatus | undefined
    const year     = query.year     as string | undefined
    const search   = query.search   as string | undefined

    let countQuery = authenticatedSupabase
      .from('disclosure')
      .select('*', { count: 'exact', head: true })

    if (user.role === 'uploader') countQuery = countQuery.eq('uploaded_by', user.userId)
    if (category) countQuery = countQuery.eq('category', category)
    if (status)   countQuery = countQuery.eq('status', status)
    if (year)     countQuery = countQuery
      .gte('date_passed', `${year}-01-01`)
      .lte('date_passed', `${year}-12-31`)
    if (search)   countQuery = countQuery.ilike('title', `%${search}%`)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch disclosure count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('disclosure')
      .select(`
        document_id, category, title, date_passed, document_path,
        status, uploaded_by, created_at, updated_at,
        uploader:uploaded_by ( user_id, username )
      `)
      .order('date_passed', { ascending: false })
      .range(from, to)

    if (user.role === 'uploader') dataQuery = dataQuery.eq('uploaded_by', user.userId)
    if (category) dataQuery = dataQuery.eq('category', category)
    if (status)   dataQuery = dataQuery.eq('status', status)
    if (year)     dataQuery = dataQuery
      .gte('date_passed', `${year}-01-01`)
      .lte('date_passed', `${year}-12-31`)
    if (search)   dataQuery = dataQuery.ilike('title', `%${search}%`)

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch disclosure documents')

    const enriched = (data || []).map(enrichDocument)

    return formatPaginationResponse({ data: enriched as unknown[], page, limit, total: count || 0 })
  })

  .get('/:id', async ({ params, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid document ID')

    const { data, error } = await authenticatedSupabase
      .from('disclosure')
      .select(`
        document_id, category, title, date_passed, document_path,
        status, uploaded_by, created_at, updated_at,
        uploader:uploaded_by ( user_id, username )
      `)
      .eq('document_id', id)
      .single()

    if (error || !data) throwNotFoundError('Disclosure document')

    if (user.role === 'uploader' && data!.uploaded_by !== user.userId) {
      throw new Error('Access denied.')
    }

    await auditHelpers.logUserAction(user.userId, 'READ', 'disclosure', id)

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>))
  }, {
    params: t.Object({ id: t.String() })
  })

  .post('/', async ({ body, user }) => {
    assertUser(user)
    const validation = CreateDisclosureDocumentSchema.safeParse(body)
    if (!validation.success) throwValidationError('Invalid document data', validation.error.issues)

    const docData = validation.data!

    if (docData.document_path && docData.category) {
      const folder = getFolderForCategory(docData.category)
      const basename = docData.document_path.split('/').pop()!
      docData.document_path = `${folder}/${basename}`
    }

    const { data, error } = await authenticatedSupabase
      .from('disclosure')
      .insert({
        ...docData,
        uploaded_by: user.userId,
        created_at:  new Date().toISOString(),
        updated_at:  new Date().toISOString(),
      })
      .select()
      .single()

    if (error) throw new Error('Failed to create disclosure document')

    await auditHelpers.logUserAction(user.userId, 'CREATE', 'disclosure', data.document_id, {
      document: docData,
    })

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>), 'Document created successfully')
  })

  .patch('/:id', async ({ params, body, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid document ID')

    const validation = UpdateDisclosureDocumentSchema.safeParse(body)
    if (!validation.success) throwValidationError('Invalid document data', validation.error.issues)

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('disclosure')
      .select('document_id, uploaded_by, document_path, category')
      .eq('document_id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Disclosure document')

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
        .from('disclosure')
        .remove([existing!.document_path])
    }

    const { data, error } = await authenticatedSupabase
      .from('disclosure')
      .update({ ...validation.data, updated_at: new Date().toISOString() })
      .eq('document_id', id)
      .select()
      .single()

    if (error) throw new Error('Failed to update disclosure document')

    await auditHelpers.logUserAction(user.userId, 'UPDATE', 'disclosure', id, {
      changes: validation.data,
    })

    return successResponse(enrichDocument(data as unknown as Record<string, unknown>), 'Document updated successfully')
  }, {
    params: t.Object({ id: t.String() })
  })

  .use(requireAdmin())

  .delete('/:id', async ({ params, user }) => {
    assertUser(user)
    const id = parseInt(params.id)
    if (isNaN(id)) throwValidationError('Invalid document ID')

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('disclosure')
      .select('document_id, title, document_path')
      .eq('document_id', id)
      .single()

    if (fetchError || !existing) throwNotFoundError('Disclosure document')

    if (existing!.document_path) {
      await authenticatedSupabase.storage
        .from('disclosure')
        .remove([existing!.document_path])
    }

    const { error } = await authenticatedSupabase
      .from('disclosure')
      .delete()
      .eq('document_id', id)

    if (error) throw new Error('Failed to delete disclosure document')

    await auditHelpers.logUserAction(user.userId, 'DELETE', 'disclosure', id, {
      deleted_document: { title: existing!.title },
    })

    return successResponse({ document_id: id }, 'Document deleted successfully')
  }, {
    params: t.Object({ id: t.String() })
  })