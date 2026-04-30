import { Elysia, t } from 'elysia'
//admin-spc-website-main\backend\routes\disclosure.ts
// 1. Get the public client from the new safe location
import { supabase } from '@/lib/supabase/client' 

// 2. Get the admin/authenticated client from the server-only config
import { authenticatedSupabase } from '@/backend/config/database'

import { authMiddleware, requireAdminOrPublisher, requireAdmin, assertUser } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import { CreateDocumentSchema, UpdateDocumentSchema } from '@/backend/schemas/documents'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

export const documentRoutes = new Elysia({ prefix: '/documents' })
  .use(errorHandler)

  .get('/', async ({ query }) => {
    const page             = parseInt(query.page              as string) || 1
    const limit            = parseInt(query.limit             as string) || 10
    const search           = query.search           as string
    const fileType         = query.file_type        as string
    const relatedArticleId = query.related_article_id as string
    const relatedServiceId = query.related_service_id as string
    const relatedEventId   = query.related_event_id  as string

    let countQuery = supabase.from('documents').select('*', { count: 'exact', head: true })
    if (search)           countQuery = countQuery.or(`title.ilike.%${search}%,file_path.ilike.%${search}%`)
    if (fileType)         countQuery = countQuery.eq('file_type',         fileType)
    if (relatedArticleId) countQuery = countQuery.eq('related_article_id', parseInt(relatedArticleId))
    if (relatedServiceId) countQuery = countQuery.eq('related_service_id', parseInt(relatedServiceId))
    if (relatedEventId)   countQuery = countQuery.eq('related_event_id',   parseInt(relatedEventId))

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch document count')

    const from = (page - 1) * limit
    const to   = page * limit - 1

    let dataQuery = supabase.from('documents').select('*').order('created_at', { ascending: false }).range(from, to)
    if (search)           dataQuery = dataQuery.or(`title.ilike.%${search}%,file_path.ilike.%${search}%`)
    if (fileType)         dataQuery = dataQuery.eq('file_type',         fileType)
    if (relatedArticleId) dataQuery = dataQuery.eq('related_article_id', parseInt(relatedArticleId))
    if (relatedServiceId) dataQuery = dataQuery.eq('related_service_id', parseInt(relatedServiceId))
    if (relatedEventId)   dataQuery = dataQuery.eq('related_event_id',   parseInt(relatedEventId))

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch documents')

    return formatPaginationResponse({ data: (data || []) as unknown[], page, limit, total: count || 0 })
  })

  .get('/:id', async ({ params }) => {
    const documentId = parseInt(params.id)
    const { data, error } = await supabase.from('documents').select('*').eq('document_id', documentId).single()
    if (error || !data) throwNotFoundError('Document')
    return successResponse(data)
  }, {
    params: t.Object({ id: t.String() })
  })

  .use(authMiddleware)

  .post('/', async ({ body, user }) => {
    assertUser(user)
    const validated = CreateDocumentSchema.parse(body)

    const { data, error } = await authenticatedSupabase
      .from('documents')
      .insert({
        title:              validated.title,
        file_path:          validated.file_path,
        file_type:          validated.file_type,
        uploaded_by:        user.userId,
        related_article_id: validated.related_article_id,
        related_service_id: validated.related_service_id,
        related_event_id:   validated.related_event_id,
        created_at:         new Date().toISOString(),
        updated_at:         new Date().toISOString()
      })
      .select('*')
      .single()

    if (error || !data) throw new Error('Failed to create document')

    await auditHelpers.logFileUpload(user.userId, validated.file_type, validated.file_path, data.document_id)
    await auditHelpers.logUserAction(user.userId, 'CREATE', 'document', data.document_id, {
      created_by: user.userId,
      title:      validated.title,
      file_type:  validated.file_type
    })

    return successResponse(data, 'Document created successfully')
  }, {
    body: t.Object({
      title:              t.String({ maxLength: 255 }),
      file_path:          t.String({ maxLength: 255 }),
      file_type:          t.Union([t.Literal('pdf'), t.Literal('doc'), t.Literal('xls')]),
      related_article_id: t.Nullable(t.Number()),
      related_service_id: t.Nullable(t.Number()),
      related_event_id:   t.Nullable(t.Number())
    })
  })

  .patch('/:id', async ({ params, body, user }) => {
    assertUser(user)
    const documentId = parseInt(params.id)
    const validated  = UpdateDocumentSchema.parse(body)

    const { data: currentDocument, error: fetchError } = await authenticatedSupabase
      .from('documents').select('*').eq('document_id', documentId).single()

    if (fetchError || !currentDocument) throwNotFoundError('Document')

    if (user.role === 'uploader' && currentDocument.uploaded_by !== user.userId) {
      throwValidationError('You can only update your own documents')
    }

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (validated.title)                        updateData.title              = validated.title
    if (validated.file_path)                    updateData.file_path          = validated.file_path
    if (validated.file_type)                    updateData.file_type          = validated.file_type
    if (validated.related_article_id !== undefined) updateData.related_article_id = validated.related_article_id
    if (validated.related_service_id !== undefined) updateData.related_service_id = validated.related_service_id
    if (validated.related_event_id   !== undefined) updateData.related_event_id   = validated.related_event_id

    const { data, error } = await authenticatedSupabase
      .from('documents').update(updateData).eq('document_id', documentId).select('*').single()

    if (error || !data) throw new Error('Failed to update document')

    await auditHelpers.logUserAction(user.userId, 'UPDATE', 'document', documentId, {
      updated_by: user.userId,
      changes:    validated
    })

    return successResponse(data, 'Document updated successfully')
  }, {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      title:              t.Optional(t.String({ maxLength: 255 })),
      file_path:          t.Optional(t.String({ maxLength: 255 })),
      file_type:          t.Optional(t.Union([t.Literal('pdf'), t.Literal('doc'), t.Literal('xls')])),
      related_article_id: t.Optional(t.Nullable(t.Number())),
      related_service_id: t.Optional(t.Nullable(t.Number())),
      related_event_id:   t.Optional(t.Nullable(t.Number()))
    })
  })

  .use(requireAdminOrPublisher())

  .delete('/:id', async ({ params, user }) => {
    assertUser(user)
    const documentId = parseInt(params.id)

    const { data: existingDocument, error: fetchError } = await authenticatedSupabase
      .from('documents').select('document_id, title, file_path, file_type').eq('document_id', documentId).single()

    if (fetchError || !existingDocument) throwNotFoundError('Document')

    const { error } = await authenticatedSupabase.from('documents').delete().eq('document_id', documentId)
    if (error) throw new Error('Failed to delete document')

    await auditHelpers.logFileDelete(user.userId, existingDocument!.file_type, existingDocument!.file_path, existingDocument!.document_id)
    await auditHelpers.logUserAction(user.userId, 'DELETE', 'document', documentId, {
      deleted_by: user.userId,
      title:      existingDocument!.title,
      file_path:  existingDocument!.file_path
    })

    return successResponse(null, 'Document deleted successfully')
  }, {
    params: t.Object({ id: t.String() })
  })

  .use(requireAdmin())

  .delete('/bulk', async ({ body, user }) => {
    assertUser(user)
    const { document_ids } = body as { document_ids: number[] }

    if (!document_ids || !Array.isArray(document_ids) || document_ids.length === 0) {
      throwValidationError('document_ids must be a non-empty array')
    }

    const { error } = await authenticatedSupabase.from('documents').delete().in('document_id', document_ids)
    if (error) throw new Error('Failed to bulk delete documents')

    await auditHelpers.logUserAction(user.userId, 'BULK_DELETE', 'document', undefined, {
      deleted_by:   user.userId,
      document_ids,
      count:        document_ids.length
    })

    return successResponse(null, `Successfully deleted ${document_ids.length} documents`)
  }, {
    body: t.Object({ document_ids: t.Array(t.Number()) })
  })