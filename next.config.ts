import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  outputFileTracingExcludes: {
    "/*": [
      "./data/**/*",
      "./TEST_ACCOUNTS.local.md",
      "./.env*",
      "./*.log",
      "./verify*",
      "./scripts/**/*",
      "./tests/**/*",
      "./migrations/**/*",
    ],
  },
  async headers() {
    return [{
      source: "/s/:token",
      headers: [
        { key: "Cache-Control", value: "private, no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      ],
    }];
  },
};

export default nextConfig;
