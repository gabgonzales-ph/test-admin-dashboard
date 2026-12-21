import { Elysia } from 'elysia'
import { authMiddleware, requirePermission, assertUser } from '@/backend/middleware/auth'
import { successResponse } from '@/backend/utils/response'
import { auditHelpers } from '@/backend/middleware/audit'
import { authenticatedSupabase } from '../config/database'
import { AppError } from '@/backend/middleware/error'
import type { SectionKey } from '@/backend/schemas/users'
import { convertToWebp, ImageConversionError, type DimensionLimits } from '@/backend/utils/imageConversion'

// Maps conversion failures to client-facing errors so the real message reaches
// the UI instead of a generic "Internal server error".
//   TOO_LARGE   -> 413 (converted file over the byte limit)
//   UNAVAILABLE -> 503 (sharp failed to load: a server problem, not the user's)
//   anything else (bad type, bad dimensions, unreadable file) -> 400
// NOTE: assumes AppError(message, code, statusCode) and that these codes are
// accepted by your error middleware; swap in existing codes if they are not.
function toUploadError(error: ImageConversionError): AppError {
  switch (error.code) {
    case 'TOO_LARGE':
      return new AppError(error.message, 'VALIDATION_ERROR', 413)
    case 'UNAVAILABLE':
      return new AppError(error.message, 'SERVICE_UNAVAILABLE', 503)
    default:
      return new AppError(error.message, 'VALIDATION_ERROR', 400)
  }
}

// Master switch for image conversion (banners + articles).
//   true  (default): images are converted to WebP (1600px max width, quality 80).
//   false: files are uploaded exactly as received (original bytes, content type
//          and extension), with no conversion and no size cap beyond the 5MB limit.
const IMAGE_CONVERSION_ENABLED = true

// Max size of the converted WebP. Uploads that can't fit are rejected with a
// clear message. Raise these if legitimate images get rejected too often.
// Only applies when IMAGE_CONVERSION_ENABLED is true.
const BANNER_MAX_BYTES = 1024 * 1024
const ARTICLE_MAX_BYTES = 1024 * 1024

// Standard banner size is 1688 x 1251 px. Uploads must be within 20% to 200%
// of that (checked on the ORIGINAL image, before conversion). Only enforced
// when IMAGE_CONVERSION_ENABLED is true, since it relies on sharp.
const BANNER_STANDARD = { width: 1688, height: 1251 }
const BANNER_DIMENSIONS: DimensionLimits = {
  minWidth: Math.round(BANNER_STANDARD.width * 0.2),   
  minHeight: Math.round(BANNER_STANDARD.height * 0.2),  
  maxWidth: BANNER_STANDARD.width * 2,                  // 3376
  maxHeight: BANNER_STANDARD.height * 2,                // 2502
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
}

/**
 * Returns the bytes, content type and extension to store for an uploaded image.
 * Conversion on: WebP output. Conversion off: the original file, untouched.
 */
async function prepareImage(file: File, maxBytes: number, dimensions?: DimensionLimits) {
  const input = Buffer.from(await file.arrayBuffer())

  if (IMAGE_CONVERSION_ENABLED) {
    const { buffer, sizeBytes } = await convertToWebp(input, file.type, { maxBytes, dimensions })
    return { buffer, sizeBytes, contentType: 'image/webp', ext: 'webp' }
  }

  const rawExt = file.name.split('.').pop()?.toLowerCase() ?? ''
  const ext = /^[a-z0-9]{1,5}$/.test(rawExt) ? rawExt : (MIME_TO_EXT[file.type] ?? 'img')
  return { buffer: input, sizeBytes: input.length, contentType: file.type, ext }
}

export const uploadRoutes = new Elysia({ prefix: '/upload' })
  .use(authMiddleware)

  // ── /banners ─────────────────────────────────────────────────────────────
  .group('', (app) => app
    .use(requirePermission('banners'))

    .post('/banners', async ({ body, user }) => {
      assertUser(user)
      const { file } = body as { file: File }

      if (!file) throw new Error('No file provided')
      if (!file.type.startsWith('image/')) throw new Error('Only image files are allowed')
      if (file.size > 5 * 1024 * 1024) throw new Error('File size must be less than 5MB')

      try {
        // Converts to WebP when IMAGE_CONVERSION_ENABLED, otherwise passes the file through as-is.
        const { buffer, sizeBytes, contentType, ext } = await prepareImage(file, BANNER_MAX_BYTES, BANNER_DIMENSIONS)

        const timestamp = Date.now()
        const randomString = Math.random().toString(36).substring(2, 15)
        const fileName = `banner-${timestamp}-${randomString}.${ext}`
        const filePath = `banners/${fileName}`

        const { data, error } = await authenticatedSupabase.storage
          .from('media')
          .upload(filePath, buffer, {
            contentType,
            cacheControl: '31536000',
            upsert: false,
          })

        if (error) {
          console.error('Upload error:', error)
          throw new Error(error.message)
        }

        const { data: publicUrlData } = authenticatedSupabase.storage
          .from('media')
          .getPublicUrl(data.path)

        if (!publicUrlData) throw new Error('Failed to generate public URL')

        await auditHelpers.logUserAction(user.userId, 'FILE_UPLOAD', 'image', undefined, {
          file_path: data.path,
          originalSizeBytes: file.size,
          convertedSizeBytes: sizeBytes,
        })

        return successResponse(
          { path: data.path, url: publicUrlData.publicUrl, fileName },
          'File uploaded successfully'
        )
      } catch (error) {
        console.error('Upload exception:', error)
        if (error instanceof ImageConversionError) throw toUploadError(error)
        throw new Error(error instanceof Error ? error.message : 'Upload failed')
      }
    })
  )

  // ── /articles (news section) ────────────────────────────────────────────
  .group('', (app) => app
    .use(requirePermission('news'))

    .post('/articles', async ({ body, user }) => {
      assertUser(user)
      const { file } = body as { file: File }

      if (!file) throw new Error('No file provided')
      if (!file.type.startsWith('image/')) throw new Error('Only files are allowed')
      if (file.size > 5 * 1024 * 1024) throw new Error('File size must be less than 5MB')

      try {
        const { buffer, sizeBytes, contentType, ext } = await prepareImage(file, ARTICLE_MAX_BYTES)

        const timestamp = Date.now()
        const randomString = Math.random().toString(36).substring(2, 15)
        const fileName = `article-${timestamp}-${randomString}.${ext}`
        const filePath = `articles/${fileName}`

        const { data, error } = await authenticatedSupabase.storage
          .from('media')
          .upload(filePath, buffer, {
            contentType,
            cacheControl: '31536000',
            upsert: false,
          })

        if (error) {
          console.error('Upload error:', error)
          throw new Error(error.message)
        }

        const { data: publicUrlData } = authenticatedSupabase.storage
          .from('media')
          .getPublicUrl(data.path)

        if (!publicUrlData) throw new Error('Failed to generate public URL')

        await auditHelpers.logUserAction(user.userId, 'FILE_UPLOAD', 'image', undefined, {
          file_path: data.path,
          originalSizeBytes: file.size,
          convertedSizeBytes: sizeBytes,
        })

        return successResponse(
          { path: data.path, url: publicUrlData.publicUrl, fileName },
          'File uploaded successfully'
        )
      } catch (error) {
        console.error('Upload exception:', error)
        if (error instanceof ImageConversionError) throw toUploadError(error)
        throw new Error(error instanceof Error ? error.message : 'Upload failed')
      }
    })
  )

  // ── /forms (downloadable-forms section) ─────────────────────────────────
  .group('', (app) => app
    .use(requirePermission('downloadable-forms'))

    .post('/forms', async ({ body, user }) => {
      assertUser(user)
      const { file, category } = body as { file: File; category?: string }

      if (!file) throw new Error('No file provided')

      const allowedTypes = [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ]
      if (!allowedTypes.includes(file.type)) throw new Error('Unsupported file type')
      if (file.size > 10 * 1024 * 1024) throw new Error('File size must be less than 10MB')

      // Server-side category → folder mapping, mirrors the old client-side map.
      // Kept here (not trusting a client-supplied folder string) so the upload
      // path can't be redirected outside the expected forms/ subfolders.
      const FORMS_FOLDER_MAP: Record<string, string> = {
        'business-permits-licensing': 'permits_licensing',
        'city-planning-development': 'planning_development',
        'building-official': 'building_official',
        'civil-society-organizations': 'society_organizations',
        'senior-citizens-affairs': 'senior_affairs',
      }
      const subfolder = (category && FORMS_FOLDER_MAP[category]) || 'others'

      try {
        const timestamp = Date.now()
        const randomString = Math.random().toString(36).substring(2, 15)
        const fileExt = file.name.split('.').pop()
        const fileName = `${randomString}-${timestamp}.${fileExt}`
        const filePath = `forms/${subfolder}/${fileName}`

        const arrayBuffer = await file.arrayBuffer()
        const buffer = new Uint8Array(arrayBuffer)

        const { data, error } = await authenticatedSupabase.storage
          .from('documents')
          .upload(filePath, buffer, {
            contentType: file.type,
            cacheControl: '31536000',
            upsert: false,
          })

        if (error) {
          console.error('Upload error:', error)
          throw new Error(error.message)
        }

        await auditHelpers.logFileUpload(user.userId, 'document', data.path)

        return successResponse(
          { path: data.path, fileName },
          'File uploaded successfully'
        )
      } catch (error) {
        console.error('Upload exception:', error)
        throw new Error(error instanceof Error ? error.message : 'Upload failed')
      }
    })
  )

  // ── /publications ────────────────────────────────────────────────────────
  .group('', (app) => app
    .use(requirePermission('publications'))

    .post('/publications', async ({ body, user }) => {
      assertUser(user)
      const { file } = body as { file: File }

      if (!file) throw new Error('No file provided')
      if (file.type !== 'application/pdf') throw new Error('Only PDF files are allowed for publications')
      if (file.size > 10 * 1024 * 1024) throw new Error('File size must be less than 10MB')

      try {
        const timestamp = Date.now()
        const randomString = Math.random().toString(36).substring(2, 15)
        const fileExt = file.name.split('.').pop()
        const fileName = `${randomString}-${timestamp}.${fileExt}`
        const filePath = `publications/${fileName}`

        const arrayBuffer = await file.arrayBuffer()
        const buffer = new Uint8Array(arrayBuffer)

        const { data, error } = await authenticatedSupabase.storage
          .from('documents')
          .upload(filePath, buffer, {
            contentType: file.type,
            cacheControl: '31536000',
            upsert: false,
          })

        if (error) {
          console.error('Upload error:', error)
          throw new Error(error.message)
        }

        await auditHelpers.logFileUpload(user.userId, 'document', data.path)

        return successResponse(
          { path: data.path, fileName },
          'File uploaded successfully'
        )
      } catch (error) {
        console.error('Upload exception:', error)
        throw new Error(error instanceof Error ? error.message : 'Upload failed')
      }
    })
  )

  // ── /transparency ────────────────────────────────────────────────────────
  .group('', (app) => app
    .use(requirePermission('transparency'))

    .post('/transparency', async ({ body, user }) => {
      assertUser(user)
      const { file, category } = body as { file: File; category?: string }

      if (!file) throw new Error('No file provided')
      if (file.type !== 'application/pdf') throw new Error('Only PDF files are allowed for disclosure documents')
      if (file.size > 10 * 1024 * 1024) throw new Error('File size must be less than 10MB')

      const CATEGORY_FOLDER_MAP: Record<string, string> = {
        'city-ordinance-&-resolution': 'city ordinances & resolution',
        'executive-order': 'executive_orders',
        'bids-awards': 'bids_awards',
        'financial-aid': 'financial_aid',
        'full-disclosure': 'full_disclosure',
      }
      const subfolder = (category && CATEGORY_FOLDER_MAP[category]) || 'others'

      try {
        const timestamp = Date.now()
        const randomString = Math.random().toString(36).substring(2, 15)
        const fileExt = file.name.split('.').pop()
        const fileName = `${randomString}-${timestamp}.${fileExt}`
        const filePath = `transparency/${subfolder}/${fileName}`

        const arrayBuffer = await file.arrayBuffer()
        const buffer = new Uint8Array(arrayBuffer)

        const { data, error } = await authenticatedSupabase.storage
          .from('documents')
          .upload(filePath, buffer, {
            contentType: file.type,
            cacheControl: '31536000',
            upsert: false,
          })

        if (error) {
          console.error('Upload error:', error)
          throw new Error(error.message)
        }

        await auditHelpers.logFileUpload(user.userId, 'document', data.path)

        return successResponse(
          { path: data.path, fileName },
          'File uploaded successfully'
        )
      } catch (error) {
        console.error('Upload exception:', error)
        throw new Error(error instanceof Error ? error.message : 'Upload failed')
      }
    })
  )

  // ── /:bucket/:path (delete) ──────────────────────────────────────────────
  // No single section applies since bucket/path is generic across upload
  // types, so the required section is derived from the path prefix at
  // request time and checked against the caller's permissions (or admin).
  .delete('/:bucket/:path', async ({ params, user }) => {
    assertUser(user)
    const { bucket, path } = params

    const allowedBuckets = ['documents', 'media']
    if (!allowedBuckets.includes(bucket)) throw new Error('Invalid bucket name')

    const section = sectionForPath(path)
    if (user.role !== 'admin') {
      const permissions: string[] = user.permissions ?? []
      if (!section || !permissions.includes(section)) {
        throw new AppError(
          `Access denied. Required permission: ${section ?? 'unknown'}`,
          'AUTHORIZATION_ERROR',
          403,
        )
      }
    }

    try {
      const { error } = await authenticatedSupabase.storage.from(bucket).remove([path])
      if (error) throw new Error(error.message)

      await auditHelpers.logUserAction(user.userId, 'DELETE', 'file', 0, { bucket, path })

      return successResponse(null, 'File deleted successfully')
    } catch (error) {
      console.error('Delete exception:', error)
      throw new Error(error instanceof Error ? error.message : 'Delete failed')
    }
  })

// Maps a storage path's top-level folder to the permission section that
// governs it, mirroring the prefixes used by the upload routes above.
function sectionForPath(path: string): SectionKey | null {
  const prefix = path.split('/')[0]
  switch (prefix) {
    case 'banners':
      return 'banners'
    case 'articles':
      return 'news'
    case 'forms':
      return 'downloadable-forms'
    case 'publications':
      return 'publications'
    case 'transparency':
      return 'transparency'
    default:
      return null
  }
}