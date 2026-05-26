import { useCallback } from 'react'
import useApi from './useApi'
import { apiRequest } from './apiRequest'

export type DisclosureCategory =
  | 'city-ordinance'
  | 'city-resolution'
  | 'executive-order'
  | 'bids-awards'
  | 'financial-aid'
  | 'full-disclosure'

export type DisclosureStatus = 'active' | 'repealed'

export interface DisclosureDocument {
  document_id:   number
  category:      DisclosureCategory
  title:         string
  date_passed:   string | null
  year:          number | null
  document_path: string | null
  pdf_url:       string | null
  status:        DisclosureStatus
  uploaded_by:   number | null
  created_at:    string
  updated_at:    string
  uploader?:     { user_id: number; username: string }
}

export function useGetDisclosureDocuments() {
  const apiFunction = useCallback(async (params?: {
    page?:     number
    limit?:    number
    category?: DisclosureCategory
    status?:   DisclosureStatus
    year?:     string
    search?:   string
  }) => {
    const qs = new URLSearchParams()
    if (params?.page)     qs.append('page',     String(params.page))
    if (params?.limit)    qs.append('limit',    String(params.limit))
    if (params?.category) qs.append('category', params.category)
    if (params?.status)   qs.append('status',   params.status)
    if (params?.year)     qs.append('year',      params.year)
    if (params?.search)   qs.append('search',   params.search)
    return apiRequest(`/disclosure?${qs.toString()}`)
  }, [])
  return useApi(apiFunction)
}

export function useGetDisclosureDocument() {
  const apiFunction = useCallback(async (id: number) => {
    return apiRequest(`/disclosure/${id}`)
  }, [])
  return useApi(apiFunction)
}

export function useCreateDisclosureDocument() {
  const apiFunction = useCallback(async (body: {
    category:      DisclosureCategory
    title:         string
    date_passed:   string | null
    document_path: string | null
  }) => {
    return apiRequest('/disclosure', {
      method: 'POST',
      body:   JSON.stringify(body),
    })
  }, [])
  return useApi(apiFunction)
}

export function useUpdateDisclosureDocument() {
  const apiFunction = useCallback(async (id: number, body: {
    category?:     DisclosureCategory
    title?:        string
    date_passed?:  string | null
    document_path?: string | null
    status?:       DisclosureStatus
  }) => {
    return apiRequest(`/disclosure/${id}`, {
      method: 'PATCH',
      body:   JSON.stringify(body),
    })
  }, [])
  return useApi(apiFunction)
}

export function useDeleteDisclosureDocument() {
  const apiFunction = useCallback(async (id: number) => {
    return apiRequest(`/disclosure/${id}`, { method: 'DELETE' })
  }, [])
  return useApi(apiFunction)
}