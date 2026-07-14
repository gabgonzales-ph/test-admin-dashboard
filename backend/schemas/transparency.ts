import { supabase } from '@/lib/supabase/client'
import { z } from 'zod'

/**
 * Valid categories for transparency documents.
 */
export const TRANSPARENCY_CATEGORIES = [
  'city-ordinance-&-resolution',
  'executive-order',
  'bids-awards',
  'financial-aid',
  'full-disclosure',
] as const

/**
 * Maps frontend categories to their respective storage subfolders
 * (all live under the `documents` bucket, `transparency/` prefix).
 */
export const CATEGORY_FOLDER_MAP: Record<string, string> = {
  'city-ordinance-&-resolution': 'city ordinances & resolution',
  'executive-order': 'executive_orders',
  'bids-awards': 'bids_awards',
  'financial-aid': 'financial_aid',
  'full-disclosure': 'full_disclosure',
}

/**
 * Zod Schema for creating a new transparency document.
 */
export const CreateTransparencyDocumentSchema = z.object({
  category: z.enum(TRANSPARENCY_CATEGORIES),
  title: z.string().min(1, 'Title is required'),
  date_passed: z.string().refine((date) => !isNaN(Date.parse(date)), {
    message: 'Invalid date format',
  }),
  document_path: z.string().min(1, 'Document path is required'),
  status: z.enum(['active', 'repealed']).default('active'),
})

/**
 * Zod Schema for updating an existing transparency document.
 */
export const UpdateTransparencyDocumentSchema = CreateTransparencyDocumentSchema.partial()

/**
 * Uploads a transparency document to the `documents` bucket, under
 * `transparency/<category-folder>/<generated-filename>`.
 */
export async function uploadTransparencyDocument(file: File, category: string) {
  try {
    const bucket = 'documents'
    const folder = CATEGORY_FOLDER_MAP[category] || 'others'
    const fileExt = file.name.split('.').pop()
    const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`
    const filePath = `transparency/${folder}/${fileName}`

    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
      })

    if (error) throw error

    return { success: true, path: data.path }
  } catch (error: any) {
    console.error('Upload Error:', error.message)
    return { success: false, error: error.message }
  }
}