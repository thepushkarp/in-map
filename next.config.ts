import type { NextConfig } from "next";
import { TERRAIN_PATH } from "./lib/terrain";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  images: {
    localPatterns: [
      { pathname: "/sites/**", search: "" },
      { pathname: "/api/media/**" },
    ],
  },
  // Exclude static site photos, coin medallions, terrain tiles, audio tracks, and local dev caches from serverless function bundles.
  outputFileTracingExcludes: {
    "/*": ["./public/sites/**", "./public/coins/**", "./public/terrain/**", "./public/audio/**", "./.cache/**"],
  },
  // The dev-only route badge would sit on top of the credits button; every corner is in use.
  devIndicators: false,
  headers() {
    return [
      {
        source: `${TERRAIN_PATH}/:path*`,
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/coins/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/geo/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        source: "/vendor/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/audio/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
