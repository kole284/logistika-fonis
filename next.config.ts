import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Word email templates (up to 3 MB, src/lib/email-template-library.ts) are uploaded through server actions.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
