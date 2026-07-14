// hooks/useFormsApi.ts

import { useCallback } from 'react'
import useApi from './useApi'
import { apiRequest } from './apiRequest'

export type FormCategory =
  | 'business-permits-licensing'
  | 'city-planning-development'
  | 'building-official'
  | 'civil-society-organizations'
  | 'senior-citizens-affairs'

export type FormStatus = 'active' | 'repealed'

export interface FormDocument {
  id:          number
  category:    FormCategory
  title:       string
  date_issued: string | null
  year:        number | null
  file_url:    string | null
  pdf_url:     string | null
  status:      FormStatus
  is_archived: boolean
  archived_at: string | null
  created_at:  string
  updated_at:  string
}

interface ListParams {
  page?:     number
  limit?:    number
  category?: FormCategory
  status?:   FormStatus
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

export function useGetFormDocuments() {
  const apiFunction = useCallback(async (params?: ListParams) => {
    const qs = buildListQuery(params)
    return apiRequest(`/forms?${qs.toString()}`)
  }, [])

  return useApi(apiFunction)
}

export function useGetArchivedFormDocuments() {
  const apiFunction = useCallback(async (params?: Omit<ListParams, 'status'>) => {
    const qs = buildListQuery(params)
    return apiRequest(`/forms/archives?${qs.toString()}`)
  }, [])

  return useApi(apiFunction)
}

export function useGetPublicFormDocuments() {
  const apiFunction = useCallback(async (params?: {
    page?:     number
    limit?:    number
    category?: FormCategory
    year?:     string
    month?:    string
    search?:   string
  }) => {
    const qs = new URLSearchParams()
    if (params?.page)     qs.append('page',     String(params.page))
    if (params?.limit)    qs.append('limit',    String(params.limit))
    if (params?.category) qs.append('category', params.category)
    if (params?.year)     qs.append('year',     params.year)
    if (params?.month)    qs.append('month',    params.month)
    if (params?.search)   qs.append('search',   params.search)
    return apiRequest(`/forms/public?${qs.toString()}`)
  }, [])

  return useApi(apiFunction)
}

export function useGetFormDocument() {
  const apiFunction = useCallback(async (id: number) => {
    return apiRequest(`/forms/${id}`)
  }, [])

  return useApi(apiFunction)
}

export function useCreateFormDocument() {
  const apiFunction = useCallback(async (body: {
    category:    FormCategory
    title:       string
    date_issued: string | null
    file_url:    string | null
    status?:     FormStatus
  }) => {
    return apiRequest('/forms', {
      method: 'POST',
      body:   JSON.stringify(body),
    })
  }, [])

  return useApi(apiFunction)
}

export function useUpdateFormDocument() {
  const apiFunction = useCallback(async (id: number, body: {
    category?:   FormCategory
    title?:      string
    date_issued?: string | null
    file_url?:   string | null
    status?:     FormStatus
  }) => {
    return apiRequest(`/forms/${id}`, {
      method: 'PATCH',
      body:   JSON.stringify(body),
    })
  }, [])

  return useApi(apiFunction)
}

/** Archives a form document (soft delete — moves it to the Archives bin). */
export function useDeleteFormDocument() {
  const apiFunction = useCallback(async (id: number) => {
    return apiRequest(`/forms/${id}`, { method: 'DELETE' })
  }, [])

  return useApi(apiFunction)
}

/** Restores a previously archived form document back to active listing. */
export function useRestoreFormDocument() {
  const apiFunction = useCallback(async (id: number) => {
    return apiRequest(`/forms/${id}/restore`, { method: 'PATCH' })
  }, [])

  return useApi(apiFunction)
}