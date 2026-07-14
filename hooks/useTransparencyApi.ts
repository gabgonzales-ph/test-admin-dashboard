import { useCallback } from 'react'
import useApi from './useApi'
import { apiRequest } from './apiRequest'

export type TransparencyCategory =
  | 'city-ordinance-&-resolution'
  | 'executive-order'
  | 'bids-awards'
  | 'financial-aid'
  | 'full-disclosure'

export type TransparencyStatus = 'active' | 'repealed'

export interface TransparencyDocument {
  document_id:   number
  category:      TransparencyCategory
  title:         string
  date_passed:   string | null
  year:          number | null
  document_path: string | null
  pdf_url:       string | null
  status:        TransparencyStatus
  is_archived:   boolean
  archived_at:   string | null
  uploaded_by:   number | null
  created_at:    string
  updated_at:    string
  uploader?:     { user_id: number; username: string }
}

interface ListParams {
  page?:     number
  limit?:    number
  category?: TransparencyCategory
  status?:   TransparencyStatus
  year?:     string
  month?:    string
  search?:   string
}

function buildListQuery(params?: ListParams) {
  const qs = new URLSearchParams()
  if (params?.page)     qs.append('page',     String(params.page))
  if (params?.limit)    qs.append('limit',    String(params.limit))
  if (params?.category) qs.append('category', params.category)
  if (params?.status)   qs.append('status',   params.status)
  if (params?.year)     qs.append('year',     params.year)
  if (params?.month)    qs.append('month',    params.month)
  if (params?.search)   qs.append('search',   params.search)
  return qs
}

export function useGetTransparencyDocuments() {
  const apiFunction = useCallback(async (params?: ListParams) => {
    const qs = buildListQuery(params)
    return apiRequest(`/transparency?${qs.toString()}`)
  }, [])
  return useApi(apiFunction)
}

export function useGetArchivedTransparencyDocuments() {
  const apiFunction = useCallback(async (params?: Omit<ListParams, 'status'>) => {
    const qs = buildListQuery(params)
    return apiRequest(`/transparency/archives?${qs.toString()}`)
  }, [])
  return useApi(apiFunction)
}

export function useGetTransparencyDocument() {
  const apiFunction = useCallback(async (id: number) => {
    return apiRequest(`/transparency/${id}`)
  }, [])
  return useApi(apiFunction)
}

export function useCreateTransparencyDocument() {
  const apiFunction = useCallback(async (body: {
    category:      TransparencyCategory
    title:         string
    date_passed:   string | null
    document_path: string | null
  }) => {
    return apiRequest('/transparency', {
      method: 'POST',
      body:   JSON.stringify(body),
    })
  }, [])
  return useApi(apiFunction)
}

export function useUpdateTransparencyDocument() {
  const apiFunction = useCallback(async (id: number, body: {
    category?:      TransparencyCategory
    title?:         string
    date_passed?:   string | null
    document_path?: string | null
    status?:        TransparencyStatus
  }) => {
    return apiRequest(`/transparency/${id}`, {
      method: 'PATCH',
      body:   JSON.stringify(body),
    })
  }, [])
  return useApi(apiFunction)
}

/** Archives a document (soft delete — moves it to the Archives bin). */
export function useDeleteTransparencyDocument() {
  const apiFunction = useCallback(async (id: number) => {
    return apiRequest(`/transparency/${id}`, { method: 'DELETE' })
  }, [])
  return useApi(apiFunction)
}

/** Restores a previously archived document back to active listing. */
export function useRestoreTransparencyDocument() {
  const apiFunction = useCallback(async (id: number) => {
    return apiRequest(`/transparency/${id}/restore`, { method: 'PATCH' })
  }, [])
  return useApi(apiFunction)
}