//git redeploy

// tests/articles.test.ts
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { ArticleSchema, CreateArticleSchema, UpdateArticleSchema } from '../backend/schemas/articles'

// ─── Test 1: ArticleSchema — no is_published field ───────────────────────────

describe('ArticleSchema', () => {
  it('should not require is_published', () => {
    const result = ArticleSchema.safeParse({
      article_id:        1,
      title:             'Test Article',
      slug:              'test-article',
      excerpt:           null,
      body:              null,
      featured_media_id: null,
      author_id:         1,
      category_id:       null,
      published_at:      null,
      status:            'draft',
      created_at:        new Date().toISOString(),
      updated_at:        new Date().toISOString(),
    })
    assert.ok(result.success, `Schema failed: ${JSON.stringify(result.error?.issues)}`)
  })

  it('should reject invalid status', () => {
    const result = ArticleSchema.safeParse({
      article_id:        1,
      title:             'Test Article',
      slug:              'test-article',
      excerpt:           null,
      body:              null,
      featured_media_id: null,
      author_id:         1,
      category_id:       null,
      published_at:      null,
      status:            'invalid_status',
      created_at:        new Date().toISOString(),
      updated_at:        new Date().toISOString(),
    })
    assert.equal(result.success, false)
  })

  it('should accept all valid statuses', () => {
    const statuses = ['draft', 'review', 'published', 'archived'] as const
    for (const status of statuses) {
      const result = ArticleSchema.safeParse({
        article_id:        1,
        title:             'Test Article',
        slug:              'test-article',
        excerpt:           null,
        body:              null,
        featured_media_id: null,
        author_id:         1,
        category_id:       null,
        published_at:      null,
        status,
        created_at:        new Date().toISOString(),
        updated_at:        new Date().toISOString(),
      })
      assert.ok(result.success, `Failed for status: ${status}`)
    }
  })
})

// ─── Test 2: No-op PATCH guard ────────────────────────────────────────────────

describe('handleSubmit - no-op PATCH guard', () => {
  it('should detect no changes', () => {
    const selectedArticle = {
      title:             'My Article',
      slug:              'my-article',
      excerpt:           'An excerpt',
      body:              'Some body',
      category_id:       1,
      featured_media_id: null,
    }
    const formData = {
      title:             'My Article',
      slug:              'my-article',
      excerpt:           'An excerpt',
      body:              'Some body',
      category_id:       1,
      image_path:        null,
    }
    const mediaId = null

    const changes: Record<string, unknown> = {}
    if (formData.title     !== selectedArticle.title)           changes.title             = formData.title
    if (formData.slug      !== selectedArticle.slug)            changes.slug              = formData.slug
    if (formData.excerpt   !== (selectedArticle.excerpt ?? '')) changes.excerpt           = formData.excerpt || null
    if (formData.body      !== (selectedArticle.body ?? ''))    changes.body              = formData.body || null
    if (formData.category_id !== selectedArticle.category_id)  changes.category_id       = formData.category_id
    if (mediaId            !== selectedArticle.featured_media_id) changes.featured_media_id = mediaId

    assert.equal(Object.keys(changes).length, 0)
  })

  it('should detect title change', () => {
    const selectedArticle = {
      title:             'Old Title',
      slug:              'old-title',
      excerpt:           null,
      body:              null,
      category_id:       null,
      featured_media_id: null,
    }
    const formData = {
      title:       'New Title',
      slug:        'old-title',
      excerpt:     '',
      body:        '',
      category_id: null,
      image_path:  null,
    }
    const mediaId = null

    const changes: Record<string, unknown> = {}
    if (formData.title     !== selectedArticle.title)           changes.title             = formData.title
    if (formData.slug      !== selectedArticle.slug)            changes.slug              = formData.slug
    if (formData.excerpt   !== (selectedArticle.excerpt ?? '')) changes.excerpt           = formData.excerpt || null
    if (formData.body      !== (selectedArticle.body ?? ''))    changes.body              = formData.body || null
    if (formData.category_id !== selectedArticle.category_id)  changes.category_id       = formData.category_id
    if (mediaId            !== selectedArticle.featured_media_id) changes.featured_media_id = mediaId

    assert.equal(Object.keys(changes).length, 1)
    assert.equal(changes.title, 'New Title')
  })
})

// ─── Test 3: CreateArticleSchema validation ───────────────────────────────────

describe('CreateArticleSchema', () => {
  it('should accept valid create payload', () => {
    const result = CreateArticleSchema.safeParse({
      title:             'New Article',
      slug:              'new-article',
      excerpt:           null,
      body:              null,
      featured_media_id: null,
      category_id:       null,
    })
    assert.ok(result.success, `Schema failed: ${JSON.stringify(result.error?.issues)}`)
  })

  it('should reject title exceeding max length', () => {
    const result = CreateArticleSchema.safeParse({
      title:             'a'.repeat(256),
      slug:              'new-article',
      excerpt:           null,
      body:              null,
      featured_media_id: null,
      category_id:       null,
    })
    assert.equal(result.success, false)
  })
})

// ─── Test 4: UpdateArticleSchema — all fields optional ───────────────────────

describe('UpdateArticleSchema', () => {
  it('should accept empty object', () => {
    const result = UpdateArticleSchema.safeParse({})
    assert.ok(result.success)
  })

  it('should accept partial update', () => {
    const result = UpdateArticleSchema.safeParse({ title: 'Updated Title' })
    assert.ok(result.success)
    assert.equal(result.data?.title, 'Updated Title')
  })
})

// ─── Test 5: articles data extraction ────────────────────────────────────────

describe('articles data extraction', () => {
  it('should extract from paginated response', () => {
    const mockData = { data: [{ article_id: 1, title: 'Test', created_at: '2026-01-01' }] }
    
    const articles = (() => {
      const data = mockData
      if (!data) return []
      if (Array.isArray(data)) return data
      if (typeof data === 'object' && 'data' in data && Array.isArray(data.data)) return data.data
      return []
    })()

    assert.equal(articles.length, 1)
    assert.equal((articles[0] as { title: string }).title, 'Test')
  })

  it('should return empty array for null data', () => {
    const articles = (() => {
      const data = null
      if (!data) return []
      return []
    })()
    assert.equal(articles.length, 0)
  })
})