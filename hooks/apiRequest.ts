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