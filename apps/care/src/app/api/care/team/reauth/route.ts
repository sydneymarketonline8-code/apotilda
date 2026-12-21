import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db/client";
import { audit } from "@/server/audit";
import { currentStaff } from "@/server/auth";
import { verifyPassword } from "@/server/crypto";
import { assertSameOrigin, jsonError, readBody } from "@/server/security";

/** Step-up authentication before a pharmacist releases a prescription (valid for 5 minutes). */
export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  const s = await currentStaff();
  if (!s) return jsonError(401, "Not signed in.");
  const p = z.object({ password: z.string().min(1).max(200) }).safeParse(await readBody(req));
  if (!p.success || !(await verifyPassword(p.data.password, s.passwordHash))) {
    await audit("STAFF", s.id, "staff.reauth.failed", `staff:${s.id}`);
    return jsonError(401, "Confirmation failed.");
  }
  await (await db()).update(schema.sessions).set({ reauthAt: new Date() }).where(eq(schema.sessions.id, s.session.id));
  await audit("STAFF", s.id, "staff.reauth", `staff:${s.id}`);
  return NextResponse.json({ ok: true });
}
