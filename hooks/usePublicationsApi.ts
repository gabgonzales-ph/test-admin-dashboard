import { useCallback } from 'react'
import useApi from './useApi'
import { apiRequest, apiUpload } from './apiRequest'

export function useUploadPublicationFile() {
  const apiFunction = useCallback(async (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return apiUpload<{ path: string; fileName: string }>('/upload/publications', formData)
  }, [])
  return useApi(apiFunction)
}

interface ListParams {
  page?:   number
  limit?:  number
  search?: string
  year?:   string
  month?:  string
}

function buildListQuery(params?: ListParams) {
  const qs = new URLSearchParams()
  if (params?.page)   qs.append('page',   String(params.page))
  if (params?.limit)  qs.append('limit',  String(params.limit))
  if (params?.search) qs.append('search', params.search)
  if (params?.year)   qs.append('year',   params.year)
  if (params?.month)  qs.append('month',  params.month)
  return qs
}

export function useGetPublications() {
  const apiFunction = useCallback(async (params?: ListParams) => {
    const qs = buildListQuery(params)
    return apiRequest(`/publications?${qs.toString()}`)
  }, [])
  return useApi(apiFunction)
}

export function useGetArchivedPublications() {
  const apiFunction = useCallback(async (params?: ListParams) => {
    const qs = buildListQuery(params)
    return apiRequest(`/publications/archives?${qs.toString()}`)
  }, [])
  return useApi(apiFunction)
}

export function useCreatePublication() {
  const apiFunction = useCallback(async (body: { filename: string; file_path: string }) => {
    return apiRequest('/publications', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }, [])
  return useApi(apiFunction)
}

export function useUpdatePublication() {
  const apiFunction = useCallback(async (id: number, body: Partial<{ filename: string; file_path: string }>) => {
    return apiRequest(`/publications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
  }, [])
  return useApi(apiFunction)
}

/** Archives a publication (soft delete — moves it to the Archives bin). */
export function useDeletePublication() {
  const apiFunction = useCallback(async (id: number) => {
    return apiRequest(`/publications/${id}`, { method: 'DELETE' })
  }, [])
  return useApi(apiFunction)
}

/** Restores a previously archived publication back to the active list. */
export function useRestorePublication() {
  const apiFunction = useCallback(async (id: number) => {
    return apiRequest(`/publications/${id}/restore`, { method: 'PATCH' })
  }, [])
  return useApi(apiFunction)
}