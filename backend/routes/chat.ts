// backend/routes/chat.ts
import { Elysia, t } from 'elysia'

// 1. Get the public client from the new safe location
import { supabase } from '@/lib/supabase/client' 

// 2. Get the admin/authenticated client from the server-only config
import { authenticatedSupabase } from '@/backend/config/database'

import { authMiddleware, requireAdminOrPublisher } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwNotFoundError, throwValidationError } from '@/backend/middleware/error'
import { CreateFAQSchema, UpdateFAQSchema } from '@/backend/schemas/faqs'
import { CreateServiceSchema, UpdateServiceSchema } from '@/backend/schemas/services'
import { successResponse } from '@/backend/utils/response'

export const chatRoutes = new Elysia({ prefix: '/chat' })
  .use(errorHandler)

  // ── ── ── ── ── ── ── ── ── ── ── ── ── ── ──
  // FAQ PUBLIC ROUTES
  // ── ── ── ── ── ── ── ── ── ── ── ── ── ── ──

  .get('/faqs', async ({ query }) => {
    const service_id  = query.service_id  ? parseInt(query.service_id  as string) : null
    const category_id = query.category_id ? parseInt(query.category_id as string) : null

    let q = supabase.from('faqs').select('*').order('faq_id', { ascending: true })
    if (service_id)  q = q.eq('service_id',  service_id)
    if (category_id) q = q.eq('category_id', category_id)

    const { data, error } = await q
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

  // ── ── ── ── ── ── ── ── ── ── ── ── ── ── ──
  // SERVICE PUBLIC ROUTES
  // ── ── ── ── ── ── ── ── ── ── ── ── ── ── ──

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

  // ── ── ── ── ── ── ── ── ── ── ── ── ── ── ──
  // PROTECTED ROUTES (auth required)
  // ── ── ── ── ── ── ── ── ── ── ── ── ── ── ──

  .use(authMiddleware)
  .use(requireAdminOrPublisher())

  // ── FAQ MUTATIONS ────────────────────────────

  .post('/faqs', async ({ body, user }) => {
    // 1. Guard Clause
    if (!user) throw new Error('Unauthorized: User not found')

    const validated = CreateFAQSchema.parse(body)

    const { data, error } = await authenticatedSupabase
      .from('faqs')
      .insert({
        question:    validated.question,
        answer:      validated.answer,
        service_id:  validated.service_id  ?? null,
        category_id: validated.category_id ?? null,
        created_at:  new Date().toISOString(),
        updated_at:  new Date().toISOString(),
      })
      .select('*')
      .single()

    if (error || !data) throw new Error('Failed to create FAQ')

    // 2. Use ! after await
    await auditHelpers.logUserAction(user!.userId, 'CREATE', 'faq', data.faq_id, {
      created_by: user!.userId,
      question:   validated.question,
    })

    return successResponse(data, 'FAQ created successfully')
  }, {
    body: t.Object({
      question:    t.String(),
      answer:      t.String(),
      service_id:  t.Nullable(t.Number()),
      category_id: t.Nullable(t.Number()),
    })
  })

  .put('/faqs/:id', async ({ params, body, user }) => {
    if (!user) throw new Error('Unauthorized: User not found')

    const faqId    = parseInt(params.id)
    const validated = UpdateFAQSchema.parse(body)

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('faqs').select('*').eq('faq_id', faqId).single()

    if (fetchError || !existing) throwNotFoundError('FAQ')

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
    body: t.Object({
      question:    t.Optional(t.String()),
      answer:      t.Optional(t.String()),
      service_id:  t.Optional(t.Nullable(t.Number())),
      category_id: t.Optional(t.Nullable(t.Number())),
    })
  })

  .delete('/faqs/:id', async ({ params, user }) => {
    if (!user) throw new Error('Unauthorized: User not found')

    const faqId = parseInt(params.id)

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('faqs').select('*').eq('faq_id', faqId).single()

    if (fetchError || !existing) throwNotFoundError('FAQ')

    const { error } = await authenticatedSupabase
      .from('faqs').delete().eq('faq_id', faqId)

    if (error) throw new Error('Failed to delete FAQ')

    await auditHelpers.logUserAction(user!.userId, 'DELETE', 'faq', faqId, {
      deleted_by: user!.userId,
      question:   existing!.question,
    })

    return successResponse(null, 'FAQ deleted successfully')
  }, {
    params: t.Object({ id: t.String() })
  })

  // ── SERVICE MUTATIONS ────────────────────────

  .post('/services', async ({ body, user }) => {
    if (!user) throw new Error('Unauthorized: User not found')

    const validated = CreateServiceSchema.parse(body)

    const { data: slugExists } = await authenticatedSupabase
      .from('services').select('service_id').eq('slug', validated.slug)

    if (slugExists && slugExists.length > 0)
      throwValidationError('A service with this slug already exists')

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
    if (!user) throw new Error('Unauthorized: User not found')

    const serviceId = parseInt(params.id)
    const validated  = UpdateServiceSchema.parse(body)

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('services').select('*').eq('service_id', serviceId).single()

    if (fetchError || !existing) throwNotFoundError('Service')

    if (validated.slug && validated.slug !== existing!.slug) {
      const { data: slugExists } = await authenticatedSupabase
        .from('services').select('service_id').eq('slug', validated.slug)

      if (slugExists && slugExists.length > 0)
        throwValidationError('A service with this slug already exists')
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
    if (!user) throw new Error('Unauthorized: User not found')

    const serviceId = parseInt(params.id)

    const { data: existing, error: fetchError } = await authenticatedSupabase
      .from('services').select('*').eq('service_id', serviceId).single()

    if (fetchError || !existing) throwNotFoundError('Service')

    const { error } = await authenticatedSupabase
      .from('services').delete().eq('service_id', serviceId)

    if (error) throw new Error('Failed to delete service')

    await auditHelpers.logUserAction(user!.userId, 'DELETE', 'service', serviceId, {
      deleted_by: user!.userId,
      name:       existing!.name,
      slug:       existing!.slug,
    })

    return successResponse(null, 'Service deleted successfully')
  }, {
    params: t.Object({ id: t.String() })
  })