// backend/routes/categories.ts
import { Elysia, t } from 'elysia'

// 1. Get the public client from the new safe location
import { supabase } from '@/lib/supabase/client' 

// 2. Get the admin/authenticated client from the server-only config
import { authenticatedSupabase } from '@/backend/config/database'

import { authMiddleware, requirePermission, assertUser } from '@/backend/middleware/auth'
import { auditHelpers } from '@/backend/middleware/audit'
import { errorHandler, throwValidationError, throwNotFoundError } from '@/backend/middleware/error'
import {
  CreateCategorySchema,
  UpdateCategorySchema,
  type Category
} from '@/backend/schemas/categories'
import { successResponse } from '@/backend/utils/response'
import { formatPaginationResponse } from '@/backend/utils/helpers'

type CategoryTree = Category & { children: CategoryTree[] }

export const categoryRoutes = new Elysia({ prefix: '/categories' })
  .use(errorHandler)

  // Public routes - Get all categories
  .get('/', async ({ query }) => {
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 10
    const search = query.search as string
    const parentCategoryId = query.parent_category_id as string

    let countQuery = supabase
      .from('categories')
      .select('*', { count: 'exact', head: true })

    if (search) {
      countQuery = countQuery.or(`name.ilike.%${search}%,description.ilike.%${search}%`)
    }
    if (parentCategoryId) {
      if (parentCategoryId === 'null') {
        countQuery = countQuery.is('parent_category_id', null)
      } else {
        countQuery = countQuery.eq('parent_category_id', parseInt(parentCategoryId))
      }
    }

    const { count, error: countError } = await countQuery
    if (countError) throw new Error('Failed to fetch category count')

    const from = (page - 1) * limit
    const to = page * limit - 1

    let dataQuery = supabase
      .from('categories')
      .select('*')
      .order('name', { ascending: true })
      .range(from, to)

    if (search) {
      dataQuery = dataQuery.or(`name.ilike.%${search}%,description.ilike.%${search}%`)
    }
    if (parentCategoryId) {
      if (parentCategoryId === 'null') {
        dataQuery = dataQuery.is('parent_category_id', null)
      } else {
        dataQuery = dataQuery.eq('parent_category_id', parseInt(parentCategoryId))
      }
    }

    const { data, error } = await dataQuery
    if (error) throw new Error('Failed to fetch categories')

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  })

  // Public route - Get all root categories (no parent)
  .get('/root', async () => {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .is('parent_category_id', null)
      .order('name', { ascending: true })

    if (error) throw new Error('Failed to fetch root categories')

    return successResponse(data || [])
  })

  // Public route - Get category tree (hierarchical structure)
  .get('/tree', async () => {
    const { data: allCategories, error } = await supabase
      .from('categories')
      .select('*')
      .order('name', { ascending: true })

    if (error) throw new Error('Failed to fetch categories')

    const categoryMap = new Map<number, CategoryTree>()
    const rootCategories: CategoryTree[] = []

    allCategories?.forEach((category) => {
      categoryMap.set(category.category_id, { ...category, children: [] })
    })

    allCategories?.forEach((category) => {
      const categoryWithChildren = categoryMap.get(category.category_id)!
      if (category.parent_category_id === null) {
        rootCategories.push(categoryWithChildren)
      } else {
        const parent = categoryMap.get(category.parent_category_id)
        if (parent) parent.children.push(categoryWithChildren)
      }
    })

    return successResponse(rootCategories)
  })

  // Public route - Get single category by ID
  .get('/:id', async ({ params }) => {
    const categoryId = parseInt(params.id)

    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .eq('category_id', categoryId)
      .single()

    if (error || !data) throwNotFoundError('Category')

    return successResponse(data)
  }, {
    params: t.Object({ id: t.String() })
  })

  // Public route - Get category by slug
  .get('/slug/:slug', async ({ params }) => {
    const { slug } = params

    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .eq('slug', slug)
      .single()

    if (error || !data) throwNotFoundError('Category')

    return successResponse(data)
  }, {
    params: t.Object({ slug: t.String() })
  })

  // Public route - Get subcategories of a category
  .get('/:id/subcategories', async ({ params, query }) => {
    const categoryId = parseInt(params.id)
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 10

    const { data: parentExists } = await supabase
      .from('categories')
      .select('category_id')
      .eq('category_id', categoryId)
      .single()

    if (!parentExists) throwNotFoundError('Parent category')

    const { count, error: countError } = await supabase
      .from('categories')
      .select('*', { count: 'exact', head: true })
      .eq('parent_category_id', categoryId)

    if (countError) throw new Error('Failed to fetch subcategory count')

    const from = (page - 1) * limit
    const to = page * limit - 1

    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .eq('parent_category_id', categoryId)
      .order('name', { ascending: true })
      .range(from, to)

    if (error) throw new Error('Failed to fetch subcategories')

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  }, {
    params: t.Object({ id: t.String() })
  })

  // Protected routes - Require authentication
  .use(authMiddleware)
  .use(requirePermission('categories'))

  // Create new category
  .post('/', async ({ body, user }) => {
    assertUser(user)
    const validated = CreateCategorySchema.parse(body)

    const { data: existingCategories } = await authenticatedSupabase
      .from('categories')
      .select('category_id')
      .eq('slug', validated.slug)

    if (existingCategories && existingCategories.length > 0) {
      throwValidationError('Category with this slug already exists')
    }

    if (validated.parent_category_id) {
      const { data: parentExists } = await authenticatedSupabase
        .from('categories')
        .select('category_id')
        .eq('category_id', validated.parent_category_id)
        .single()

      if (!parentExists) {
        throwValidationError('Invalid parent_category_id: Parent category not found')
      }
    }

    const { data, error } = await authenticatedSupabase
      .from('categories')
      .insert({
        name: validated.name,
        parent_category_id: validated.parent_category_id,
        description: validated.description,
        slug: validated.slug,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select('*')
      .single()

    if (error || !data) throw new Error('Failed to create category')

    await auditHelpers.logUserAction(
      user.userId,
      'CREATE',
      'category',
      data.category_id,
      { created_by: user.userId, name: validated.name, slug: validated.slug }
    )

    return successResponse(data, 'Category created successfully')
  }, {
    body: t.Object({
      name: t.String({ maxLength: 255 }),
      parent_category_id: t.Nullable(t.Number()),
      description: t.Nullable(t.String()),
      slug: t.String({ maxLength: 255 })
    })
  })

  // Update category
  .patch('/:id', async ({ params, body, user }) => {
    assertUser(user)
    const categoryId = parseInt(params.id)
    const validated = UpdateCategorySchema.parse(body)

    const { data: currentCategory, error: fetchError } = await authenticatedSupabase
      .from('categories')
      .select('*')
      .eq('category_id', categoryId)
      .single()

    if (fetchError || !currentCategory) throwNotFoundError('Category')

    if (validated.slug && validated.slug !== currentCategory.slug) {
      const { data: existingCategories } = await authenticatedSupabase
        .from('categories')
        .select('category_id')
        .eq('slug', validated.slug)

      if (existingCategories && existingCategories.length > 0) {
        throwValidationError('Category with this slug already exists')
      }
    }

    if (validated.parent_category_id !== undefined) {
      if (validated.parent_category_id === categoryId) {
        throwValidationError('Category cannot be its own parent')
      }

      if (validated.parent_category_id !== null) {
        const { data: parentExists } = await authenticatedSupabase
          .from('categories')
          .select('category_id')
          .eq('category_id', validated.parent_category_id)
          .single()

        if (!parentExists) {
          throwValidationError('Invalid parent_category_id: Parent category not found')
        }

        const isDescendant = await checkIsDescendant(validated.parent_category_id, categoryId)
        if (isDescendant) {
          throwValidationError('Cannot set parent to a descendant category (would create circular reference)')
        }
      }
    }

    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString()
    }
    if (validated.name) updateData.name = validated.name
    if (validated.parent_category_id !== undefined) updateData.parent_category_id = validated.parent_category_id
    if (validated.description !== undefined) updateData.description = validated.description
    if (validated.slug) updateData.slug = validated.slug

    const { data, error } = await authenticatedSupabase
      .from('categories')
      .update(updateData)
      .eq('category_id', categoryId)
      .select('*')
      .single()

    if (error || !data) throw new Error('Failed to update category')

    await auditHelpers.logUserAction(
      user.userId,
      'UPDATE',
      'category',
      categoryId,
      { updated_by: user.userId, changes: validated }
    )

    return successResponse(data, 'Category updated successfully')
  }, {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      name: t.Optional(t.String({ maxLength: 255 })),
      parent_category_id: t.Optional(t.Nullable(t.Number())),
      description: t.Optional(t.Nullable(t.String())),
      slug: t.Optional(t.String({ maxLength: 255 }))
    })
  })

  // Delete category
  .delete('/:id', async ({ params, user }) => {
    assertUser(user)
    const categoryId = parseInt(params.id)

    const { data: existingCategory, error: fetchError } = await authenticatedSupabase
      .from('categories')
      .select('category_id, name, slug')
      .eq('category_id', categoryId)
      .single()

    if (fetchError || !existingCategory) throwNotFoundError('Category')

    const { data: subcategories } = await authenticatedSupabase
      .from('categories')
      .select('category_id')
      .eq('parent_category_id', categoryId)

    if (subcategories && subcategories.length > 0) {
      throwValidationError('Cannot delete category with subcategories. Delete or reassign subcategories first.')
    }

    const { data: articles } = await authenticatedSupabase
      .from('articles')
      .select('article_id')
      .eq('category_id', categoryId)
      .limit(1)

    if (articles && articles.length > 0) {
      throwValidationError('Cannot delete category that is used by articles. Reassign articles first.')
    }

    const { error } = await authenticatedSupabase
      .from('categories')
      .delete()
      .eq('category_id', categoryId)

    if (error) throw new Error('Failed to delete category')

    await auditHelpers.logUserAction(
      user.userId,
      'DELETE',
      'category',
      categoryId,
      {
        deleted_by: user.userId,
        name: existingCategory!.name,
        slug: existingCategory!.slug
      }
    )

    return successResponse(null, 'Category deleted successfully')
  }, {
    params: t.Object({ id: t.String() })
  })

// Helper function to check if a category is a descendant of another
async function checkIsDescendant(
  potentialDescendantId: number,
  ancestorId: number,
  depth = 0
): Promise<boolean> {
  if (depth > 100) throw new Error('Category hierarchy too deep')

  const { data: category } = await authenticatedSupabase
    .from('categories')
    .select('parent_category_id')
    .eq('category_id', potentialDescendantId)
    .single()

  if (!category || !category.parent_category_id) return false
  if (category.parent_category_id === ancestorId) return true

  return checkIsDescendant(category.parent_category_id, ancestorId, depth + 1)
}