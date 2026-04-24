import { useCallback } from 'react';
import useApi from './useApi';
import { apiRequest } from './apiRequest';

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