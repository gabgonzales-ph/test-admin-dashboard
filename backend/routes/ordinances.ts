import { Elysia, t } from 'elysia'
import { authenticatedSupabase, supabase } from '@/backend/config/database'
import { authMiddleware, requireAdmin, requireAdminOrUploader, assertUser } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import { CreateOrdinanceSchema, UpdateOrdinanceSchema } from '@/backend/schemas/transparency/ordinances'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

type OrdinanceStatus = 'active' | 'repealed'

export const ordinanceRoutes = new Elysia({ prefix: '/ordinances' })
  .use(errorHandler)

  .get('/public', async ({ query }) => {
    const page     = parseInt(query.page     as string) || 1
    const limit    = parseInt(query.limit    as string) || 10
    const search   = query.search   as string
    const fromDate = query.from_date as string
    const toDate   = query.to_date   as string

    let countQuery = supabase
      .from('ordinances').select('*', { count: 'exact', head: true }).eq('status', 'active')

    if (search)   countQuery = countQuery.or(`number.ilike.%${search}%,title.ilike.%${search}%,description.ilike.%${search}%`)
    if (fromDate) countQuery = countQuery.gte('date_passed', fromDate)
    if (toDate)   countQuery = countQuery.lte('date_passed', toDate)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch ordinance count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = supabase
      .from('ordinances')
      .select('ordinance_id, number, title, description, date_passed, status, document_path, created_at')
      .eq('status', 'active')
      .order('date_passed', { ascending: false })
      .range(from, to)

    if (search)   dataQuery = dataQuery.or(`number.ilike.%${search}%,title.ilike.%${search}%,description.ilike.%${search}%`)
    if (fromDate) dataQuery = dataQuery.gte('date_passed', fromDate)
    if (toDate)   dataQuery = dataQuery.lte('date_passed', toDate)

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch ordinances')

    return formatPaginationResponse({ data: (data || []) as unknown[], page, limit, total: count || 0 })
  })

  .use(authMiddleware)
  .use(requireAdminOrUploader())

  .get('/', async ({ query, user }) => {
    assertUser(user)
    const page     = parseInt(query.page     as string) || 1
    const limit    = parseInt(query.limit    as string) || 10
    const search   = query.search   as string
    const status   = query.status   as OrdinanceStatus | undefined
    const fromDate = query.from_date as string
    const toDate   = query.to_date   as string

    let countQuery = authenticatedSupabase
      .from('ordinances').select('*', { count: 'exact', head: true })

    if (user.role === 'uploader') countQuery = countQuery.eq('uploaded_by', user.userId)
    if (search)   countQuery = countQuery.or(`number.ilike.%${search}%,title.ilike.%${search}%,description.ilike.%${search}%`)
    if (status)   countQuery = countQuery.eq('status', status)
    if (fromDate) countQuery = countQuery.gte('date_passed', fromDate)
    if (toDate)   countQuery = countQuery.lte('date_passed', toDate)

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch ordinance count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('ordinances')
      .select(`
        ordinance_id, number, title, description, date_passed, status,
        document_path, uploaded_by, created_at, updated_at,
        uploader:uploaded_by ( user_id, username )
      `)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (user.role === 'uploader') dataQuery = dataQuery.eq('uploaded_by', user.userId)
    if (search)   dataQuery = dataQuery.or(`number.ilike.%${search}%,title.ilike.%${search}%,description.ilike.%${search}%`)
    if (status)   dataQuery = dataQuery.eq('status', status)
    if (fromDate) dataQuery = dataQuery.gte('date_passed', fromDate)
    if (toDate)   dataQuery = dataQuery.lte('date_passed', toDate)

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch ordinances')

    return formatPaginationResponse({ data: (data || []) as unknown[], page, limit, total: count || 0 })
  })

  .get('/:id', async ({ params, user }) => {
    assertUser(user)
    const ordinanceId = parseInt(params.id)
    if (isNaN(ordinanceId)) throwValidationError('Invalid ordinance ID')

    const { data, error } = await authenticatedSupabase
      .from('ordinances')
      .select(`
        ordinance_id, number, title, description, date_passed, status,
        document_path, uploaded_by, created_at, updated_at,
        uploader:uploaded_by ( user_id, username )
      `)
      .eq('ordinance_id', ordinanceId)
      .single()

    if (error || !data) throwNotFoundError('Ordinance')

    if (user.role === 'uploader' && data!.uploaded_by !== user.userId) {
      throw new Error('Access denied. You can only view ordinances you uploaded.')
    }

    await auditHelpers.logUserAction(user.userId, 'READ', 'ordinances', ordinanceId)

    return successResponse(data)
  }, {
    params: t.Object({ id: t.String() })
  })

  .post('/', async ({ body, user }) => {
    assertUser(user)
    const validation = CreateOrdinanceSchema.safeParse(body)
    if (!validation.success) throwValidationError('Invalid ordinance data', validation.error.issues)

    const ordinanceData = validation.data!

    const { data, error } = await authenticatedSupabase
      .from('ordinances')
      .insert({
        ...ordinanceData,
        uploaded_by: user.userId,
        created_at:  new Date().toISOString(),
        updated_at:  new Date().toISOString()
      })
      .select()
      .single()

    if (error) throw new Error('Failed to create ordinance')

    await auditHelpers.logUserAction(user.userId, 'CREATE', 'ordinances', data.ordinance_id, {
      ordinance: ordinanceData
    })

    return successResponse(data, 'Ordinance created successfully')
  })

  .patch('/:id', async ({ params, body, user }) => {
    assertUser(user)
    const ordinanceId = parseInt(params.id)
    if (isNaN(ordinanceId)) throwValidationError('Invalid ordinance ID')

    const validation = UpdateOrdinanceSchema.safeParse(body)
    if (!validation.success) throwValidationError('Invalid ordinance data', validation.error.issues)

    const { data: existingOrdinance, error: fetchError } = await authenticatedSupabase
      .from('ordinances')
      .select('ordinance_id, uploaded_by, status')
      .eq('ordinance_id', ordinanceId)
      .single()

    if (fetchError || !existingOrdinance) throwNotFoundError('Ordinance')

    if (user.role === 'uploader' && existingOrdinance!.uploaded_by !== user.userId) {
      throw new Error('Access denied. You can only edit ordinances you uploaded.')
    }

    const { data, error } = await authenticatedSupabase
      .from('ordinances')
      .update({ ...validation.data, updated_at: new Date().toISOString() })
      .eq('ordinance_id', ordinanceId)
      .select()
      .single()

    if (error) throw new Error('Failed to update ordinance')

    await auditHelpers.logUserAction(user.userId, 'UPDATE', 'ordinances', ordinanceId, {
      changes: validation.data
    })

    return successResponse(data, 'Ordinance updated successfully')
  }, {
    params: t.Object({ id: t.String() })
  })

  .use(requireAdmin())

  .delete('/:id', async ({ params, user }) => {
    assertUser(user)
    const ordinanceId = parseInt(params.id)
    if (isNaN(ordinanceId)) throwValidationError('Invalid ordinance ID')

    const { data: existingOrdinance, error: fetchError } = await authenticatedSupabase
      .from('ordinances')
      .select('ordinance_id, number, title, document_path')
      .eq('ordinance_id', ordinanceId)
      .single()

    if (fetchError || !existingOrdinance) throwNotFoundError('Ordinance')

    if (existingOrdinance!.document_path) {
      try {
        const url = new URL(existingOrdinance!.document_path)
        const pathToDelete = decodeURIComponent(url.pathname.substring(url.pathname.indexOf('documents/')))
        if (pathToDelete) {
          await authenticatedSupabase.storage.from('documents').remove([pathToDelete])
        }
      } catch (e) {
        console.error('Could not parse URL or delete from storage:', e)
      }
    }

    const { error } = await authenticatedSupabase
      .from('ordinances').delete().eq('ordinance_id', ordinanceId)

    if (error) throw new Error('Failed to delete ordinance')

    await auditHelpers.logUserAction(user.userId, 'DELETE', 'ordinances', ordinanceId, {
      deleted_ordinance: { title: existingOrdinance!.title, number: existingOrdinance!.number }
    })

    return successResponse({ ordinance_id: ordinanceId }, 'Ordinance deleted successfully')
  }, {
    params: t.Object({ id: t.String() })
  })