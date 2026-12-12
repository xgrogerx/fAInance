import type { NextConfig } from "next";

/** Адрес backend на Express. Сайт сам не работает с базой: все /api/... запросы уходят туда */
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4000";

/**
 * Демо-режим без backend: явно NEXT_PUBLIC_DEMO=1, или сборка на Vercel без BACKEND_URL.
 * Тогда сайт работает сам по себе на данных примера (см. src/lib/demo.ts).
 */
const DEMO = process.env.NEXT_PUBLIC_DEMO ?? (process.env.VERCEL && !process.env.BACKEND_URL ? "1" : "0");

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_DEMO: DEMO },
  reactStrictMode: true,
  output: "standalone", // для Docker: сборка с минимальным сервером
  // В демо-режиме (NEXT_PUBLIC_DEMO=1, например на Vercel без backend) запросы /api не нужны
  async rewrites() {
    if (DEMO === "1") return [];
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;
