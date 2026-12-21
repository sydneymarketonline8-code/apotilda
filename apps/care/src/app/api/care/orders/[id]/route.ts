import { NextResponse } from "next/server";
import { statusLabel } from "@pharmacy/core";
import { audit } from "@/server/audit";
import { currentCustomer } from "@/server/auth";
import { getOrderForCustomer } from "@/server/orders";
import { jsonError } from "@/server/security";

/** Row-level access: a customer can read only their own orders (404 otherwise, no existence leak). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await currentCustomer();
  if (!c) return jsonError(401, "Please sign in.");
  const { id } = await params;
  const r = await getOrderForCustomer(id, c.id);
  if (!r) return jsonError(404, "Not found.");
  await audit("CUSTOMER", c.id, "order.read", `order:${r.order.id}`);
  return NextResponse.json(
    { ref: r.order.ref, status: r.order.status, statusLabel: statusLabel(r.order.status), items: r.items.map((i) => ({ name: i.name, quantity: i.quantity })) },
    { headers: { "cache-control": "no-store" } },
  );
}
