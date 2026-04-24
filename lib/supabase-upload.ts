import { createClient } from '@supabase/supabase-js'

// Standalone anon client for client-side storage uploads.
// We intentionally do NOT import authenticatedSupabase here —
// that would pull SUPABASE_SERVICE_ROLE_KEY into the browser bundle.
const storageClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export interface UploadResult {
  success: boolean;
  url?: string;
  path?: string;
  error?: string;
}

export async function uploadImageToSupabase(
  file: File,
  bucket: string = 'media',
  folder?: string
): Promise<UploadResult> {
  try {
    if (!file.type.startsWith('image/')) {
      return { success: false, error: 'File must be an image' };
    }

    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      return { success: false, error: 'File size must be less than 5MB' };
    }

    const timestamp    = Date.now();
    const randomString = Math.random().toString(36).substring(2, 15);
    const fileExt      = file.name.split('.').pop();
    const fileName     = `${timestamp}-${randomString}.${fileExt}`;
    const path         = folder ? `${folder}/${fileName}` : fileName;

    const { data, error } = await storageClient.storage
      .from(bucket)
      .upload(path, file, { cacheControl: '3600', upsert: false });

    if (error) {
      console.error('Upload error:', error);
      return { success: false, error: error.message };
    }

    const expiresIn = 365 * 24 * 60 * 60;
    const { data: signedUrlData } = await storageClient.storage
      .from(bucket)
      .createSignedUrl(data.path, expiresIn);

    if (!signedUrlData) {
      return { success: false, error: 'Failed to generate signed URL' };
    }

    return { success: true, url: signedUrlData.signedUrl, path: data.path };
  } catch (error) {
    console.error('Upload exception:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}

export async function uploadDocumentToSupabase(
  file: File,
  bucket: string = 'documents',
  folder?: string
): Promise<UploadResult> {
  try {
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];

    if (!allowedTypes.includes(file.type)) {
      return { success: false, error: 'File must be a PDF, DOC, or XLS document' };
    }

    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      return { success: false, error: 'File size must be less than 10MB' };
    }

    const timestamp    = Date.now();
    const randomString = Math.random().toString(36).substring(2, 15);
    const fileExt      = file.name.split('.').pop();
    const fileName     = `${timestamp}-${randomString}.${fileExt}`;
    const path         = folder ? `${folder}/${fileName}` : fileName;

    const { data, error } = await storageClient.storage
      .from(bucket)
      .upload(path, file, { cacheControl: '3600', upsert: false });

    if (error) {
      console.error('Upload error:', error);
      return { success: false, error: error.message };
    }

    const expiresIn = 365 * 24 * 60 * 60;
    const { data: signedUrlData } = await storageClient.storage
      .from(bucket)
      .createSignedUrl(data.path, expiresIn);

    if (!signedUrlData) {
      return { success: false, error: 'Failed to generate signed URL' };
    }

    return { success: true, url: signedUrlData.signedUrl, path: data.path };
  } catch (error) {
    console.error('Upload exception:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}

export async function deleteImageFromSupabase(
  path: string,
  bucket: string = 'media'
): Promise<UploadResult> {
  try {
    const { error } = await storageClient.storage.from(bucket).remove([path]);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}

export async function deleteDocumentFromSupabase(
  path: string,
  bucket: string = 'documents'
): Promise<UploadResult> {
  return deleteImageFromSupabase(path, bucket);
}

export async function uploadArticleBanner(file: File): Promise<UploadResult> {
  return uploadImageToSupabase(file, 'media', 'banners');
}

export async function uploadArticleImage(file: File): Promise<UploadResult> {
  return uploadImageToSupabase(file, 'media', 'articles');
}

export async function uploadOrdinanceDocument(file: File): Promise<UploadResult> {
  return uploadDocumentToSupabase(file, 'documents', 'ordinances');
}

export async function uploadVacancyDocument(file: File): Promise<UploadResult> {
  if (file.type !== 'application/pdf') {
    return { success: false, error: 'Only PDF files are allowed for vacancy documents' };
  }
  return uploadDocumentToSupabase(file, 'vacancies');
}