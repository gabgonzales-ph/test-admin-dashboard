// app/api/auth/[...all]/route.ts
// BetterAuth catch-all — handles all /api/auth/* endpoints:
//   POST /api/auth/sign-in/username
//   POST /api/auth/sign-out
//   GET  /api/auth/session
//   POST /api/auth/two-factor/totp/verify
//   POST /api/auth/two-factor/totp/generate
//   ... and all other BetterAuth internals

import { auth } from '@/lib/auth'
import { toNextJsHandler } from 'better-auth/next-js'

export const { GET, POST } = toNextJsHandler(auth)