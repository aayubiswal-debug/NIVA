import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["web-push", "sql.js", "pg"],
  outputFileTracingIncludes: {
    "/**": ["./node_modules/sql.js/dist/sql-wasm.wasm"],
  },
};

export default nextConfig;
