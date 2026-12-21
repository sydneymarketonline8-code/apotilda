import type { NextConfig } from "next";
import { securityHeaders } from "../../packages/core/src/security-headers";
import { CARE_PREFIXES } from "../../packages/core/src/zones";

const CARE = process.env.CARE_INTERNAL_URL ?? "http://localhost:3101";

/**
 * Paths owned by apps/care (health data). In development the shop proxies them
 * so the whole site runs on one origin; in production a reverse proxy does the
 * same routing (see DEPLOYMENT.md).
 */
// With no care service deployed (CARE_INTERNAL_URL unset in production) the shop must not
// proxy these paths to a host that does not exist: it answers them with its own 404 instead.
const careDeployed = process.env.NODE_ENV !== "production" || !!process.env.CARE_INTERNAL_URL;
const carePaths: readonly string[] = careDeployed ? CARE_PREFIXES : [];

const config: NextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_ZONE: "shop" },
  poweredByHeader: false,
  agentRules: false,
  output: "standalone",
  // Development proxy to apps/care: first compiles can exceed the 30 s default.
  experimental: { proxyTimeout: 120_000 },
  transpilePackages: ["@pharmacy/ui", "@pharmacy/core"],
  serverExternalPackages: ["@electric-sql/pglite"],
  async rewrites() {
    return {
      beforeFiles: carePaths.flatMap((p) => [
        { source: `/${p}`, destination: `${CARE}/${p}` },
        { source: `/${p}/:path*`, destination: `${CARE}/${p}/:path*` },
      ]),
    };
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders({ dev: process.env.NODE_ENV !== "production" }) }];
  },
};
export default config;
