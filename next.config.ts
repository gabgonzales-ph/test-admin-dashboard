import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep them here. This tells Next.js to treat them as standard 
  // Node.js modules at runtime, which is what Elysia needs.
  serverExternalPackages: [
    'elysia', 
    'memoirist', 
    '@elysiajs/jwt', 
    '@elysiajs/cors', 
    '@elysiajs/bearer', 
    '@elysiajs/static'
  ],

  // REMOVE 'elysia' and 'memoirist' from here to resolve the conflict
  transpilePackages: [], 

  turbopack: {
    resolveAlias: {
      fs: {},
      net: {},
      tls: {},
      crypto: {},
    },
  },

  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" }
    ],
    unoptimized: true,
  },

  typescript: { ignoreBuildErrors: false },
};

export default nextConfig;