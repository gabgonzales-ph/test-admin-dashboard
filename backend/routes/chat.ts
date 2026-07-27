// backend/routes/chat.ts
import { Elysia, t } from 'elysia'

import { supabase } from '@/lib/supabase/client'
import { authenticatedSupabase } from '@/backend/config/database'

import { authMiddleware, requirePermission, assertUser } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwNotFoundError } from '@/backend/middleware/error'
import { CreateFAQSchema, UpdateFAQSchema } from '@/backend/schemas/faqs'
import { CreateServiceSchema, UpdateServiceSchema } from '@/backend/schemas/services'
import { successResponse } from '@/backend/utils/response'

export const chatRoutes = new Elysia({ prefix: '/chat' })

  .use(errorHandler)

  // ── FAQ PUBLIC ROUTES ────────────────────────────────────────────────

  .get('/faqs', async () => {
    const { data, error } = await supabase
      .from('faqs')
      .select('*')
      .order('faq_id', { ascending: true })

    if (error) throw new Error('Failed to fetch FAQs')
    return successResponse(data ?? [])
  })

  .get('/faqs/:id', async ({ params }) => {
    const { data, error } = await supabase
      .from('faqs')
      .select('*')
      .eq('faq_id', parseInt(params.id))
      .single()

    if (error || !data) throwNotFoundError('FAQ')
    return successResponse(data)
  }, {
    params: t.Object({ id: t.String() })
  })

  // ── SERVICE PUBLIC ROUTES ────────────────────────────────────────────

  .get('/services', async ({ query }) => {
    const search = query.search as string | undefined
    let q = supabase.from('services').select('*').order('service_id', { ascending: true })
    if (search) q = q.or(`name.ilike.%${search}%,slug.ilike.%${search}%`)
    const { data, error } = await q
    if (error) throw new Error('Failed to fetch services')
    return successResponse(data ?? [])
  })

  .get('/services/:id', async ({ params }) => {
    const { data, error } = await supabase
      .from('services')
      .select('*')
      .eq('service_id', parseInt(params.id))
      .single()
    if (error || !data) throwNotFoundError('Service')
    return successResponse(data)
  }, {
    params: t.Object({ id: t.String() })
  })

  .get('/services/slug/:slug', async ({ params }) => {
    const { data, error } = await supabase
      .from('services')
      .select('*')
      .eq('slug', params.slug)
      .single()
    if (error || !data) throwNotFoundError('Service')
    return successResponse(data)
  }, {
    params: t.Object({ slug: t.String() })
  })

  // ── PROTECTED ROUTES ─────────────────────────────────────────────────

  .use(authMiddleware)
  .use(requirePermission('chatbot'))

  // ── CONVERSATIONS ────────────────────────────────────────────────────
  // IMPORTANT: specific paths (/conversations, /conversations/:id/reply)
  // must be declared before wildcard param routes (/conversations/:id)

  .get('/conversations', async ({ user, query }) => {
    assertUser(user)

    const status = query.status as string | undefined

    let q = authenticatedSupabase
      .from('conversations')
      .select(`
        id,
        created_at,
        full_name,
        email,
        phone,
        subject,
        source_node,
        ip_address,
        status,
        assigned_to,
        closed_at,
        chat_messages (
          id,
          content,
          sender_type,
          is_read,
          created_at
        )
      `)
      .order('created_at', { ascending: false })

    if (status) q = q.eq('status', status)

    const { data, error } = await q
    if (error) throw new Error('Failed to fetch conversations')

    const shaped = (data ?? []).map((conv: any) => {
      const msgs: any[] = conv.chat_messages ?? []
      const sorted = [...msgs].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      return {
        ...conv,
        last_message:  sorted[0] ?? null,
        unread_count:  msgs.filter((m: any) => m.sender_type === 'visitor' && !m.is_read).length,
        chat_messages: undefined,
      }
    })

    return successResponse(shaped)
  })

  // ── Specific sub-path BEFORE /:id ────────────────────────────────────

 .post('/conversations/:id/reply', async ({ params, body, user }) => {
    assertUser(user)

    const convId = parseInt(params.id)

    const { data: conv, error: fetchError } = await authenticatedSupabase
      .from('conversations')
      .select('id, status')
      .eq('id', convId)
      .single()

    if (fetchError || !conv) throwNotFoundError('Conversation')
    if (!conv) throw new Error('Conversation not found')

    if (conv.status === 'closed') {
      throw new Error('Cannot reply to a closed conversation')
    }

    const content = (body.content ?? '').trim()
    const file    = body.file as File | undefined

    if (!content && !file) {
      throw new Error('Message must contain text or an attachment')
    }

    let attachment_url:  string | null = null
    let attachment_type: string | null = null
    let attachment_size: number | null = null

    if (file) {
      attachment_type = file.type
      attachment_size = file.size

      const extension   = file.name.includes('.') ? file.name.split('.').pop() : 'bin'
      const objectPath  = `${convId}/${Date.now()}-${crypto.randomUUID()}.${extension}`

      const buffer = Buffer.from(await file.arrayBuffer())

      const { error: uploadError } = await authenticatedSupabase
        .storage
        .from('chat_attachments')
        .upload(objectPath, buffer, {
          contentType: attachment_type,
          upsert:      false,
        })

      if (uploadError) throw new Error(`Failed to upload attachment: ${uploadError.message}`)

      const { data: publicUrlData } = authenticatedSupabase
        .storage
        .from('chat_attachments')
        .getPublicUrl(objectPath)

      attachment_url = publicUrlData.publicUrl
    }

    const { data, error } = await authenticatedSupabase
      .from('chat_messages')
      .insert({
        conversation_id: convId,
        sender_type:     'agent',
        sender_id:       user!.userId,
        content,
        is_read:         false,
        attachment_url,
        attachment_type,
        attachment_size,
      })
      .select('*')
      .single()

    if (error || !data) throw new Error('Failed to send reply')

    if (conv.status === 'open') {
      await authenticatedSupabase
        .from('conversations')
        .update({ status: 'assigned', assigned_to: user!.userId })
        .eq('id', convId)
    }

    await auditHelpers.logUserAction(user!.userId, 'CREATE', 'chat_message', data.id, {
      conversation_id: convId,
      sent_by:         user!.userId,
      has_attachment:  !!attachment_url,
    })

    return successResponse(data, 'Reply sent')
  }, {
    params: t.Object({ id: t.String() }),
    body:   t.Object({
      content: t.Optional(t.String()),
      file:    t.Optional(
        t.File({
          maxSize: '10m',
          type:    ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
        })
      ),
    })
  })

  // ── /:id routes AFTER sub-paths ──────────────────────────────────────

  .get('/conversations/:id', async ({ params, user }) => {
    assertUser(user)

    const convId = parseInt(params.id)

    const { data: conv, error: convError } = await authenticatedSupabase
      .from('conversations')
      .select('*')
      .eq('id', convId)
      .single()

    if (convError || !conv) throwNotFoundError('Conversation')
    if (!conv) throw new Error('Conversation not found')

    const { data: msgs, error: msgsError } = await authenticatedSupabase
      .from('chat_messages')
      .select('*')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true })

    if (msgsError) throw new Error('Failed to fetch messages')

    await authenticatedSupabase
      .from('chat_messages')
      .update({ is_read: true })
      .eq('conversation_id', convId)
      .eq('sender_type', 'visitor')
      .eq('is_read', false)

    return successResponse({ ...conv, messages: msgs ?? [] })
  }, {
    params: t.Object({ id: t.String() })
  })

  .put('/conversations/:id', async ({ params, body, user }) => {
    assertUser(user)

    const convId = parseInt(params.id)

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('conversations')
      .select('*')
      .eq('id', convId)
      .single()

    if (fetchError || !existing) throwNotFoundError('Conversation')
    if (!existing) throw new Error('Conversation not found')

    const updates: Record<string, any> = {}
    if (body.status)      updates.status      = body.status
    if (body.assigned_to) updates.assigned_to = body.assigned_to
    if (body.status === 'closed') updates.closed_at = new Date().toISOString()

    const { data, error } = await authenticatedSupabase
      .from('conversations')
      .update(updates)
      .eq('id', convId)
      .select('*')
      .single()

    if (error || !data) throw new Error('Failed to update conversation')

    await auditHelpers.logUserAction(user!.userId, 'UPDATE', 'conversation', convId, {
      updated_by: user!.userId,
      changes:    updates,
    })

    return successResponse(data, 'Conversation updated')
  }, {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      status:      t.Optional(t.Union([t.Literal('open'), t.Literal('assigned'), t.Literal('closed')])),
      assigned_to: t.Optional(t.String()),
    })
  })

  // ── BACKWARD COMPAT ──────────────────────────────────────────────────

  .get('/messages', async ({ user }) => {
    assertUser(user)

    const { data, error } = await authenticatedSupabase
      .from('conversations')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) throw new Error('Failed to fetch messages')
    return successResponse(data ?? [])
  })

  // ── FAQ MUTATIONS ────────────────────────────────────────────────────

  .post('/faqs', async ({ body, user }) => {
    assertUser(user)
    const validated = CreateFAQSchema.parse(body)
    const { data, error } = await authenticatedSupabase
      .from('faqs')
      .insert({
        question:   validated.question,
        answer:     validated.answer,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select('*')
      .single()
    if (error || !data) throw new Error('Failed to create FAQ')
    await auditHelpers.logUserAction(user!.userId, 'CREATE', 'faq', data.faq_id, {
      created_by: user!.userId,
      question:   validated.question,
    })
    return successResponse(data, 'FAQ created successfully')
  }, {
    body: t.Object({ question: t.String(), answer: t.String() })
  })

  .put('/faqs/:id', async ({ params, body, user }) => {
    assertUser(user)
    const faqId     = parseInt(params.id)
    const validated = UpdateFAQSchema.parse(body)
    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('faqs').select('*').eq('faq_id', faqId).single()
    if (fetchError || !existing) throwNotFoundError('FAQ')
    if (!existing) throw new Error('FAQ not found')
    const { data, error } = await authenticatedSupabase
      .from('faqs')
      .update({ ...validated, updated_at: new Date().toISOString() })
      .eq('faq_id', faqId)
      .select('*')
      .single()
    if (error || !data) throw new Error('Failed to update FAQ')
    await auditHelpers.logUserAction(user!.userId, 'UPDATE', 'faq', faqId, {
      updated_by: user!.userId,
      changes:    validated,
    })
    return successResponse(data, 'FAQ updated successfully')
  }, {
    params: t.Object({ id: t.String() }),
    body:   t.Object({ question: t.Optional(t.String()), answer: t.Optional(t.String()) })
  })

  .delete('/faqs/:id', async ({ params, user }) => {
    assertUser(user)
    const faqId = parseInt(params.id)
    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('faqs').select('*').eq('faq_id', faqId).single()
    if (fetchError || !existing) throwNotFoundError('FAQ')
    if (!existing) throw new Error('FAQ not found')
    const { error } = await authenticatedSupabase
      .from('faqs').delete().eq('faq_id', faqId)
    if (error) throw new Error('Failed to delete FAQ')
    await auditHelpers.logUserAction(user!.userId, 'DELETE', 'faq', faqId, {
      deleted_by: user!.userId,
      question:   existing.question,
    })
    return successResponse(null, 'FAQ deleted successfully')
  }, {
    params: t.Object({ id: t.String() })
  })

  // ── SERVICE MUTATIONS ────────────────────────────────────────────────

  .post('/services', async ({ body, user }) => {
    assertUser(user)
    const validated = CreateServiceSchema.parse(body)
    const { data: slugExists } = await authenticatedSupabase
      .from('services').select('service_id').eq('slug', validated.slug)
    if (slugExists && slugExists.length > 0)
      throw new Error('A service with this slug already exists')
    const { data, error } = await authenticatedSupabase
      .from('services')
      .insert({ ...validated, created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .select('*')
      .single()
    if (error || !data) throw new Error('Failed to create service')
    await auditHelpers.logUserAction(user!.userId, 'CREATE', 'service', data.service_id, {
      created_by: user!.userId,
      name:       validated.name,
      slug:       validated.slug,
    })
    return successResponse(data, 'Service created successfully')
  }, {
    body: t.Object({
      name:                   t.String({ maxLength: 255 }),
      slug:                   t.String({ maxLength: 255 }),
      description:            t.Nullable(t.String()),
      requirements:           t.Nullable(t.String()),
      fees:                   t.Nullable(t.String()),
      processing_time:        t.Nullable(t.String({ maxLength: 100 })),
      online_application_url: t.Nullable(t.String({ maxLength: 255 })),
    })
  })

  .put('/services/:id', async ({ params, body, user }) => {
    assertUser(user)
    const serviceId = parseInt(params.id)
    const validated  = UpdateServiceSchema.parse(body)
    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('services').select('*').eq('service_id', serviceId).single()
    if (fetchError || !existing) throwNotFoundError('Service')
    if (!existing) throw new Error('Service not found')
    if (validated.slug && validated.slug !== existing.slug) {
      const { data: slugExists } = await authenticatedSupabase
        .from('services').select('service_id').eq('slug', validated.slug)
      if (slugExists && slugExists.length > 0)
        throw new Error('A service with this slug already exists')
    }
    const { data, error } = await authenticatedSupabase
      .from('services')
      .update({ ...validated, updated_at: new Date().toISOString() })
      .eq('service_id', serviceId)
      .select('*')
      .single()
    if (error || !data) throw new Error('Failed to update service')
    await auditHelpers.logUserAction(user!.userId, 'UPDATE', 'service', serviceId, {
      updated_by: user!.userId,
      changes:    validated,
    })
    return successResponse(data, 'Service updated successfully')
  }, {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      name:                   t.Optional(t.String({ maxLength: 255 })),
      slug:                   t.Optional(t.String({ maxLength: 255 })),
      description:            t.Optional(t.Nullable(t.String())),
      requirements:           t.Optional(t.Nullable(t.String())),
      fees:                   t.Optional(t.Nullable(t.String())),
      processing_time:        t.Optional(t.Nullable(t.String({ maxLength: 100 }))),
      online_application_url: t.Optional(t.Nullable(t.String({ maxLength: 255 }))),
    })
  })

  .delete('/services/:id', async ({ params, user }) => {
    assertUser(user)
    const serviceId = parseInt(params.id)
    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('services').select('*').eq('service_id', serviceId).single()
    if (fetchError || !existing) throwNotFoundError('Service')
    if (!existing) throw new Error('Service not found')
    const { error } = await authenticatedSupabase
      .from('services').delete().eq('service_id', serviceId)
    if (error) throw new Error('Failed to delete service')
    await auditHelpers.logUserAction(user!.userId, 'DELETE', 'service', serviceId, {
      deleted_by: user!.userId,
      name:       existing.name,
      slug:       existing.slug,
    })
    return successResponse(null, 'Service deleted successfully')
  }, {
    params: t.Object({ id: t.String() })
  })