import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  // events now live in the EVENT tab of /store
  async redirects() {
    return [{ source: "/events", destination: "/store?tab=event", permanent: true }];
  },
};

export default nextConfig;
