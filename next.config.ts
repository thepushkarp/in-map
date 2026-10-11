import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The dev-only route badge would sit on top of the credits button; every corner is in use.
  devIndicators: false,
};

export default nextConfig;
