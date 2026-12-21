import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getConfig } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { assertSameOrigin, clientKey, rateLimit } from "@/server/security";

export const dynamic = "force-dynamic";

/** Newsletter with double opt-in. The confirmation link carries only a random token. */
export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  if (!rateLimit(`nl:${clientKey(req)}`, 5, 60_000)) return NextResponse.redirect(new URL("/newsletter?status=limit", req.url), 303);
  const form = await req.formData();
  const parsed = z.string().email().max(200).safeParse(form.get("email"));
  if (!parsed.success) return NextResponse.redirect(new URL("/newsletter?status=invalid", req.url), 303);
  const d = await db();
  const token = randomBytes(24).toString("base64url");
  const [existing] = await d.select().from(schema.newsletterSubscriptions).where(eq(schema.newsletterSubscriptions.email, parsed.data.toLowerCase()));
  if (!existing) await d.insert(schema.newsletterSubscriptions).values({ email: parsed.data.toLowerCase(), token });
  else if (!existing.confirmedAt) await d.update(schema.newsletterSubscriptions).set({ token }).where(eq(schema.newsletterSubscriptions.id, existing.id));
  if (!existing?.confirmedAt) {
    const link = `${getConfig().SHOP_URL}/newsletter/bestaetigen?token=${token}`;
    await d.insert(schema.outbox).values({ to: parsed.data, subject: "Please confirm your newsletter subscription", text: `Please confirm your subscription: ${link}\n\nIf you did not subscribe, simply ignore this e-mail.`, category: "newsletter_optin" });
  }
  // Same response whether or not the address exists (no enumeration).
  return NextResponse.redirect(new URL("/newsletter?status=sent", req.url), 303);
}
