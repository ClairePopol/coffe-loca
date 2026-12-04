import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Plain static files in out/ (served by Cloudflare Workers static assets; see wrangler.jsonc).
  // Everything runs in the browser against Supabase, so no Next.js server is needed.
  output: "export",
  images: { unoptimized: true },
  // Redirects and headers live in public/_redirects and public/_headers (Cloudflare) and vercel.json (Vercel).
};

export default nextConfig;
