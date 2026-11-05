// next.config.ts
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // sharp ships platform-specific native (libvips) binaries. If Next.js
  // bundles it instead of treating it as an external runtime dependency,
  // the bundler can interfere with how sharp locates/loads the correct
  // binary in the Vercel serverless environment — this doesn't always
  // throw, it can silently produce corrupted/artifacted image output
  // instead. Keeping it external ensures it's loaded via plain
  // require()/node_modules at runtime, same as local dev.
  //
  // exceljs (CSM Excel template export) is kept external for the same
  // reason: it relies on dynamic requires and Node streams that bundlers
  // can mangle, so it is loaded from node_modules at runtime.
  serverExternalPackages: ['sharp', 'exceljs'],

  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
    unoptimized: true,
  },

  allowedDevOrigins: ['192.168.19.43'],


  typescript: { ignoreBuildErrors: false },
}

export default nextConfig