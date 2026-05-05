import { useCallback } from 'react';
import useApi from './useApi';
import { apiRequest } from './apiRequest';

/**
 * Hook for user login
 */
export function useLogin() {
  const apiFunction = useCallback(async (credentials: { username: string; password: string }) => {
    return apiRequest('/users/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  }, []);

  return useApi(apiFunction);
}

/**
 * Hook for user logout
 */
export function useLogout() {
  const apiFunction = useCallback(async () => {
    return apiRequest('/users/logout', {
      method: 'POST',
    });
  }, []);

  return useApi(apiFunction);
}

/**
 * Hook to fetch the currently authenticated user's profile
 */
export function useGetCurrentUser() {
  const apiFunction = useCallback(async () => {
    return apiRequest('/users/me', {
      method: 'GET',
    });
  }, []);

  return useApi(apiFunction);
}

/**
 * Hook to change the currently authenticated user's password
 */
export function useChangePassword() {
  const apiFunction = useCallback(async (passwords: { currentPassword: string; newPassword: string }) => {
    return apiRequest('/users/me/password', {
      method: 'PATCH',
      body: JSON.stringify(passwords),
    });
  }, []);

  return useApi(apiFunction);
}