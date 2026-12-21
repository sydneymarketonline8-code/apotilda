import "server-only";
import { NextResponse } from "next/server";
import { getConfig } from "@pharmacy/core";

/** Allowed browser origins: the public site origin (behind the proxy) and the care origin itself. */
function allowedHosts(req: Request): string[] {
  const cfg = getConfig();
  const hosts = [new URL(cfg.SHOP_URL).host, new URL(cfg.CARE_URL).host];
  const h = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (h) hosts.push(h);
  return hosts;
}

/** CSRF: state-changing requests must come from our own pages. Cookies are SameSite=Lax as well. */
export function assertSameOrigin(req: Request): NextResponse | null {
  const origin = req.headers.get("origin") ?? req.headers.get("referer");
  if (!origin) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  try {
    if (!allowedHosts(req).includes(new URL(origin).host)) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  } catch {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  return null;
}

const buckets = new Map<string, { n: number; reset: number }>();
/** Fixed-window limiter per process. Use a shared store (e.g. Redis) when running more than one instance. */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  return ++b.n <= limit;
}
export const clientKey = (req: Request) => (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local").trim();

export function jsonError(status: number, message: string, code?: string) {
  return NextResponse.json({ error: message, code }, { status, headers: { "cache-control": "no-store" } });
}

/** Parses JSON or form bodies. */
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const ct = req.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) return ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  const fd = await req.formData();
  const o: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) o[k] = v;
  return o;
}
