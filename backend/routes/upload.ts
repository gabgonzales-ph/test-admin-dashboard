import { Elysia } from 'elysia'
import { authMiddleware, requireAdminOrUploader, assertUser } from '@/backend/middleware/auth'
import { successResponse } from '@/backend/utils/response'
import { auditHelpers } from '@/backend/middleware/audit'
import { authenticatedSupabase } from '../config/database'

export const uploadRoutes = new Elysia({ prefix: '/upload' })
  .use(authMiddleware)
  .use(requireAdminOrUploader())

  .post('/banners', async ({ body, user }) => {
    assertUser(user)
    const formData = body as FormData
    const file = formData.get('file') as File

    if (!file) throw new Error('No file provided')
    if (!file.type.startsWith('image/')) throw new Error('Only image files are allowed')
    if (file.size > 5 * 1024 * 1024) throw new Error('File size must be less than 5MB')

    try {
      const timestamp = Date.now()
      const randomString = Math.random().toString(36).substring(2, 15)
      const fileExt = file.name.split('.').pop()
      const fileName = `banner-${timestamp}-${randomString}.${fileExt}`
      const filePath = `banners/${fileName}`

      const arrayBuffer = await file.arrayBuffer()
      const buffer = new Uint8Array(arrayBuffer)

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

      const expiresIn = 30 * 24 * 60 * 60
      const { data: signedUrlData } = await authenticatedSupabase.storage
        .from('banners')
        .createSignedUrl(data.path, expiresIn)

      if (!signedUrlData) throw new Error('Failed to generate signed URL')

      await auditHelpers.logFileUpload(user.userId, 'image', data.path)

      return successResponse(
        { path: data.path, url: signedUrlData.signedUrl, fileName },
        'File uploaded successfully'
      )
    } catch (error) {
      console.error('Upload exception:', error)
      throw new Error(error instanceof Error ? error.message : 'Upload failed')
    }
  })

  .delete('/:bucket/:path', async ({ params, user }) => {
    assertUser(user)
    const { bucket, path } = params

    const allowedBuckets = ['documents', 'banners', 'media']
    if (!allowedBuckets.includes(bucket)) throw new Error('Invalid bucket name')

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