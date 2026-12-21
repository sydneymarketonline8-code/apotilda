import { NextResponse } from "next/server";
import { z } from "zod";
import { answer } from "@/server/assistant";
import { assertSameOrigin, clientKey, rateLimit } from "@/server/security";

export const dynamic = "force-dynamic";

/** Stateless: questions are neither stored nor logged. */
export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  if (!rateLimit(`as:${clientKey(req)}`, 20, 60_000)) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const p = z.object({ q: z.string().trim().min(2).max(500) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Please enter a question." }, { status: 400 });
  return NextResponse.json(await answer(p.data.q), { headers: { "cache-control": "no-store" } });
}
