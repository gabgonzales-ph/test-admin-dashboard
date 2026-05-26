import { createClient } from '@supabase/supabase-js'

const storageClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export interface UploadResult {
  success: boolean
  url?: string   // signed URL (private buckets)
  path?: string  // storage path (public buckets)
  error?: string
}

/**
 * Maps frontend categories to their respective Supabase storage folders.
 * This must match the backend schema exactly.
 */
const DISCLOSURE_FOLDER_MAP: Record<string, string> = {
  'city-ordinance':   'ordinances',
  'city-resolution':  'resolutions',
  'executive-order':  'executive_orders',
  'bids-awards':      'bids_awards',
  'financial-aid':    'financial_aid',
  'full-disclosure':  'full_disclosure',
}

// ─── Core ─────────────────────────────────────────────────────────────────────

async function uploadFile(
  file: File,
  bucket: string,
  folder: string | undefined,
  allowedTypes: string[],
  maxSizeBytes: number,
  usePublicUrl: boolean
): Promise<UploadResult> {
  try {
    if (!allowedTypes.includes(file.type)) {
      return { success: false, error: `Invalid file type: ${file.type}` }
    }
    if (file.size > maxSizeBytes) {
      return { success: false, error: `File size must be less than ${maxSizeBytes / 1024 / 1024}MB` }
    }

    // Naming convention: random-timestamp.ext (Matches backend schema logic)
    const timestamp    = Date.now()
    const randomString = Math.random().toString(36).substring(2, 11)
    const fileExt      = file.name.split('.').pop()
    const fileName     = `${randomString}-${timestamp}.${fileExt}`
    const path         = folder ? `${folder}/${fileName}` : fileName

    const { data, error } = await storageClient.storage
      .from(bucket)
      .upload(path, file, { cacheControl: '3600', upsert: false })

    if (error) return { success: true, error: error.message } // Supabase error messages are strings

    if (usePublicUrl) {
      return { success: true, path: data.path }
    }

    // Signed URL — 1 year expiry (private buckets)
    const expiresIn = 365 * 24 * 60 * 60
    const { data: signedUrlData } = await storageClient.storage
      .from(bucket)
      .createSignedUrl(data.path, expiresIn)

    if (!signedUrlData) return { success: false, error: 'Failed to generate signed URL' }

    return { success: true, url: signedUrlData.signedUrl, path: data.path }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    }
  }
}

// ─── Delete helpers ───────────────────────────────────────────────────────────

export async function deleteImageFromSupabase(
  path: string,
  bucket: string = 'media'
): Promise<UploadResult> {
  try {
    const { error } = await storageClient.storage.from(bucket).remove([path])
    if (error) return { success: false, error: error.message }
    return { success: true }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    }
  }
}

export async function deleteDocumentFromSupabase(
  path: string,
  bucket: string = 'documents'
): Promise<UploadResult> {
  return deleteImageFromSupabase(path, bucket)
}

/**
 * Specifically for disclosure documents using the 'disclosure' bucket
 */
export async function deleteDisclosureFromSupabase(path: string): Promise<UploadResult> {
  return deleteImageFromSupabase(path, 'disclosure')
}

// ─── Type sets ────────────────────────────────────────────────────────────────

const IMAGE_TYPES = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml',
]
const DOC_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]

// ─── Named helpers ────────────────────────────────────────────────────────────

export async function uploadImageToSupabase(
  file: File,
  bucket: string = 'media',
  folder?: string
): Promise<UploadResult> {
  return uploadFile(file, bucket, folder, IMAGE_TYPES, 5 * 1024 * 1024, false)
}

export async function uploadDocumentToSupabase(
  file: File,
  bucket: string = 'documents',
  folder?: string
): Promise<UploadResult> {
  return uploadFile(file, bucket, folder, DOC_TYPES, 10 * 1024 * 1024, false)
}

export async function uploadArticleBanner(file: File): Promise<UploadResult> {
  return uploadImageToSupabase(file, 'media', 'banners')
}

export async function uploadArticleImage(file: File): Promise<UploadResult> {
  return uploadImageToSupabase(file, 'media', 'articles')
}

export async function uploadVacancyDocument(file: File): Promise<UploadResult> {
  if (file.type !== 'application/pdf') {
    return { success: false, error: 'Only PDF files are allowed for vacancy documents' }
  }
  return uploadFile(file, 'vacancies', undefined, ['application/pdf'], 10 * 1024 * 1024, true)
}

/**
 * Uploads a disclosure document to the correct category folder.
 * Now uses the 'disclosure' bucket to match the backend.
 */
export async function uploadDisclosureDocument(file: File, category: string): Promise<UploadResult> {
  if (file.type !== 'application/pdf') {
    return { success: false, error: 'Only PDF files are allowed for disclosure documents' }
  }

  const folder = DISCLOSURE_FOLDER_MAP[category] || 'others'
  
  return uploadFile(
    file, 
    'disclosure', // Correct bucket name
    folder,       // Correct category-based folder
    ['application/pdf'], 
    10 * 1024 * 1024, 
    true
  )
}