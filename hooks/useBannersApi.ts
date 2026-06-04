//hooks/useBannersApi.ts

import { useCallback } from 'react';
import useApi from './useApi';
import { apiRequest } from './apiRequest';

export type UpdateBannerData = Partial<{
  title: string | null;
  description: string | null;
  image_media_id: number;
  link_url: string | null;
  order_index: number;
  active: boolean;
}>;

export function useGetBanners() {
  const apiFunction = useCallback(async (params?: { page?: number; limit?: number }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());

    return apiRequest(`/banners?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetBannersManage() {
  const apiFunction = useCallback(async (params?: { page?: number; limit?: number; active?: boolean }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.active !== undefined) queryParams.append('active', params.active.toString());

    return apiRequest(`/banners/manage?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetBanner() {
  const apiFunction = useCallback(async (bannerId: number) => {
    return apiRequest(`/banners/${bannerId}`);
  }, []);
  return useApi(apiFunction);
}

export function useCreateBanner() {
  const apiFunction = useCallback(async (bannerData: {
    title?: string | null;
    description?: string | null;
    image_media_id: number;
    link_url?: string | null;
    order_index?: number;
    active?: boolean;
  }) => {
    return apiRequest('/banners', {
      method: 'POST',
      body: JSON.stringify(bannerData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useUpdateBanner() {
  const apiFunction = useCallback(async (bannerId: number, bannerData: UpdateBannerData) => {
    return apiRequest(`/banners/${bannerId}`, {
      method: 'PATCH',
      body: JSON.stringify(bannerData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useDeleteBanner() {
  const apiFunction = useCallback(async (bannerId: number) => {
    return apiRequest(`/banners/${bannerId}`, {
      method: 'DELETE',
    });
  }, []);
  return useApi(apiFunction);
}