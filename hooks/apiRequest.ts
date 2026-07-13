// hooks/apiRequest.ts
import { ApiResponse } from './types';

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
  serverCookies?: string   // pass from next/headers on server-side calls
): Promise<ApiResponse<T>> {

  const headers = new Headers(options.headers);

  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  // On server: forward the cookie header explicitly
  // On client: credentials:'include' makes the browser send it automatically
  if (serverCookies) {
    headers.set('Cookie', serverCookies);
  }

  const response = await fetch(`/api${endpoint}`, {
    ...options,
    headers,
    credentials: 'include',   // browser sends HttpOnly cookie automatically
  });

  const data = await response.json();

  if (!response.ok) {
    throw data;
  }

  return data;
}

/**
 * For file uploads (multipart/form-data). Does NOT set a Content-Type header —
 * the browser sets it automatically (with the correct boundary) when the body
 * is a FormData instance. Setting it manually breaks multipart parsing.
 */
export async function apiUpload<T>(
  endpoint: string,
  formData: FormData,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const headers = new Headers(options.headers);

  // Let the browser generate the multipart boundary.
  headers.delete("Content-Type");

  const response = await fetch(`/api${endpoint}`, {
    ...options,
    method: options.method || "POST",
    headers,
    body: formData,
    credentials: "include",
  });

  const data = await response.json();

  if (!response.ok) {
    throw data;
  }

  return data;
}