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
    throw {
      success: false,
      error: { message: json?.error?.message ?? 'Request failed' },
    };
  }

  return {
    success: true,
    data: json.data,
    pagination: json.meta?.pagination ?? null,
  };
}

// ── GET /api/chat/faqs ─────────────────────────────────────────────────

function fetchFaqs(): Promise<ApiResponse<FAQ[]>> {
  return apiFetch<FAQ[]>('/api/chat/faqs');
}

export function useGetFaqs() {
  const fn = useCallback(() => fetchFaqs(), []);
  return useApi<FAQ[], []>(fn);
}

// ── POST /api/chat/faqs ────────────────────────────────────────────────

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

// ── PUT /api/chat/faqs/:id ─────────────────────────────────────────────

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

// ── DELETE /api/chat/faqs/:id ──────────────────────────────────────────

function deleteFaq(id: number): Promise<ApiResponse<FAQ>> {
  return apiFetch<FAQ>(`/api/chat/faqs/${id}`, { method: 'DELETE' });
}

export function useDeleteFaq() {
  const fn = useCallback((id: number) => deleteFaq(id), []);
  return useApi<FAQ, [number]>(fn);
}