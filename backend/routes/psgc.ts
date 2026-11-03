//backend/routes/psgc.ts -- admin panel

import { Elysia } from 'elysia'
import { authMiddleware, requireAuth } from '@/backend/middleware/auth'
import { errorHandler, AppError } from '@/backend/middleware/error'
import { successResponse } from '@/backend/utils/response'

const PSGC_REGIONS_URL = 'https://psgc.cloud/api/v2/regions' // same upstream as the website
const TTL_MS = 24 * 60 * 60 * 1000 // regions almost never change

export interface PsgcRegion {
  code: string
  name: string
}

// Module-level cache: warm serverless instances skip the network call.
let cache: { at: number; data: PsgcRegion[] } | null = null

async function loadRegions(): Promise<PsgcRegion[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.data

  try {
    const res = await fetch(PSGC_REGIONS_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new Error(`PSGC responded ${res.status}`)

    // Accept either a bare array or a { data: [...] } wrapper.
    const json = await res.json()
    const raw = (Array.isArray(json) ? json : json?.data ?? []) as Array<{ code: string; name: string }>

    // Keep the upstream order and use `name`, exactly like the website's dropdown.
    const data = raw.map((r) => ({ code: String(r.code), name: String(r.name) }))

    if (data.length === 0) throw new Error('PSGC returned no regions')
    cache = { at: Date.now(), data }
    return data
  } catch (err) {
    console.error('[PSGC] regions fetch failed:', err)
    // Serve stale data rather than breaking the form.
    if (cache) return cache.data
    throw new AppError('Regions are temporarily unavailable.', 'UPSTREAM_ERROR', 502)
  }
}
export const psgcRoutes = new Elysia()
  .use(errorHandler)
  .use(authMiddleware)
  .use(requireAuth())
  .get('/psgc/regions', async () => successResponse(await loadRegions()))