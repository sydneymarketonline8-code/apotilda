import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getConfig } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { audit } from "@/server/audit";
import { createSession } from "@/server/auth";
import { hashPassword, randomToken, sha256 } from "@/server/crypto";
import { email } from "@/server/providers";
import { assertSameOrigin, clientKey, jsonError, rateLimit, readBody } from "@/server/security";

const input = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(10, "The password must be at least 10 characters long.").max(200),
  terms: z.literal("on", { message: "Please accept the terms and the privacy notice." }),
});

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  if (!rateLimit(`reg:${clientKey(req)}`, 10, 60_000)) return jsonError(429, "Too many attempts. Please wait a moment.");
  const parsed = input.safeParse(await readBody(req));
  if (!parsed.success) return jsonError(422, parsed.error.issues[0]?.message ?? "Please check your entries.");
  const d = await db();
  const [exists] = await d.select({ id: schema.customers.id }).from(schema.customers).where(eq(schema.customers.email, parsed.data.email));
  if (exists) return jsonError(409, "An account already exists for this e-mail address. Please sign in.");
  const [c] = await d
    .insert(schema.customers)
    .values({ email: parsed.data.email, passwordHash: await hashPassword(parsed.data.password), firstName: parsed.data.firstName, lastName: parsed.data.lastName })
    .returning();
  await d.insert(schema.consents).values([
    { customerId: c!.id, kind: "terms", version: "2026-01", text: "AGB akzeptiert" },
    { customerId: c!.id, kind: "privacy_notice", version: "2026-01", text: "Privacy notice acknowledged" },
  ]);
  const token = randomToken();
  await d.insert(schema.emailTokens).values({ id: sha256(token), customerId: c!.id, purpose: "verify", expiresAt: new Date(Date.now() + 48 * 3600_000) });
  await email().send({ to: c!.email, category: "verification", subject: "Please confirm your e-mail address", text: `Please confirm your e-mail address: ${getConfig().SHOP_URL}/verifizieren?token=${token}` });
  await audit("CUSTOMER", c!.id, "account.register", `customer:${c!.id}`);
  await createSession("customer", c!.id);
  return NextResponse.json({ ok: true });
}
