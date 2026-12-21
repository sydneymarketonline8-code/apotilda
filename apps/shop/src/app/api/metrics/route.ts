import { NextResponse } from "next/server";
import { isSensitiveRoute } from "@pharmacy/core/sensitive-routes";

export const dynamic = "force-dynamic";

/**
 * Cookieless first-party page counter. Stores path counts in memory only:
 * no cookies, no IP address, no user agent, no query string. Health routes are
 * dropped even if a client sends them.
 */
const counts = new Map<string, number>();

export async function POST(req: Request) {
  try {
    const { path } = (await req.json()) as { path?: unknown };
    if (typeof path === "string" && path.startsWith("/") && path.length < 200 && !isSensitiveRoute(path)) {
      const clean = path.split("?")[0]!;
      counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }
  } catch {
    /* ignore */
  }
  return new NextResponse(null, { status: 204 });
}
