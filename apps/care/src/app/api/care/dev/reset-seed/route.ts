import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { audit } from "@/server/audit";
import { assertSameOrigin, jsonError } from "@/server/security";
import { seedDemoOrders } from "@/server/seed-orders";

/** Development only: restores the seeded prescription orders so end-to-end tests are repeatable. */
export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production") return jsonError(404, "Not found.");
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  await seedDemoOrders(await db());
  await audit("SYSTEM", null, "dev.reset_seed_orders", "seed");
  return NextResponse.json({ ok: true });
}
