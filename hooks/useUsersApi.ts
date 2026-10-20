import { useCallback } from 'react';
import useApi from './useApi';
import { apiRequest } from './apiRequest';
import type { SectionKey } from '@/context/AuthContext';

export function useGetUsers() {
  const apiFunction = useCallback(async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    is_active?: boolean;
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.search) queryParams.append('search', params.search);
    if (params?.role) queryParams.append('role', params.role);
    if (params?.is_active !== undefined) queryParams.append('is_active', params.is_active.toString());
    queryParams.append('_', Date.now().toString()); // cache bust

    return apiRequest(`/users?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetUser() {
  const apiFunction = useCallback(async (userId: number) => {
    return apiRequest(`/users/${userId}`);
  }, []);
  return useApi(apiFunction);
}

export function useCreateUser() {
  const apiFunction = useCallback(async (userData: {
    username: string;
    password: string;
    role: string;
    permissions: SectionKey[];
    office: string
  }) => {
    return apiRequest('/users', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useUpdateUser() {
  const apiFunction = useCallback(async (userId: number, userData: {
    username?: string;
    role?: string;
    permissions?: SectionKey[];
    is_active?: boolean;
    office?: string
  }) => {
    return apiRequest(`/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(userData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useDeleteUser() {
  const apiFunction = useCallback(async (userId: number) => {
    return apiRequest(`/users/${userId}`, {
      method: 'DELETE',
    });
  }, []);
  return useApi(apiFunction);
}

export function useResetUserPassword() {
  const apiFunction = useCallback(async (userId: number, newPassword: string) => {
    return apiRequest(`/users/${userId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  }, []);
  return useApi(apiFunction);
}

export function useVerifyPassword() {
  const apiFunction = useCallback(async (password: string) => {
    return apiRequest('/users/verify-password', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  }, []);
  return useApi(apiFunction);
}