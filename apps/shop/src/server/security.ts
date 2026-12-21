import "server-only";
import { NextResponse } from "next/server";

/**
 * CSRF protection for state-changing requests: the Origin (or Referer) must
 * match the Host. Cookies are additionally SameSite=Lax.
 */
export function assertSameOrigin(req: Request): NextResponse | null {
  const origin = req.headers.get("origin") ?? req.headers.get("referer");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  try {
    if (new URL(origin).host !== host) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  } catch {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  return null;
}

/** Service-to-service calls from apps/care. */
export function assertInternal(req: Request): NextResponse | null {
  const expected = process.env.INTERNAL_API_TOKEN ?? (process.env.NODE_ENV === "production" ? "" : "dev-internal-token");
  if (!expected || req.headers.get("x-internal-token") !== expected) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return null;
}

/** Simple fixed-window rate limiter (per process). Replace with a shared store when scaling out. */
const buckets = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  b.n++;
  return b.n <= limit;
}

export function clientKey(req: Request): string {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local").trim();
}
