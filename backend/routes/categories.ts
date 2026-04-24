// backend/routes/categories.ts
import { Elysia, t } from 'elysia'
import { authenticatedSupabase, supabase } from '@/backend/config/database'
import { authMiddleware, requireAdminOrPublisher } from '@/backend/middleware/auth'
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

    // Build count query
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

    if (countError) {
      throw new Error('Failed to fetch category count')
    }

    // Build data query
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

    if (error) {
      throw new Error('Failed to fetch categories')
    }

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

    if (error) {
      throw new Error('Failed to fetch root categories')
    }

    return successResponse(data || [])
  })

  // Public route - Get category tree (hierarchical structure)
  .get('/tree', async () => {
    // Get all categories
    const { data: allCategories, error } = await supabase
      .from('categories')
      .select('*')
      .order('name', { ascending: true })

    if (error) {
      throw new Error('Failed to fetch categories')
    }

    // Build tree structure
    const categoryMap = new Map<number, CategoryTree>()
    const rootCategories: CategoryTree[] = []

    // First pass: create map of all categories with empty children
    allCategories?.forEach((category) => {
      categoryMap.set(category.category_id, { ...category, children: [] })
    })

    // Second pass: build tree
    allCategories?.forEach((category) => {
      const categoryWithChildren = categoryMap.get(category.category_id)!

      if (category.parent_category_id === null) {
        rootCategories.push(categoryWithChildren)
      } else {
        const parent = categoryMap.get(category.parent_category_id)
        if (parent) {
          parent.children.push(categoryWithChildren)
        }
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

    if (error || !data) {
      throwNotFoundError('Category')
    }

    return successResponse(data)
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Public route - Get category by slug
  .get('/slug/:slug', async ({ params }) => {
    const { slug } = params

    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .eq('slug', slug)
      .single()

    if (error || !data) {
      throwNotFoundError('Category')
    }

    return successResponse(data)
  }, {
    params: t.Object({
      slug: t.String()
    })
  })

  // Public route - Get subcategories of a category
  .get('/:id/subcategories', async ({ params, query }) => {
    const categoryId = parseInt(params.id)
    const page = parseInt(query.page as string) || 1
    const limit = parseInt(query.limit as string) || 10

    // Verify parent category exists
    const { data: parentExists } = await supabase
      .from('categories')
      .select('category_id')
      .eq('category_id', categoryId)
      .single()

    if (!parentExists) {
      throwNotFoundError('Parent category')
    }

    // Get total count
    const { count, error: countError } = await supabase
      .from('categories')
      .select('*', { count: 'exact', head: true })
      .eq('parent_category_id', categoryId)

    if (countError) {
      throw new Error('Failed to fetch subcategory count')
    }

    // Get paginated data
    const from = (page - 1) * limit
    const to = page * limit - 1

    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .eq('parent_category_id', categoryId)
      .order('name', { ascending: true })
      .range(from, to)

    if (error) {
      throw new Error('Failed to fetch subcategories')
    }

    return formatPaginationResponse({
      data: (data || []) as unknown[],
      page,
      limit,
      total: count || 0
    })
  }, {
    params: t.Object({
      id: t.String()
    })
  })

  // Protected routes - Require authentication
  .use(authMiddleware)
  .use(requireAdminOrPublisher()) // This applies to all routes below

  // Create new category
  .post('/', async ({ body, user }) => {
    const validated = CreateCategorySchema.parse(body)

    // Check if slug already exists
    const { data: existingCategories } = await authenticatedSupabase
      .from('categories')
      .select('category_id')
      .eq('slug', validated.slug)

    if (existingCategories && existingCategories.length > 0) {
      throwValidationError('Category with this slug already exists')
    }

    // If parent_category_id is provided, verify it exists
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

    
    // Create category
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

    if (error || !data) {
      throw new Error('Failed to create category')
    }

    if (error || !data) {
  console.log('Category insert error:', error)
  throw new Error('Failed to create category')
}

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'CREATE',
      'category',
      data.category_id,
      {
        created_by: user.userId,
        name: validated.name,
        slug: validated.slug
      }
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
    const categoryId = parseInt(params.id)
    const validated = UpdateCategorySchema.parse(body)

    // Check if category exists
    const { data: currentCategory, error: fetchError } = await authenticatedSupabase
      .from('categories')
      .select('*')
      .eq('category_id', categoryId)
      .single()

    if (fetchError || !currentCategory) {
      throwNotFoundError('Category')
    }

    // Check if slug is being changed and if it's already taken
    if (validated.slug && validated.slug !== currentCategory.slug) {
      const { data: existingCategories } = await authenticatedSupabase
        .from('categories')
        .select('category_id')
        .eq('slug', validated.slug)

      if (existingCategories && existingCategories.length > 0) {
        throwValidationError('Category with this slug already exists')
      }
    }

    // If parent_category_id is being changed, verify it exists and prevent circular references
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

        // Check if the new parent is a descendant of this category (would create circular reference)
        const isDescendant = await checkIsDescendant(validated.parent_category_id, categoryId)
        if (isDescendant) {
          throwValidationError('Cannot set parent to a descendant category (would create circular reference)')
        }
      }
    }

    // Build update object
    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString()
    }
    if (validated.name) updateData.name = validated.name
    if (validated.parent_category_id !== undefined) updateData.parent_category_id = validated.parent_category_id
    if (validated.description !== undefined) updateData.description = validated.description
    if (validated.slug) updateData.slug = validated.slug

    // Update category
    const { data, error } = await authenticatedSupabase
      .from('categories')
      .update(updateData)
      .eq('category_id', categoryId)
      .select('*')
      .single()

    if (error || !data) {
      throw new Error('Failed to update category')
    }

    // Log audit action
    await auditHelpers.logUserAction(
      user.userId,
      'UPDATE',
      'category',
      categoryId,
      {
        updated_by: user.userId,
        changes: validated
      }
    )

    return successResponse(data, 'Category updated successfully')
  }, {
    params: t.Object({
      id: t.String()
    }),
    body: t.Object({
      name: t.Optional(t.String({ maxLength: 255 })),
      parent_category_id: t.Optional(t.Nullable(t.Number())),
      description: t.Optional(t.Nullable(t.String())),
      slug: t.Optional(t.String({ maxLength: 255 }))
    })
  })

  // Delete category
  .delete('/:id', async ({ params, user }) => {
    const categoryId = parseInt(params.id)

    // Check if category exists
    const { data: existingCategory, error: fetchError } = await authenticatedSupabase
      .from('categories')
      .select('category_id, name, slug')
      .eq('category_id', categoryId)
      .single()

    if (fetchError || !existingCategory) {
      throwNotFoundError('Category')
    }

    // Check if category has subcategories
    const { data: subcategories } = await authenticatedSupabase
      .from('categories')
      .select('category_id')
      .eq('parent_category_id', categoryId)

    if (subcategories && subcategories.length > 0) {
      throwValidationError('Cannot delete category with subcategories. Delete or reassign subcategories first.')
    }

    // Check if category is used by articles
    const { data: articles } = await authenticatedSupabase
      .from('articles')
      .select('article_id')
      .eq('category_id', categoryId)
      .limit(1)

    if (articles && articles.length > 0) {
      throwValidationError('Cannot delete category that is used by articles. Reassign articles first.')
    }

    // Hard delete
    const { error } = await authenticatedSupabase
      .from('categories')
      .delete()
      .eq('category_id', categoryId)

    if (error) {
      throw new Error('Failed to delete category')
    }

    // Log audit action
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
    params: t.Object({
      id: t.String()
    })
  })

// Helper function to check if a category is a descendant of another
async function checkIsDescendant(potentialDescendantId: number, ancestorId: number): Promise<boolean> {
  const { data: category } = await authenticatedSupabase
    .from('categories')
    .select('parent_category_id')
    .eq('category_id', potentialDescendantId)
    .single()

  if (!category || !category.parent_category_id) {
    return false
  }

  if (category.parent_category_id === ancestorId) {
    return true
  }

  return checkIsDescendant(category.parent_category_id, ancestorId)
}
