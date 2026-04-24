import { ApiResponse } from './types';

/**
 * A helper function to make fetch requests to the API.
 * @template T The expected data type from the response.
 * @param endpoint The API endpoint to request (e.g., '/users').
 * @param options The standard fetch RequestInit options.
 * @returns A promise that resolves to the API response.
 */
export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`/api${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    throw data;
  }

  return data;
}