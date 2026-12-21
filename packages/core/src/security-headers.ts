/**
 * Strict security headers shared by both apps. No third-party origin is
 * allowed by default; optional marketing scripts must be added here
 * explicitly and are still blocked on health pages by the consent manager.
 */
export function securityHeaders({ dev }: { dev: boolean }) {
  const csp = [
    "default-src 'self'",
    // Next.js needs inline bootstrap scripts; 'unsafe-eval' only for the dev overlay.
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // No remote image host, ever: catalogue photos from a supplier CDN are fetched by
    // the server and served from our own origin (/api/catalog/bild, D36). Product pages
    // of medicines are health pages, where no third-party request may happen (D25).
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "media-src 'self' blob:",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(self), interest-cohort=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
  ];
}
