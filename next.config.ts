import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    
  serverExternalPackages: ['elysia', '@elysiajs/jwt', '@elysiajs/cors', '@elysiajs/bearer', '@elysiajs/static'],
  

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
