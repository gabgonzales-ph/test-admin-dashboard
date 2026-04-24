// ─────────────────────────────────────────────
// hooks/useChatbotServicesApi.ts
// Services API hooks — mirrors existing useApi pattern
// ─────────────────────────────────────────────

import { useCallback } from 'react';
import useApi from './useApi';
import { Service, CreateServicePayload, UpdateServicePayload } from './chatbotTypes';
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
    throw { error: { message: json?.error?.message ?? 'Request failed' } };
  }
  return { data: json.data, pagination: json.meta?.pagination ?? null };
}

// ── GET /api/services ──────────────────────────────────────────────────

function fetchServices(): Promise<ApiResponse<Service[]>> {
  return apiFetch<Service[]>('/api/services');
}

export function useGetServices() {
  const fn = useCallback(() => fetchServices(), []);
  return useApi<Service[], []>(fn);
}

// ── POST /api/services ─────────────────────────────────────────────────

function createService(payload: CreateServicePayload): Promise<ApiResponse<Service>> {
  return apiFetch<Service>('/api/services', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function useCreateService() {
  const fn = useCallback((payload: CreateServicePayload) => createService(payload), []);
  return useApi<Service, [CreateServicePayload]>(fn);
}

// ── PUT /api/services/:id ──────────────────────────────────────────────

function updateService(id: number, payload: UpdateServicePayload): Promise<ApiResponse<Service>> {
  return apiFetch<Service>(`/api/services/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function useUpdateService() {
  const fn = useCallback(
    (id: number, payload: UpdateServicePayload) => updateService(id, payload),
    []
  );
  return useApi<Service, [number, UpdateServicePayload]>(fn);
}

// ── DELETE /api/services/:id ───────────────────────────────────────────

function deleteService(id: number): Promise<ApiResponse<Service>> {
  return apiFetch<Service>(`/api/services/${id}`, { method: 'DELETE' });
}

export function useDeleteService() {
  const fn = useCallback((id: number) => deleteService(id), []);
  return useApi<Service, [number]>(fn);
}
