import { useCallback } from 'react';
import useApi from './useApi';
import { apiRequest } from './apiRequest';

export type UpdateMediaData = Partial<{
  file_path: string;
  media_type: 'image' | 'video' | 'audio';
  caption: string | null;
  related_article_id: number | null;
  related_event_id: number | null;
  related_banner_id: number | null;
  related_official_id: number | null;
  related_seal_id: number | null;
  order_index: number;
}>;

export function useGetMedia() {
  const apiFunction = useCallback(async (params?: {
    page?: number;
    limit?: number;
    media_type?: string;
    related_article_id?: number;
    related_event_id?: number;
    related_banner_id?: number;
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.media_type) queryParams.append('media_type', params.media_type);
    if (params?.related_article_id) queryParams.append('related_article_id', params.related_article_id.toString());
    if (params?.related_event_id) queryParams.append('related_event_id', params.related_event_id.toString());
    if (params?.related_banner_id) queryParams.append('related_banner_id', params.related_banner_id.toString());

    return apiRequest(`/media?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetMediaItem() {
  const apiFunction = useCallback(async (mediaId: number) => {
    return apiRequest(`/media/${mediaId}`);
  }, []);
  return useApi(apiFunction);
}

export function useCreateMedia() {
  const apiFunction = useCallback(async (mediaData: {
    file_path: string;
    media_type: 'image' | 'video' | 'audio';
    caption?: string | null;
    related_article_id?: number | null;
    related_event_id?: number | null;
    related_banner_id?: number | null;
    related_official_id?: number | null;
    related_seal_id?: number | null;
    order_index?: number;
  }) => {
    return apiRequest('/media', {
      method: 'POST',
      body: JSON.stringify(mediaData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useUpdateMedia() {
  const apiFunction = useCallback(async (mediaId: number, mediaData: UpdateMediaData) => {
    return apiRequest(`/media/${mediaId}`, {
      method: 'PATCH',
      body: JSON.stringify(mediaData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useDeleteMedia() {
  const apiFunction = useCallback(async (mediaId: number) => {
    return apiRequest(`/media/${mediaId}`, {
      method: 'DELETE',
    });
  }, []);
  return useApi(apiFunction);
}

export function useBulkDeleteMedia() {
  const apiFunction = useCallback(async (mediaIds: number[]) => {
    return apiRequest('/media/bulk', {
      method: 'DELETE',
      body: JSON.stringify({ media_ids: mediaIds }),
    });
  }, []);
  return useApi(apiFunction);
}