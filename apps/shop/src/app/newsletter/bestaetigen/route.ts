import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";

export const dynamic = "force-dynamic";

/** Double opt-in confirmation. The token is single-use. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return NextResponse.redirect(new URL("/newsletter?status=expired", req.url), 303);
  const d = await db();
  const [s] = await d.select().from(schema.newsletterSubscriptions).where(eq(schema.newsletterSubscriptions.token, token));
  if (!s || s.confirmedAt) return NextResponse.redirect(new URL("/newsletter?status=expired", req.url), 303);
  await d.update(schema.newsletterSubscriptions).set({ confirmedAt: new Date(), token: `used-${s.id}-${Date.now()}` }).where(eq(schema.newsletterSubscriptions.id, s.id));
  return NextResponse.redirect(new URL("/newsletter?status=confirmed", req.url), 303);
}
