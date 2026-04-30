//deployment test
// backend/routes/articles.ts
import { Elysia, t } from 'elysia'

// 1. Get the public client from the new safe location
import { supabase } from '@/lib/supabase/client' 

// 2. Get the admin/authenticated client from the server-only config
import { authenticatedSupabase } from '@/backend/config/database'

import { authMiddleware, requireAdminOrPublisher } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import { 
  CreateArticleSchema, 
  UpdateArticleSchema,
} from '@/backend/schemas/articles'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

type ArticleStatus = 'draft' | 'review' | 'published' | 'archived'

interface ArticleStatusRow {
  article_id: number
  status: ArticleStatus
  title: string
}

export const articleRoutes = new Elysia({ prefix: '/articles' })
  .use(errorHandler)

  // Public routes - Get published articles WITH MEDIA AND CATEGORY
  .get('/', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 10
    const search = query.search as string
    const categoryId = query.category_id as string
    const authorId = query.author_id as string
    const fromDate = query.from_date as string
    const toDate = query.to_date as string

    // Build count query - only published articles for public
    let countQuery = supabase
      .from('articles')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'published')

    if (search) {
      countQuery = countQuery.or(`title.ilike.%${search}%,excerpt.ilike.%${search}%,body.ilike.%${search}%`)
    }
    if (categoryId) countQuery = countQuery.eq('category_id', parseInt(categoryId))
    if (authorId) countQuery = countQuery.eq('author_id', parseInt(authorId))
    if (fromDate) countQuery = countQuery.gte('published_at', fromDate)
    if (toDate) countQuery = countQuery.lte('published_at', toDate)

    const { count, error: countError } = await countQuery

    if (countError) {
      throw new Error('Failed to fetch article count')
    }

    // Build data query WITH MEDIA AND CATEGORY JOIN
    const from = (page - 1) * limit
    const to = page * limit - 1

    let dataQuery = supabase
      .from('articles')
      .select(`
        article_id,
        title,
        slug,
        excerpt,
        featured_media_id,
        author_id,
        category_id,
        published_at,
        created_at,
        featured_media:featured_media_id (
          media_id,
          file_path,
          caption,
          media_type
        ),
        category:category_id (
          category_id,
          name,
          slug
        )
      `)
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .range(from, to)

    if (search) {
      dataQuery = dataQuery.or(`title.ilike.%${search}%,excerpt.ilike.%${search}%,body.ilike.%${search}%`)
    }
    if (categoryId) dataQuery = dataQuery.eq('category_id', parseInt(categoryId))
    if (authorId) dataQuery = dataQuery.eq('author_id', parseInt(authorId))
    if (fromDate) dataQuery = dataQuery.gte('published_at', fromDate)
    if (toDate) dataQuery = dataQuery.lte('published_at', toDate)

    const { data, error } = await dataQuery

    if (error) {
      console.error('Articles fetch error:', error)
      throw new Error('Failed to fetch articles')
    }

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  })

  // Public route - Get single published article by slug WITH MEDIA AND CATEGORY
  .get('/slug/:slug', async ({ params }) => {
    const { slug } = params

    const { data, error } = await supabase
      .from('articles')
      .select(`
        *,
        featured_media:featured_media_id (
          media_id,
          file_path,
          caption,
          media_type
        ),
        category:category_id (
          category_id,
          name,
          slug,
          description
        ),
        author:author_id (
          user_id,
          username
        )
      `)
      .eq('slug', slug)
      .eq('status', 'published')
      .single()

    if (error || !data) {
      throwNotFoundError('Article')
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

  .get('/manage', async ({ query}) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 100
    const search = query.search as string
    const status = query.status as string
    const categoryId = query.category_id as string
    const authorId = query.author_id as string
    const fromDate = query.from_date as string
    const toDate = query.to_date as string

    // Build count query
    let countQuery = authenticatedSupabase
      .from('articles')
      .select('*', { count: 'exact', head: true })

    if (authorId) {
      countQuery = countQuery.eq('author_id', parseInt(authorId))
    }

    if (search) {
      countQuery = countQuery.or(`title.ilike.%${search}%,excerpt.ilike.%${search}%,body.ilike.%${search}%`)
    }
    if (status) countQuery = countQuery.eq('status', status)
    if (categoryId) countQuery = countQuery.eq('category_id', parseInt(categoryId))
    if (fromDate) countQuery = countQuery.gte('created_at', fromDate)
    if (toDate) countQuery = countQuery.lte('created_at', toDate)

    const { count, error: countError } = await countQuery

    if (countError) {
      throw new Error('Failed to fetch article count')
    }

    // Build data query WITH MEDIA AND CATEGORY JOIN
    const from = (page - 1) * limit
    const to = page * limit - 1

    let dataQuery = authenticatedSupabase
      .from('articles')
      .select(`
        *,
        featured_media:featured_media_id (
          media_id,
          file_path,
          caption,
          media_type
        ),
        category:category_id (
          category_id,
          name,
          slug
        )
      `)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (authorId) {
      dataQuery = dataQuery.eq('author_id', parseInt(authorId))
    }

    if (search) {
      dataQuery = dataQuery.or(`title.ilike.%${search}%,excerpt.ilike.%${search}%,body.ilike.%${search}%`)
    }
    if (status) dataQuery = dataQuery.eq('status', status)
    if (categoryId) dataQuery = dataQuery.eq('category_id', parseInt(categoryId))
    if (fromDate) dataQuery = dataQuery.gte('created_at', fromDate)
    if (toDate) dataQuery = dataQuery.lte('created_at', toDate)

    const { data, error } = await dataQuery

    if (error) {
      console.error('Articles manage fetch error:', error)
      throw new Error('Failed to fetch articles')
    }

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  })


  // Get single article by ID (any status) WITH MEDIA AND CATEGORY - for admin/publisher
  .get('/:id', async ({ params}) => {
    const articleId = parseInt(params.id)

    const { data, error } = await authenticatedSupabase
      .from('articles')
      .select(`
        *,
        featured_media:featured_media_id (
          media_id,
          file_path,
          caption,
          media_type
        ),
        category:category_id (
          category_id,
          name,
          slug,
          description
        )
      `)
      .eq('article_id', articleId)
      .single()

    if (error || !data) {
      throwNotFoundError('Article')
    }

    return successResponse(data)
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Create new article
  .post('/', async ({ body, user }) => {
    // Guard clause to satisfy TypeScript
    if (!user) {
      throw new Error('Unauthorized: User not found')
    }

    const validated = CreateArticleSchema.parse(body)

    // Check if slug already exists
    const { data: existingArticles } = await authenticatedSupabase
      .from('articles')
      .select('article_id')
      .eq('slug', validated.slug)

    if (existingArticles && existingArticles.length > 0) {
      throwValidationError('Article with this slug already exists')
    }

    // Create article
    const { data, error } = await authenticatedSupabase
      .from('articles')
      .insert({
        title: validated.title,
        slug: validated.slug,
        excerpt: validated.excerpt,
        body: validated.body,
        featured_media_id: validated.featured_media_id,
        author_id: user!.userId,
        category_id: validated.category_id,
        status: 'draft',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select(`
        *,
        featured_media:featured_media_id (
          media_id,
          file_path,
          caption,
          media_type
        ),
        category:category_id (
          category_id,
          name,
          slug
        )
      `)
      .single()

    if (error || !data) {
      console.error('Article creation error:', error)
      throw new Error('Failed to create article')
    }

    // Fixed references to user.userId and data.article_id
    await auditHelpers.logUserAction(
  user!.userId, 
      'CREATE',
      'article',
      data.article_id,
      {
        title: validated.title,
        slug: validated.slug
      }
    )

    return successResponse(data, 'Article created successfully')
  }, {
    body: t.Object({
      title: t.String({ maxLength: 255 }),
      slug: t.String({ maxLength: 255 }),
      excerpt: t.Nullable(t.String()),
      body: t.Nullable(t.String()),
      featured_media_id: t.Nullable(t.Number()),
      category_id: t.Nullable(t.Number())
    })
  })

  // Update article
  .patch('/:id', async ({ params, body, user }) => {
    // Guard clause
    if (!user) {
      throw new Error('Unauthorized: User not found')
    }

    const articleId = parseInt(params.id)
    const validated = UpdateArticleSchema.parse(body)

    const { data: currentArticle, error: fetchError } = await authenticatedSupabase
      .from('articles')
      .select('*')
      .eq('article_id', articleId)
      .single()

    if (fetchError || !currentArticle) {
      throwNotFoundError('Article')
    }

    if (validated.slug && validated.slug !== currentArticle.slug) {
      const { data: existingArticles } = await supabase
        .from('articles')
        .select('article_id')
        .eq('slug', validated.slug)

      if (existingArticles && existingArticles.length > 0) {
        throwValidationError('Article with this slug already exists')
      }
    }

    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString()
    }
    if (validated.title) updateData.title = validated.title
    if (validated.slug) updateData.slug = validated.slug
    if (validated.excerpt !== undefined) updateData.excerpt = validated.excerpt
    if (validated.body !== undefined) updateData.body = validated.body
    if (validated.featured_media_id !== undefined) updateData.featured_media_id = validated.featured_media_id
    if (validated.category_id !== undefined) updateData.category_id = validated.category_id

    const { data, error } = await authenticatedSupabase
      .from('articles')
      .update(updateData)
      .eq('article_id', articleId)
      .select(`
        *,
        featured_media:featured_media_id (
          media_id,
          file_path,
          caption,
          media_type
        ),
        category:category_id (
          category_id,
          name,
          slug
        )
      `)
      .single()

    if (error || !data) {
      console.error('Article update error:', error)
      throw new Error('Failed to update article')
    }

    await auditHelpers.logUserAction(
      user.userId,
      'UPDATE',
      'article',
      articleId,
      {
        changes: validated
      }
    )

    return successResponse(data, 'Article updated successfully')
  }, {
    params: t.Object({
      id: t.String()
    }),
    body: t.Partial(t.Object({
      title: t.String({ maxLength: 255 }),
      slug: t.String({ maxLength: 255 }),
      excerpt: t.Nullable(t.String()),
      body: t.Nullable(t.String()),
      featured_media_id: t.Nullable(t.Number()),
      category_id: t.Nullable(t.Number())
    }))
  })

  // Update article status - admin and publisher only
  .patch('/:id/status', async ({ params, body, user }) => {
    // Guard clause
    if (!user) {
      throw new Error('Unauthorized: User not found')
    }

    const articleId = parseInt(params.id)
    const { status } = body as { status: ArticleStatus }

    if (!status || !['draft', 'review', 'published', 'archived'].includes(status)) {
      throwValidationError('Invalid status')
    }

    const { data: currentArticle, error: fetchError } = await authenticatedSupabase
      .from('articles')
      .select('article_id, status, title')
      .eq('article_id', articleId)
      .single()

    if (fetchError || !currentArticle) {
      throwNotFoundError('Article')
    }

    const updateData: Partial<ArticleStatusRow> & { updated_at: string; published_at?: string } = {
      status,
      updated_at: new Date().toISOString()
    }

    if (status === 'published' && currentArticle!.status !== 'published') {
      updateData.published_at = new Date().toISOString()
    }

    const { data, error } = await authenticatedSupabase
      .from('articles')
      .update(updateData)
      .eq('article_id', articleId)
      .select(`
        *,
        featured_media:featured_media_id (
          media_id,
          file_path,
          caption,
          media_type
        ),
        category:category_id (
          category_id,
          name,
          slug
        )
      `)
      .single()

    if (error || !data) {
      throw new Error('Failed to update article status')
    }

    await auditHelpers.logStatusChange(
      user.userId,
      'article',
      articleId,
      currentArticle!.status,
      status
    )

    return successResponse(data, 'Article status updated successfully')
  }, {
    params: t.Object({
      id: t.String()
    }),
    body: t.Object({
      status: t.Union([
        t.Literal('draft'),
        t.Literal('review'),
        t.Literal('published'),
        t.Literal('archived')
      ])
    })
  })

.delete('/:id', async ({ params, user }) => {
  // Guard clause
  if (!user) {
    throw new Error('Unauthorized: User not found')
  }

  const articleId = parseInt(params.id)

  const { data: existingArticle, error: fetchError } = await authenticatedSupabase
    .from('articles')
    .select('article_id, title, slug, featured_media_id')
    .eq('article_id', articleId)
    .single()

  if (fetchError || !existingArticle) throwNotFoundError('Article')

  // ✅ Delete article first
  const { error: deleteArticleError } = await authenticatedSupabase
    .from('articles')
    .delete()
    .eq('article_id', articleId)

  if (deleteArticleError) throw new Error('Failed to delete article')

  // ✅ Only clean up media after article is confirmed deleted
  if (existingArticle!.featured_media_id) {
    const { data: media } = await authenticatedSupabase
      .from('media')
      .select('file_path')
      .eq('media_id', existingArticle!.featured_media_id)
      .single()

    if (media?.file_path) {
      try {
        const url = new URL(media.file_path)
        const pathToDelete = decodeURIComponent(url.pathname.substring(url.pathname.indexOf('media/')))
        if (pathToDelete) await authenticatedSupabase.storage.from('media').remove([pathToDelete])
      } catch (e) {
        console.error('Could not parse URL or delete from storage:', e)
      }
      await authenticatedSupabase.from('media').delete().eq('media_id', existingArticle!.featured_media_id)
    }
  }

  await auditHelpers.logUserAction(user.userId, 'DELETE', 'article', articleId, {
    title: existingArticle!.title,
    slug:  existingArticle!.slug,
  })

  return successResponse(null, 'Article deleted successfully')
}, {
  params: t.Object({ id: t.String() })
})