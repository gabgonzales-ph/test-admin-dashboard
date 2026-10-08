// app/api/[[...routes]]/route.ts
// Forwards all /api/* requests to Elysia EXCEPT /api/auth/* which is
// handled by app/api/auth/[...all]/route.ts (Next.js routes more-specific
// segments first, so there is no conflict).
// Cookie management removed — BetterAuth sets its own HttpOnly session cookie.

import { app } from '@/backend/elysia'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// CSM Excel export downloads the template from Supabase Storage and fills it
// in-process; allow headroom beyond the platform default.
export const maxDuration = 30

async function handleRequest(request: Request) {
  try {
    const url = new URL(request.url)
    console.log('[HANDLER]', request.method, url.pathname)

    const response = await app.handle(request)
    console.log('[HANDLER] Response', response.status, url.pathname)

    return response
  } catch (error) {
    console.error('[HANDLER] Error:', error)
    return Response.json(
      {
        success: false,
        error: {
          code: 'HANDLER_ERROR',
          message: 'Internal server error',
          details: error instanceof Error ? error.message : 'Unknown error',
        },
      },
      { status: 500 },
    )
  }
}

export const GET     = handleRequest
export const POST    = handleRequest
export const PUT     = handleRequest
export const DELETE  = handleRequest
export const PATCH   = handleRequest
export const HEAD    = handleRequest
export const OPTIONS = handleRequest