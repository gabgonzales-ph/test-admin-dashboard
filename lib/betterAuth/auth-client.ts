// lib/auth-client.ts
// Browser-side BetterAuth client — import this in React components and hooks

import { createAuthClient } from 'better-auth/react'
import { usernameClient } from 'better-auth/client/plugins'
import { twoFactorClient } from 'better-auth/client/plugins'

export const authClient = createAuthClient({
  // Browser: same origin as the page (works for localhost, the LAN IP and production).
  // Server render: fall back to the env value.
  baseURL:
    typeof window !== 'undefined'
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3001',
  plugins: [usernameClient(), twoFactorClient({})],
})
// Re-export the hooks BetterAuth generates so imports stay clean
export const {
  signIn,
  signOut,
  useSession,
  getSession,
} = authClient