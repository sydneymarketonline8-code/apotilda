import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db/client";
import { audit } from "@/server/audit";
import { createSession } from "@/server/auth";
import { verifyPassword } from "@/server/crypto";
import { assertSameOrigin, clientKey, jsonError, rateLimit, readBody } from "@/server/security";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  if (!rateLimit(`login:${clientKey(req)}`, 10, 60_000)) return jsonError(429, "Too many sign-in attempts. Please wait a minute.");
  const parsed = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) }).safeParse(await readBody(req));
  if (!parsed.success) return jsonError(422, "Please enter your e-mail address and password.");
  const [c] = await (await db()).select().from(schema.customers).where(eq(schema.customers.email, parsed.data.email));
  // Same message and similar timing whether or not the account exists.
  const ok = c ? await verifyPassword(parsed.data.password, c.passwordHash) : await verifyPassword(parsed.data.password, "scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAA");
  if (!c || !ok) return jsonError(401, "That e-mail address or password is not correct.");
  await createSession("customer", c.id);
  await audit("CUSTOMER", c.id, "account.login", `customer:${c.id}`, { method: "password" });
  return NextResponse.json({ ok: true });
}
