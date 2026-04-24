import { useCallback } from 'react';
import useApi from './useApi';
import { apiRequest } from './apiRequest';

export function useGetNotifications() {
  const apiFunction = useCallback(async (params?: {
    page?: number;
    limit?: number;
    unread_only?: boolean;
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.unread_only) queryParams.append('unread_only', 'true');

    return apiRequest(`/notifications?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetUnreadCount() {
  const apiFunction = useCallback(async () => {
    return apiRequest('/notifications/unread-count');
  }, []);
  return useApi(apiFunction);
}

export function useMarkNotificationRead() {
  const apiFunction = useCallback(async (notificationId: number) => {
    return apiRequest(`/notifications/${notificationId}/read`, {
      method: 'PATCH',
    });
  }, []);
  return useApi(apiFunction);
}

export function useMarkAllNotificationsRead() {
  const apiFunction = useCallback(async () => {
    return apiRequest('/notifications/mark-all-read', {
      method: 'POST',
    });
  }, []);
  return useApi(apiFunction);
}

export function useDeleteNotification() {
  const apiFunction = useCallback(async (notificationId: number) => {
    return apiRequest(`/notifications/${notificationId}`, {
      method: 'DELETE',
    });
  }, []);
  return useApi(apiFunction);
}

export function useCreateNotification() {
  const apiFunction = useCallback(async (notificationData: {
    user_id?: number | null;
    title: string;
    message: string;
    type?: 'info' | 'warning' | 'success' | 'error';
    related_entity?: string | null;
    related_entity_id?: number | null;
    action_url?: string | null;
  }) => {
    return apiRequest('/notifications', {
      method: 'POST',
      body: JSON.stringify(notificationData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useCreateBulkNotifications() {
  const apiFunction = useCallback(async (notificationData: {
    user_ids?: number[];
    title: string;
    message: string;
    type?: 'info' | 'warning' | 'success' | 'error';
    related_entity?: string | null;
    related_entity_id?: number | null;
    action_url?: string | null;
  }) => {
    return apiRequest('/notifications/bulk', {
      method: 'POST',
      body: JSON.stringify(notificationData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useGetAllNotifications() {
  const apiFunction = useCallback(async (params?: {
    page?: number;
    limit?: number;
    user_id?: number;
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.user_id) queryParams.append('user_id', params.user_id.toString());

    return apiRequest(`/notifications/admin/all?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}