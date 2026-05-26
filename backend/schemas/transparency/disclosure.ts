import { supabase } from '@/lib/supabase/client'
 import { z } from 'zod'

/**
 * Valid categories for disclosure documents.
 */
export const DISCLOSURE_CATEGORIES = [
  'city-ordinance',
  'city-resolution',
  'executive-order',
  'bids-awards',
  'financial-aid',
  'full-disclosure',       // ← add this
] as const

/**
 * Maps frontend categories to their respective Supabase storage folders.
 */
export const CATEGORY_FOLDER_MAP: Record<string, string> = {
  'city-ordinance': 'ordinances',
  'city-resolution': 'resolutions',
  'executive-order': 'executive_orders',
  'bids-awards': 'bids_awards',
  'financial-aid': 'financial_aid',
  'full-disclosure': 'full_disclosure',  // ← add this
}

/**
 * Zod Schema for creating a new disclosure document.
 */
export const CreateDisclosureDocumentSchema = z.object({
  category: z.enum(DISCLOSURE_CATEGORIES),
  title: z.string().min(1, 'Title is required'),
  date_passed: z.string().refine((date) => !isNaN(Date.parse(date)), {
    message: 'Invalid date format',
  }),
  document_path: z.string().min(1, 'Document path is required'),
  status: z.enum(['active', 'repealed']).default('active'),
})

/**
 * Zod Schema for updating an existing disclosure document.
 */
export const UpdateDisclosureDocumentSchema = CreateDisclosureDocumentSchema.partial()

export async function uploadDisclosureDocument(file: File, category: string) {
  try {
    const bucket = 'disclosure'
    const folder = CATEGORY_FOLDER_MAP[category] || 'others'
    const fileExt = file.name.split('.').pop()
    const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`
    const filePath = `${folder}/${fileName}`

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