/**
 * Routes on which no marketing or analytics script may ever load, even after consent
 * (section 11.5). These are the pages that carry personal data — the account, the
 * checkout and the back office — plus the catalogue and the advice content, which stay
 * on the list so that browsing behaviour is never shared with a third party (D43; the
 * rule began as a health-data rule and the pharmacy routes went in D39).
 */
export const SENSITIVE_ROUTE_PREFIXES = [
  "/konto",
  "/kasse",
  "/team",
  "/sortiment",
  "/ratgeber",
  "/assistent",
] as const;

export function isSensitiveRoute(pathname: string): boolean {
  return SENSITIVE_ROUTE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
