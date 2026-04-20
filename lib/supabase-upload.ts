import { authenticatedSupabase } from '@/backend/config/database';

export interface UploadResult {
  success: boolean;
  url?: string;
  path?: string;
  error?: string;
}

/**
 * Upload an image file to Supabase Storage and get a signed URL.
 * @param file - The image file to upload
 * @param bucket - The storage bucket name
 * @param folder - Optional folder within the bucket
 * @returns UploadResult with the signed URL
 */
export async function uploadImageToSupabase(
  file: File,
  bucket: string = 'media',
  folder?: string
): Promise<UploadResult> {
  try {
    // Validate file type
    if (!file.type.startsWith('image/')) {
      return {
        success: false,
        error: 'File must be an image',
      };
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024; // 5MB
    if (file.size > maxSize) {
      return {
        success: false,
        error: 'File size must be less than 5MB',
      };
    }

    // Generate unique filename
    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(2, 15);
    const fileExt = file.name.split('.').pop();
    const fileName = `${timestamp}-${randomString}.${fileExt}`;
    
    const path = folder ? `${folder}/${fileName}` : fileName;

    // Upload to Supabase Storage
    const { data, error } = await authenticatedSupabase.storage
      .from(bucket)
      .upload(path, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (error) {
      console.error('Upload error:', error);
      return {
        success: false,
        error: error.message,
      };
    }

    // Get signed URL with a long expiry (e.g., 1 year)
    const expiresIn = 365 * 24 * 60 * 60; // 1 year in seconds
    
    const { data: signedUrlData } = await authenticatedSupabase.storage
      .from(bucket)
      .createSignedUrl(data.path, expiresIn);

    if (!signedUrlData) {
      return {
        success: false,
        error: 'Failed to generate signed URL',
      };
    }

    return {
      success: true,
      url: signedUrlData.signedUrl,
      path: data.path, // Return path as well for deletion purposes
    };
  } catch (error) {
    console.error('Upload exception:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}
/**
 * Upload a document file (PDF, DOC, XLS) to Supabase Storage
 * @param file - The document file to upload
 * @param bucket - The storage bucket name (default: 'documents')
 * @param folder - Optional folder within the bucket
 * @returns UploadResult with the public URL
 */
export async function uploadDocumentToSupabase(
  file: File,
  bucket: string = 'documents',
  folder?: string
): Promise<UploadResult> {
  try {
    // Validate file type
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ];
    
    if (!allowedTypes.includes(file.type)) {
      return {
        success: false,
        error: 'File must be a PDF, DOC, or XLS document',
      };
    }

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      return {
        success: false,
        error: 'File size must be less than 10MB',
      };
    }

    // Generate unique filename
    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(2, 15);
    const fileExt = file.name.split('.').pop();
    const fileName = `${timestamp}-${randomString}.${fileExt}`;
    
    // Create path with optional folder
    const path = folder ? `${folder}/${fileName}` : fileName;

    // Upload to Supabase Storage
    const { data, error } = await authenticatedSupabase.storage
      .from(bucket)
      .upload(path, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (error) {
      console.error('Upload error:', error);
      return {
        success: false,
        error: error.message,
      };
    }

    // *** UPDATED: Get a signed URL instead of a public URL ***
    const expiresIn = 365 * 24 * 60 * 60; // 1 year in seconds
    
    const { data: signedUrlData } = await authenticatedSupabase.storage
      .from(bucket)
      .createSignedUrl(data.path, expiresIn);

    if (!signedUrlData) {
      return {
        success: false,
        error: 'Failed to generate signed URL',
      };
    }

    return {
      success: true,
      url: signedUrlData.signedUrl,
      path: data.path,
    };
  } catch (error) {
    console.error('Upload exception:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}

/**
 * Delete an image from Supabase Storage
 * @param path - The file path in storage
 * @param bucket - The storage bucket name
 */
export async function deleteImageFromSupabase(
  path: string,
  bucket: string = 'banners'
): Promise<UploadResult> {
  try {
    const { error } = await authenticatedSupabase.storage
      .from(bucket)
      .remove([path]);

    if (error) {
      return {
        success: false,
        error: error.message,
      };
    }

    return {
      success: true,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}

/**
 * Delete a document from Supabase Storage
 * @param path - The file path in storage
 * @param bucket - The storage bucket name
 */
export async function deleteDocumentFromSupabase(
  path: string,
  bucket: string = 'documents'
): Promise<UploadResult> {
  return deleteImageFromSupabase(path, bucket);
}

/**
 * Upload an article banner image to /media/banners/
 * @param file - The image file to upload
 * @returns UploadResult with the public URL
 */
export async function uploadArticleBanner(file: File): Promise<UploadResult> {
  return uploadImageToSupabase(file, 'media', 'banners');
}

/**
 * Upload an article content image to /media/articles/
 * @param file - The image file to upload
 * @returns UploadResult with the public URL
 */
export async function uploadArticleImage(file: File): Promise<UploadResult> {
  return uploadImageToSupabase(file, 'media', 'articles');
}

/**
 * Upload an ordinance document to /documents/ordinances/
 * @param file - The document file to upload
 *B* @returns UploadResult with the public URL
 */
export async function uploadOrdinanceDocument(file: File): Promise<UploadResult> {
  return uploadDocumentToSupabase(file, 'documents', 'ordinances');
}