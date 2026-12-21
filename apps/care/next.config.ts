import type { NextConfig } from "next";
import { securityHeaders } from "../../packages/core/src/security-headers";

/**
 * apps/care is served behind the same origin as the shop (reverse proxy).
 * Its static assets live under /_care so the proxy can route them.
 */
/** The hosts this app is reached under: the public site, plus the development proxy. */
function publicHosts(): string[] {
  const hosts = [process.env.DOMAIN, process.env.CARE_URL, process.env.SHOP_URL]
    .filter((v): v is string => !!v && !v.includes("TODO"))
    .map((v) => v.replace(/^https?:\/\//, "").replace(/\/.*$/, "").trim())
    .filter(Boolean);
  return [...new Set([...hosts, "localhost:3100", "localhost:3101"])];
}

const config: NextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_ZONE: "care" },
  poweredByHeader: false,
  agentRules: false,

  assetPrefix: "/_care",
  output: "standalone",
  transpilePackages: ["@pharmacy/ui", "@pharmacy/core"],
  serverExternalPackages: ["@electric-sql/pglite"],
  // Product CSV uploads (/team/produkte) travel through a Server Action, whose body
  // defaults to 1 MB; a price list for a full range is bigger than that.
  //
  // `allowedOrigins` is what makes Server Actions work behind the proxy at all: the
  // request reaches this app with the proxy's own host in `x-forwarded-host` and the
  // public site in `origin`, and Next refuses that mismatch as a forged cross-site
  // action unless the public host is named here. It is a CSRF control, so the list
  // holds our own hosts only. `DOMAIN` must therefore be set when the app is **built**
  // (see DEPLOYMENT.md); without it every form that posts to an action returns 500.
  experimental: { serverActions: { bodySizeLimit: "8mb", allowedOrigins: publicHosts() } },
  async rewrites() {
    return { beforeFiles: [{ source: "/_care/_next/:path*", destination: "/_next/:path*" }] };
  },
  async headers() {
    return [
      { source: "/:path*", headers: [...securityHeaders({ dev: process.env.NODE_ENV !== "production" }), { key: "Cache-Control", value: "no-store" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};
export default config;
