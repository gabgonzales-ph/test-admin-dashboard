import { useCallback } from 'react';
import useApi from './useApi';
import { apiRequest } from './apiRequest';

export function useGetOrdinances() {
  const apiFunction = useCallback(async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: 'active' | 'repealed';
    from_date?: string;
    to_date?: string;
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.search) queryParams.append('search', params.search);
    if (params?.status) queryParams.append('status', params.status);
    if (params?.from_date) queryParams.append('from_date', params.from_date);
    if (params?.to_date) queryParams.append('to_date', params.to_date);

    return apiRequest(`/ordinances?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetPublicOrdinances() {
  const apiFunction = useCallback(async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    from_date?: string;
    to_date?: string;
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.search) queryParams.append('search', params.search);
    if (params?.from_date) queryParams.append('from_date', params.from_date);
    if (params?.to_date) queryParams.append('to_date', params.to_date);

    return apiRequest(`/ordinances/public?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetOrdinance() {
  const apiFunction = useCallback(async (ordinanceId: number) => {
    return apiRequest(`/ordinances/${ordinanceId}`);
  }, []);
  return useApi(apiFunction);
}

export function useCreateOrdinance() {
  const apiFunction = useCallback(async (ordinanceData: {
    number: string;
    title: string;
    description?: string | null;
    date_passed?: string | null;
    document_path?: string | null;
  }) => {
    return apiRequest('/ordinances', {
      method: 'POST',
      body: JSON.stringify(ordinanceData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useUpdateOrdinance() {
  const apiFunction = useCallback(async (ordinanceId: number, ordinanceData: {
    number?: string;
    title?: string;
    description?: string | null;
    date_passed?: string | null;
    status?: 'active' | 'repealed';
    document_path?: string | null;
  }) => {
    return apiRequest(`/ordinances/${ordinanceId}`, {
      method: 'PATCH',
      body: JSON.stringify(ordinanceData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useDeleteOrdinance() {
  const apiFunction = useCallback(async (ordinanceId: number) => {
    return apiRequest(`/ordinances/${ordinanceId}`, {
      method: 'DELETE',
    });
  }, []);
  return useApi(apiFunction);
}