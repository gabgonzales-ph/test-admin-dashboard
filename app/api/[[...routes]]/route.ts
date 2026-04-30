// app/api/[[...routes]]/route.ts
// Replaces the Elysia app.handle() approach with a plain Node.js router.
// All business logic stays in backend/routes/* — only the glue changes.

import { cookies }      from 'next/headers'
import { routeRequest } from '@/backend/router'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Strip the /api prefix so the router sees /users/login, not /api/users/login */
function getApiPath(request: Request): string {
  const url = new URL(request.url)
  return url.pathname.replace(/^\/api/, '') || '/'
}

async function handleRequest(request: Request): Promise<Response> {
  const apiPath = getApiPath(request)
  console.log('[HANDLER]', request.method, apiPath)

  try {
    const response = await routeRequest(request, apiPath)
    console.log('[HANDLER] Response', response.status, apiPath)
    return response
  } catch (error) {
    console.error('[HANDLER] Unhandled error:', error)
    return Response.json(
      { success: false, error: { code: 'HANDLER_ERROR', message: error instanceof Error ? error.message : 'Internal server error' } },
      { status: 500 }
    )
  }
}

export async function GET(request: Request) {
  return handleRequest(request)
}

export async function POST(request: Request) {
  const apiPath  = getApiPath(request)
  const response = await handleRequest(request)

  const cookieStore = await cookies()

  // Set token cookie on successful login
  if (apiPath === '/users/login' && response.ok) {
    try {
      const data = await response.clone().json()
      if (data.success && data.data?.token) {
        cookieStore.set('token', data.data.token, {
          httpOnly: true,
          secure:   process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge:   60 * 60 * 24 * 7, // 7 days
          path:     '/',
        })
        console.log('[HANDLER] Token cookie set')
      }
    } catch (e) {
      console.error('[HANDLER] Error parsing login response:', e)
    }
  }

  // Clear token cookie on logout
  if (apiPath === '/users/logout' && response.ok) {
    cookieStore.delete('token')
    console.log('[HANDLER] Token cookie cleared')
  }

  return response
}

export const PUT     = handleRequest
export const DELETE  = handleRequest
export const PATCH   = handleRequest
export const HEAD    = handleRequest
export const OPTIONS = handleRequest