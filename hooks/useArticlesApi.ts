import { useCallback } from 'react';
import useApi from './useApi';
import { apiRequest } from './apiRequest';

export function useGetArticles() {
  const apiFunction = useCallback(async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    category_id?: number;
    author_id?: number;
    from_date?: string;
    to_date?: string;
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.search) queryParams.append('search', params.search);
    if (params?.category_id) queryParams.append('category_id', params.category_id.toString());
    if (params?.author_id) queryParams.append('author_id', params.author_id.toString());
    if (params?.from_date) queryParams.append('from_date', params.from_date);
    if (params?.to_date) queryParams.append('to_date', params.to_date);

    return apiRequest(`/articles?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetArticlesManage() {
  const apiFunction = useCallback(async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    category_id?: number;
    author_id?: number;
    from_date?: string;
    to_date?: string;
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.search) queryParams.append('search', params.search);
    if (params?.status) queryParams.append('status', params.status);
    if (params?.category_id) queryParams.append('category_id', params.category_id.toString());
    if (params?.author_id) queryParams.append('author_id', params.author_id.toString());
    if (params?.from_date) queryParams.append('from_date', params.from_date);
    if (params?.to_date) queryParams.append('to_date', params.to_date);

    return apiRequest(`/articles/manage?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetArticle() {
  const apiFunction = useCallback(async (articleId: number) => {
    return apiRequest(`/articles/${articleId}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetArticleBySlug() {
  const apiFunction = useCallback(async (slug: string) => {
    return apiRequest(`/articles/slug/${slug}`);
  }, []);
  return useApi(apiFunction);
}

export function useCreateArticle() {
  const apiFunction = useCallback(async (articleData: {
    title: string;
    slug: string;
    excerpt?: string | null;
    body?: string | null;
    featured_media_id?: number | null;
    category_id?: number | null;
  }) => {
    return apiRequest('/articles', {
      method: 'POST',
      body: JSON.stringify(articleData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useUpdateArticle() {
  const apiFunction = useCallback(async (articleId: number, articleData: {
    title?: string;
    slug?: string;
    excerpt?: string | null;
    body?: string | null;
    featured_media_id?: number | null;
    category_id?: number | null;
  }) => {
    return apiRequest(`/articles/${articleId}`, {
      method: 'PATCH',
      body: JSON.stringify(articleData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useUpdateArticleStatus() {
  const apiFunction = useCallback(async (articleId: number, status: 'draft' | 'review' | 'published' | 'archived') => {
    return apiRequest(`/articles/${articleId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }, []);
  return useApi(apiFunction);
}

export function useDeleteArticle() {
  const apiFunction = useCallback(async (articleId: number) => {
    return apiRequest(`/articles/${articleId}`, {
      method: 'DELETE',
    });
  }, []);
  return useApi(apiFunction);
}

export function useBulkDeleteArticles() {
  const apiFunction = useCallback(async (articleIds: number[]) => {
    return apiRequest('/articles/bulk', {
      method: 'DELETE',
      body: JSON.stringify({ article_ids: articleIds }),
    });
  }, []);
  return useApi(apiFunction);
}