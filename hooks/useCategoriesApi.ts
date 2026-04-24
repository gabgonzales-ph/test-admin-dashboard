import { useCallback } from 'react';
import useApi from './useApi';
import { apiRequest } from './apiRequest';

export function useGetCategories() {
  const apiFunction = useCallback(async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    parent_category_id?: number | 'null';
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.search) queryParams.append('search', params.search);
    if (params?.parent_category_id !== undefined) {
      queryParams.append('parent_category_id', params.parent_category_id.toString());
    }

    return apiRequest(`/categories?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetRootCategories() {
  const apiFunction = useCallback(async () => apiRequest('/categories/root'), []);
  return useApi(apiFunction);
}

export function useGetCategoryTree() {
  const apiFunction = useCallback(async () => apiRequest('/categories/tree'), []);
  return useApi(apiFunction);
}

export function useGetCategory() {
  const apiFunction = useCallback(async (categoryId: number) => {
    return apiRequest(`/categories/${categoryId}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetCategoryBySlug() {
  const apiFunction = useCallback(async (slug: string) => {
    return apiRequest(`/categories/slug/${slug}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetSubcategories() {
  const apiFunction = useCallback(async (categoryId: number, params?: { page?: number; limit?: number }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());

    return apiRequest(`/categories/${categoryId}/subcategories?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useCreateCategory() {
  const apiFunction = useCallback(async (categoryData: {
    name: string;
    parent_category_id?: number | null;
    description?: string | null;
    slug: string;
  }) => {
    return apiRequest('/categories', {
      method: 'POST',
      body: JSON.stringify(categoryData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useUpdateCategory() {
  const apiFunction = useCallback(async (categoryId: number, categoryData: {
    name?: string;
    parent_category_id?: number | null;
    description?: string | null;
    slug?: string;
  }) => {
    return apiRequest(`/categories/${categoryId}`, {
      method: 'PATCH',
      body: JSON.stringify(categoryData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useDeleteCategory() {
  const apiFunction = useCallback(async (categoryId: number) => {
    return apiRequest(`/categories/${categoryId}`, {
      method: 'DELETE',
    });
  }, []);
  return useApi(apiFunction);
}