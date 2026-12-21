import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { audit } from "@/server/audit";
import { currentCustomer } from "@/server/auth";
import { decrypt } from "@/server/crypto";
import { jsonError } from "@/server/security";

/** Art. 15/20 GDPR export of everything stored for the signed-in customer. */
export async function GET() {
  const c = await currentCustomer();
  if (!c) return jsonError(401, "Please sign in.");
  const d = await db();
  const orders = await d.select().from(schema.orders).where(eq(schema.orders.customerId, c.id));
  const ids = orders.map((o) => o.id);
  const data = {
    exportedAt: new Date().toISOString(),
    customer: { email: c.email, firstName: c.firstName, lastName: c.lastName, phone: c.phone, points: c.points, createdAt: c.createdAt },
    addresses: await d.select().from(schema.addresses).where(eq(schema.addresses.customerId, c.id)),
    consents: await d.select().from(schema.consents).where(eq(schema.consents.customerId, c.id)),
    orders,
    orderItems: ids.length ? await d.select().from(schema.orderItems).where(inArray(schema.orderItems.orderId, ids)) : [],
    messages: (await d.select().from(schema.messages).where(eq(schema.messages.customerId, c.id))).map((m) => ({ direction: m.direction, at: m.createdAt, body: decrypt(m.bodyEnc) })),
  };
  await d.insert(schema.dataRequests).values({ customerId: c.id, kind: "export", completedAt: new Date() });
  await audit("CUSTOMER", c.id, "privacy.export", `customer:${c.id}`);
  return new Response(JSON.stringify(data, null, 2), { headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="meine-daten.json"', "cache-control": "no-store" } });
}
