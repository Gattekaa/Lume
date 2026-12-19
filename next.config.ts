import type { NextConfig } from "next";
const origins = (process.env.WEB_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((value) => new URL(value.trim()).hostname);
const config: NextConfig = {
  devIndicators: false,
  experimental: {
    extensionAlias: { ".js": [".ts", ".tsx", ".js"] },
  },
  outputFileTracingIncludes: {
    "/api/extension/download": ["./extension/**/*"],
  },
  async headers() {
    return ["/new", "/join/:path*", "/room/:path*", "/api/:path*"].map(
      (source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      }),
    );
  },
  allowedDevOrigins: [
    ...new Set(["localhost", "127.0.0.1", "[::1]", ...origins]),
  ],
};
export default config;
