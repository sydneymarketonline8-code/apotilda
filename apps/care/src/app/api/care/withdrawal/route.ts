import { NextResponse } from "next/server";
import { z } from "zod";
import { formatDateTime } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { audit } from "@/server/audit";
import { email } from "@/server/providers";
import { assertSameOrigin, clientKey, jsonError, rateLimit } from "@/server/security";
import { eq } from "drizzle-orm";

const input = z.object({
  step: z.enum(["review", "confirm"]),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  orderRef: z.string().trim().max(40).optional().default(""),
  statement: z.string().trim().max(1000).optional().default(""),
});

/**
 * "Vertrag widerrufen" (§ 356a BGB): no login, two steps (review → confirm),
 * immediate e-mail receipt stating date and time.
 */
export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  if (!rateLimit(`wd:${clientKey(req)}`, 10, 60_000)) return jsonError(429, "Too many requests.");
  const p = input.safeParse(await req.json().catch(() => null));
  if (!p.success) return jsonError(422, p.error.issues[0]?.message ?? "Please give your name and e-mail address.");
  const statement = p.data.statement || `I hereby withdraw from the contract I concluded${p.data.orderRef ? ` (order ${p.data.orderRef})` : ""}.`;
  if (p.data.step === "review") return NextResponse.json({ ok: true, preview: { ...p.data, statement } });
  const d = await db();
  const confirmedAt = new Date();
  const ref = `W-${confirmedAt.getFullYear()}-${Math.floor(Math.random() * 1e8).toString().padStart(8, "0")}`;
  const [w] = await d.insert(schema.withdrawals).values({ ref, name: p.data.name, email: p.data.email, orderRef: p.data.orderRef || null, statement, confirmedAt }).returning();
  const at = formatDateTime(confirmedAt);
  await email().send({
    to: p.data.email,
    category: "withdrawal",
    subject: `Acknowledgement of your withdrawal ${ref}`,
    text: `Dear ${p.data.name},\n\nwe confirm that we received your withdrawal on ${at}.\nReference: ${ref}\n${p.data.orderRef ? `Order: ${p.data.orderRef}\n` : ""}\nYour statement:\n${statement}\n`,
  });
  await d.update(schema.withdrawals).set({ receiptSentAt: new Date() }).where(eq(schema.withdrawals.id, w!.id));
  await audit("PUBLIC", null, "withdrawal.confirm", `withdrawal:${w!.id}`);
  return NextResponse.json({ ok: true, ref, confirmedAt: confirmedAt.toISOString(), confirmedAtText: at });
}
