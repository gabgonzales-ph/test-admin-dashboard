import { useCallback } from 'react'
import useApi from './useApi'
import { apiRequest } from './apiRequest'

export function useGetPublications() {
  const apiFunction = useCallback(async (params?: {
    page?: number
    limit?: number
    search?: string
    year?: string
  }) => {
    const qs = new URLSearchParams()
    if (params?.page)   qs.append('page',   String(params.page))
    if (params?.limit)  qs.append('limit',  String(params.limit))
    if (params?.search) qs.append('search', params.search)
    if (params?.year)   qs.append('year',   params.year)
    return apiRequest(`/publications?${qs.toString()}`)
  }, [])
  return useApi(apiFunction)
}

export function useCreatePublication() {
  const apiFunction = useCallback(async (body: { title: string; file_path: string }) => {
    return apiRequest('/publications', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }, [])
  return useApi(apiFunction)
}

export function useUpdatePublication() {
  const apiFunction = useCallback(async (id: number, body: Partial<{ title: string; file_path: string }>) => {
    return apiRequest(`/publications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
  }, [])
  return useApi(apiFunction)
}

export function useDeletePublication() {
  const apiFunction = useCallback(async (id: number) => {
    return apiRequest(`/publications/${id}`, { method: 'DELETE' })
  }, [])
  return useApi(apiFunction)
}