import { useState, useCallback } from 'react';

// ============= TYPES =============

/**
 * Represents a successful API response structure.
 * @template T The type of the data payload.
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data: T;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrevious: boolean;
  };
}

/**
 * Represents a failed API response structure.
 */
export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown; // Use 'unknown' for safer type handling
  };
}

/**
 * Represents the state of an API call within the hook.
 * @template T The type of the expected data.
 */
export interface UseApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  pagination: ApiResponse<unknown>['pagination'] | null;
}

/**
 * The return type of the useApi hook, including state and actions.
 * @template T The type of the expected data.
 * @template A A tuple representing the types of the arguments for the execute function.
 */
export interface UseApiReturn<T, A extends unknown[]> extends UseApiState<T> {
  execute: (...args: A) => Promise<ApiResponse<T> | null>; // Changed from Promise<T | null>
  reset: () => void;
}

// ...

function useApi<T, A extends unknown[]>(
  apiFunction: (...args: A) => Promise<ApiResponse<T>>
): UseApiReturn<T, A> {
  const [state, setState] = useState<UseApiState<T>>({
    data: null,
    loading: false,
    error: null,
    pagination: null,
  });

  const execute = useCallback(
    // 2. UPDATE THE FUNCTION'S RETURN TYPE AND VALUE
    async (...args: A): Promise<ApiResponse<T> | null> => { // Changed return type here
      setState((prevState) => ({ ...prevState, loading: true, error: null, pagination: null }));
      try {
        const response = await apiFunction(...args);
        setState({ data: response.data, loading: false, error: null, pagination: response.pagination || null });
        return response; // <-- FIX: Return the entire response object
      } catch (error: unknown) {
        const apiError = error as ApiError;
        const errorMessage =
          apiError?.error?.message ||
          (error as Error)?.message ||
          'An unknown error occurred';
        setState({ data: null, loading: false, error: errorMessage, pagination: null });
        return null; // Return null on failure
      }
    },
    [apiFunction]
  );

  const reset = useCallback(() => {
    setState({ data: null, loading: false, error: null, pagination: null });
  }, []);

  return { ...state, execute, reset };
}
// ============= API CLIENT HELPER =============

/**
 * A helper function to make fetch requests to the API.
 * @template T The expected data type from the response.
 * @param endpoint The API endpoint to request (e.g., '/users').
 * @param options The standard fetch RequestInit options.
 * @returns A promise that resolves to the API response.
 */
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  
  const headers = new Headers(options.headers); // Safely create Headers object
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`/api${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    // Throw the JSON error payload from the API on failure
    throw data;
  }

  return data;
}

// ============= AUTH API HOOKS =============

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

// ============= USER MANAGEMENT API HOOKS =============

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
    role: 'admin' | 'publisher' | 'uploader';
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
    role?: 'admin' | 'publisher' | 'uploader';
    is_active?: boolean;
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

// ============= ARTICLES API HOOKS =============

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

// ============= CATEGORIES API HOOKS =============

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

// ============= MEDIA API HOOKS =============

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

// ============= BANNERS API HOOKS =============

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

// ============= DOCUMENTS API HOOKS =============

export type UpdateDocumentData = Partial<{
  title: string;
  file_path: string;
  file_type: 'pdf' | 'doc' | 'xls';
  related_article_id: number | null;
  related_service_id: number | null;
  related_event_id: number | null;
}>;

export function useGetDocuments() {
  const apiFunction = useCallback(async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    file_type?: string;
    related_article_id?: number;
    related_service_id?: number;
    related_event_id?: number;
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.search) queryParams.append('search', params.search);
    if (params?.file_type) queryParams.append('file_type', params.file_type);
    if (params?.related_article_id) queryParams.append('related_article_id', params.related_article_id.toString());
    if (params?.related_service_id) queryParams.append('related_service_id', params.related_service_id.toString());
    if (params?.related_event_id) queryParams.append('related_event_id', params.related_event_id.toString());

    return apiRequest(`/documents?${queryParams.toString()}`);
  }, []);
  return useApi(apiFunction);
}

export function useGetDocument() {
  const apiFunction = useCallback(async (documentId: number) => {
    return apiRequest(`/documents/${documentId}`);
  }, []);
  return useApi(apiFunction);
}

export function useCreateDocument() {
  const apiFunction = useCallback(async (documentData: {
    title: string;
    file_path: string;
    file_type: 'pdf' | 'doc' | 'xls';
    related_article_id?: number | null;
    related_service_id?: number | null;
    related_event_id?: number | null;
  }) => {
    return apiRequest('/documents', {
      method: 'POST',
      body: JSON.stringify(documentData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useUpdateDocument() {
  const apiFunction = useCallback(async (documentId: number, documentData: UpdateDocumentData) => {
    return apiRequest(`/documents/${documentId}`, {
      method: 'PATCH',
      body: JSON.stringify(documentData),
    });
  }, []);
  return useApi(apiFunction);
}

export function useDeleteDocument() {
  const apiFunction = useCallback(async (documentId: number) => {
    return apiRequest(`/documents/${documentId}`, {
      method: 'DELETE',
    });
  }, []);
  return useApi(apiFunction);
}

export function useBulkDeleteDocuments() {
  const apiFunction = useCallback(async (documentIds: number[]) => {
    return apiRequest('/documents/bulk', {
      method: 'DELETE',
      body: JSON.stringify({ document_ids: documentIds }),
    });
  }, []);
  return useApi(apiFunction);
}

// ============= ORDINANCES API HOOKS =============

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
  // *** THIS IS THE CRITICAL FIX ***
  // The 'status' field is removed from this type definition.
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
  // The update hook correctly includes 'status'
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

// ============= NOTIFICATIONS API HOOKS =============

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

// ============= AUDIT LOGS API HOOKS =============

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

// Export the default useApi for generic usage if needed
export default useApi;