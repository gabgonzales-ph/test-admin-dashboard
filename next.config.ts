import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
