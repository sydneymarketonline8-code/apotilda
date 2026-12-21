import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db/client";
import { audit } from "@/server/audit";
import { createSession } from "@/server/auth";
import { verifyPassword } from "@/server/crypto";
import { assertSameOrigin, clientKey, jsonError, rateLimit, readBody } from "@/server/security";

/**
 * Staff login with a password only: the password is also the identifier, so it is
 * checked against every active staff account. Every account is verified on each
 * attempt (no early exit), so the runtime does not reveal which one matched, and a
 * password shared by two accounts is refused instead of signing in the wrong person.
 */
export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  if (!rateLimit(`team:${clientKey(req)}`, 10, 60_000)) return jsonError(429, "Too many attempts.");
  const p = z.object({ password: z.string().min(1).max(200) }).safeParse(await readBody(req));
  if (!p.success) return jsonError(422, "Please enter your password.");
  const staff = await (await db()).select().from(schema.staff).where(eq(schema.staff.active, true));
  const matches: typeof staff = [];
  for (const m of staff) if (await verifyPassword(p.data.password, m.passwordHash)) matches.push(m);
  const m = matches.length === 1 ? matches[0]! : null;
  if (!m) {
    // Ambiguous (two accounts, same password) is a configuration error, not a sign-in.
    await audit("STAFF", null, "staff.login.failed", "staff:unbekannt", { reason: matches.length > 1 ? "password_not_unique" : "no_match" });
    return jsonError(401, "Sign-in failed.");
  }
  await createSession("staff", m.id);
  await audit("STAFF", m.id, "staff.login", `staff:${m.id}`);
  return NextResponse.json({ ok: true });
}
