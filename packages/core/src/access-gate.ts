/**
 * Keeps a deployment off the public internet (D56).
 *
 * While `SITE_PASSWORD` is set, every request to either app has to carry HTTP
 * Basic credentials whose password matches it; anything else gets 401 with a
 * `WWW-Authenticate` challenge, so a browser asks and a crawler leaves. With the
 * variable unset the gate does nothing at all, which is what development, the
 * test suite and a local demo see.
 *
 * Basic rather than a cookie and a login form: it covers every route including
 * assets, feeds and API handlers, it needs no session store, and a request
 * without it is refused before any page code runs. The user name is ignored —
 * the password is the whole credential.
 *
 * It is a gate, not a security boundary for what lies behind it. Staff login,
 * the internal API token and every permission check still apply underneath.
 */

export const GATE_REALM = 'Basic realm="Not open to the public", charset="UTF-8"';

export const GATE_MESSAGE = "This deployment is not open to the public.";

/** The password the gate expects, or "" when there is no gate. */
export function gatePassword(env: Record<string, string | undefined>): string {
  return (env.SITE_PASSWORD ?? "").trim();
}

/**
 * Paths the gate lets through. Only the service-to-service API, which care uses
 * to reach the catalogue: it carries `x-internal-token` and is refused without
 * it, so a browser gains nothing here, while putting it behind Basic auth would
 * break the back office the moment the gate is switched on.
 */
export function gateExempt(pathname: string): boolean {
  return pathname.startsWith("/api/internal/");
}

/** Length-independent comparison, so a wrong password reveals nothing by timing. */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** True when the Authorization header carries the expected password. */
export function gateAccepts(authorization: string | null | undefined, expected: string): boolean {
  if (!expected || !authorization || !/^Basic /i.test(authorization)) return false;
  let decoded: string;
  try {
    decoded = atob(authorization.slice(6).trim());
  } catch {
    return false;
  }
  const colon = decoded.indexOf(":");
  if (colon < 0) return false;
  return sameSecret(decoded.slice(colon + 1), expected);
}

/** Headers of the 401 challenge. `noindex` as well, in case a crawler reads the body. */
export function gateChallengeHeaders(): Record<string, string> {
  return {
    "www-authenticate": GATE_REALM,
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "no-store",
    "x-robots-tag": "noindex, nofollow",
  };
}
