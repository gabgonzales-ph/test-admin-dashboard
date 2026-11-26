// hooks/apiRequest.ts
import { ApiResponse } from './types';
import { authClient } from '@/lib/betterAuth/auth-client';

let redirectingToLogin = false;

/**
 * Shared response handling for apiRequest / apiUpload.
 *
 * On a 401 (browser only) we confirm with Better Auth whether the session is
 * really gone before redirecting. A 401 can also come from a valid session,
 * e.g. a wrong current password, so we must not log the user out blindly.
 * Window-focus session refetch is disabled, so this is how a stale tab
 * discovers an expired session.
 */
async function handleResponse<T>(response: Response): Promise<ApiResponse<T>> {
  // Tolerate non-JSON bodies (e.g. a 502 HTML page) instead of a SyntaxError.
  const data = await response.json().catch(() => null);

  if (response.ok) {
    return data as ApiResponse<T>;
  }

  if (
    response.status === 401 &&
    typeof window !== 'undefined' &&
    !redirectingToLogin &&
    !window.location.pathname.startsWith('/login')
  ) {
    try {
      const { data: session } = await authClient.getSession();
      if (!session?.user && !redirectingToLogin) {
        redirectingToLogin = true;
        window.location.assign('/login?reason=absolute_timeout');
      }
    } catch {
      // Could not verify the session; fall through and surface the original error.
    }
  }

  throw data ?? { message: response.statusText, status: response.status };
}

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

  return handleResponse<T>(response);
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

  return handleResponse<T>(response);
};