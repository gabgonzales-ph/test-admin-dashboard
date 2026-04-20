import { Elysia } from 'elysia'
import { authMiddleware, requireAdminOrUploader } from '@/backend/middleware/auth'
import { successResponse } from '@/backend/utils/response'
import { auditHelpers } from '@/backend/middleware/audit'
import { authenticatedSupabase } from '../config/database'

export const uploadRoutes = new Elysia({ prefix: '/upload' })
  .use(authMiddleware)
  .use(requireAdminOrUploader())
  .post('/banners', async ({ body, user }) => {
    const formData = body as FormData
    const file = formData.get('file') as File

    if (!file) {
      throw new Error('No file provided')
    }

    // Validate file type
    if (!file.type.startsWith('image/')) {
      throw new Error('Only image files are allowed')
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024
    if (file.size > maxSize) {
      throw new Error('File size must be less than 5MB')
    }

    try {
      // Generate unique filename
      const timestamp = Date.now()
      const randomString = Math.random().toString(36).substring(2, 15)
      const fileExt = file.name.split('.').pop()
      const fileName = `banner-${timestamp}-${randomString}.${fileExt}`
      const filePath = `banners/${fileName}`

      // Convert File to ArrayBuffer
      const arrayBuffer = await file.arrayBuffer()
      const buffer = new Uint8Array(arrayBuffer)

      // Upload to Supabase Storage
      const { data, error } = await authenticatedSupabase.storage
        .from('banners')
        .upload(filePath, buffer, {
          contentType: file.type,
          cacheControl: '3600',
          upsert: false,
        })

      if (error) {
        console.error('Upload error:', error)
        throw new Error(error.message)
      }

      // Get signed URL with 30 days expiry
      const expiresIn = 30 * 24 * 60 * 60 // 30 days in seconds
      const { data: signedUrlData } = await authenticatedSupabase.storage
        .from('banners')
        .createSignedUrl(data.path, expiresIn)

      if (!signedUrlData) {
        throw new Error('Failed to generate signed URL')
      }

      // Log file upload
      await auditHelpers.logFileUpload(user.userId, 'image', data.path)

      return successResponse(
        {
          path: data.path,
          url: signedUrlData.signedUrl,
          fileName: fileName,
        },
        'File uploaded successfully'
      )
    } catch (error) {
      console.error('Upload exception:', error)
      throw new Error(error instanceof Error ? error.message : 'Upload failed')
    }
  })
  // Delete file from storage - ONLY admins
  .delete('/:bucket/:path', async ({ params, user }) => {
    const { bucket, path } = params

    // Validate bucket name
    const allowedBuckets = ['documents', 'banners', 'media']
    if (!allowedBuckets.includes(bucket)) {
      throw new Error('Invalid bucket name')
    }

    try {
      const { error } = await authenticatedSupabase.storage
        .from(bucket)
        .remove([path])

      if (error) {
        throw new Error(error.message)
      }

      // Log audit action
      await auditHelpers.logUserAction(
        user.userId,
        'DELETE',
        'file',
        0,
        { bucket, path }
      )

      return successResponse(null, 'File deleted successfully')
    } catch (error) {
      console.error('Delete exception:', error)
      throw new Error(error instanceof Error ? error.message : 'Delete failed')
    }
  })