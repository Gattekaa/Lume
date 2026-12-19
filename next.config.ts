import type { NextConfig } from "next";
const origins = (process.env.WEB_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((value) => new URL(value.trim()).hostname);
const config: NextConfig = {
  devIndicators: false,
  experimental: {
    extensionAlias: { ".js": [".ts", ".tsx", ".js"] },
  },
  // Socket.IO upgrades must reach the Function without a trailing-slash redirect.
  skipTrailingSlashRedirect: true,
  outputFileTracingIncludes: {
    "/api/extension/download": ["./extension/**/*"],
  },
  allowedDevOrigins: [
    ...new Set(["localhost", "127.0.0.1", "[::1]", ...origins]),
  ],
};
export default config;
