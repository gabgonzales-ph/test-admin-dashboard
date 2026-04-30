// next.config.ts
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // No Elysia packages — they've been removed from the codebase entirely.
  // Add only genuinely server-only Node.js native modules here if needed.
  serverExternalPackages: [],

  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
    unoptimized: true,
  },

  typescript: { ignoreBuildErrors: false },
}

export default nextConfig