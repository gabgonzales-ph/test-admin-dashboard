//admin-spc-website-main\hooks\useAuthApi.ts

import { useCallback } from 'react';
import useApi from './useApi';
import { apiRequest } from './apiRequest';

export function useLogin() {
  const apiFunction = useCallback(async (credentials: { username: string; password: string }) => {
    return apiRequest('/users/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  }, []);
  return useApi(apiFunction);
}

export function useLogout() {
  const apiFunction = useCallback(async () => {
    return apiRequest('/users/logout', {
      method: 'POST',
    });
  }, []);
  return useApi(apiFunction);
}

export function useGetCurrentUser() {
  const apiFunction = useCallback(async () => {
    return apiRequest('/users/me', {
      method: 'GET',
    });
  }, []);
  return useApi(apiFunction);
}

export function useChangePassword() {
  const apiFunction = useCallback(async (passwords: { currentPassword: string; newPassword: string }) => {
    return apiRequest('/users/me/password', {
      method: 'PATCH',
      body: JSON.stringify(passwords),
    });
  }, []);
  return useApi(apiFunction);
}