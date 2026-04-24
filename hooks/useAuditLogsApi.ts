import { useCallback } from 'react';
import useApi from './useApi';
import { apiRequest } from './apiRequest';

export function useGetAuditLogs() {
  const apiFunction = useCallback(async (params?: {
    page?: number;
    limit?: number;
    user_id?: number;
    action_type?: string;
    entity?: string;
    from_date?: string;
    to_date?: string;
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.user_id) queryParams.append('user_id', params.user_id.toString());
    if (params?.action_type) queryParams.append('action_type', params.action_type);
    if (params?.entity) queryParams.append('entity', params.entity);
    if (params?.from_date) queryParams.append('from_date', params.from_date);
    if (params?.to_date) queryParams.append('to_date', params.to_date);

    return apiRequest(`/audit-logs?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetAuditLogStats() {
  const apiFunction = useCallback(async () => {
    return apiRequest('/audit-logs/stats');
  }, []);
  return useApi(apiFunction);
}