import type { NextConfig } from "next";

const demo = process.env.DEMO_MODE === "1";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Versão demo: a flag vale também nos componentes de cliente, e o banco só leitura vai junto nas funções.
  env: { NEXT_PUBLIC_DEMO_MODE: demo ? "1" : "" },
  ...(demo ? { outputFileTracingIncludes: { "/*": ["./demo/demo.db"] } } : {}),
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
