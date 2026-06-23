// lib/auth-client.ts
// Browser-side BetterAuth client — import this in React components and hooks

import { createAuthClient } from 'better-auth/react'
import { usernameClient } from 'better-auth/client/plugins'
import { twoFactorClient } from 'better-auth/client/plugins'

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
  plugins: [
    usernameClient(),
    twoFactorClient({
      twoFactorPage: '/login?step=totp',
    }),
  ],
})

// Re-export the hooks BetterAuth generates so imports stay clean
export const {
  signIn,
  signOut,
  useSession,
  getSession,
} = authClient