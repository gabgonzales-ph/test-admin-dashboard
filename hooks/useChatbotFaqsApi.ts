// ─────────────────────────────────────────────
// hooks/useChatbotFaqsApi.ts
// FAQ API hooks — mirrors existing useApi pattern
// ─────────────────────────────────────────────

import { useCallback } from 'react';
import useApi from './useApi';
import { FAQ, CreateFAQPayload, UpdateFAQPayload } from './chatbotTypes';
import { ApiResponse } from './types';

// ── Base fetcher ───────────────────────────────────────────────────────

async function apiFetch<T>(
  url: string,
  options?: RequestInit
): Promise<ApiResponse<T>> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const json = await res.json();
  
  if (!res.ok || !json.success) {
    // Adding success: false to match the expected ApiResponse structure on failure
    throw { 
      success: false, 
      error: { message: json?.error?.message ?? 'Request failed' } 
    };
  }

  // Adding success: true to satisfy the ApiResponse<T> type requirement
  return { 
    success: true, 
    data: json.data, 
    pagination: json.meta?.pagination ?? null 
  };
}

// ── GET /api/chat/faqs ──────────────────────────────────────────────────────

function fetchFaqs(params?: { service_id?: number; category_id?: number }): Promise<ApiResponse<FAQ[]>> {
  const qs = new URLSearchParams();
  if (params?.service_id)  qs.set('service_id',  String(params.service_id));
  if (params?.category_id) qs.set('category_id', String(params.category_id));
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<FAQ[]>(`/api/chat/faqs${query}`);
}

export function useGetFaqs() {
  const fn = useCallback(
    (params?: { service_id?: number; category_id?: number }) => fetchFaqs(params),
    []
  );
  return useApi<FAQ[], [params?: { service_id?: number; category_id?: number }]>(fn);
}

// ── POST /api/chat/faqs ─────────────────────────────────────────────────────

function createFaq(payload: CreateFAQPayload): Promise<ApiResponse<FAQ>> {
  return apiFetch<FAQ>('/api/chat/faqs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function useCreateFaq() {
  const fn = useCallback((payload: CreateFAQPayload) => createFaq(payload), []);
  return useApi<FAQ, [CreateFAQPayload]>(fn);
}

// ── PUT /api/chat/faqs/:id ──────────────────────────────────────────────────

function updateFaq(id: number, payload: UpdateFAQPayload): Promise<ApiResponse<FAQ>> {
  return apiFetch<FAQ>(`/api/chat/faqs/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function useUpdateFaq() {
  const fn = useCallback((id: number, payload: UpdateFAQPayload) => updateFaq(id, payload), []);
  return useApi<FAQ, [number, UpdateFAQPayload]>(fn);
}

// ── DELETE /api/chat/faqs/:id ───────────────────────────────────────────────

function deleteFaq(id: number): Promise<ApiResponse<FAQ>> {
  return apiFetch<FAQ>(`/api/chat/faqs/${id}`, { method: 'DELETE' });
}

export function useDeleteFaq() {
  const fn = useCallback((id: number) => deleteFaq(id), []);
  return useApi<FAQ, [number]>(fn);
}
