import type { NextConfig } from "next";

/** Адрес backend на Express. Сайт сам не работает с базой: все /api/... запросы уходят туда */
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone", // для Docker: сборка с минимальным сервером
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;
