import { NextResponse } from "next/server";
import { z } from "zod";
import { searchProvider } from "@/server/search";
import { clientKey, rateLimit } from "@/server/security";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!rateLimit(`suggest:${clientKey(req)}`, 120, 60_000)) return NextResponse.json({ items: [] }, { status: 429 });
  const parsed = z.object({ q: z.string().max(60) }).safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ items: [] }, { status: 400 });
  return NextResponse.json({ items: await searchProvider().suggest(parsed.data.q) }, { headers: { "cache-control": "no-store" } });
}
