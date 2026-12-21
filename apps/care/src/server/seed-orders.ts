import { eq, inArray } from "drizzle-orm";
import type { Db } from "../db/open";
import * as schema from "../db/schema";
import { DEV_CUSTOMERS, SEED_ORDERS } from "../../scripts/dev-accounts";
import { encrypt } from "./crypto";

const noFlags = { coldChain: false };

/** Demo orders for the back-office tests: two waiting for confirmation, one already paid, one cold-chain. */
const DEMO = [
  { ref: SEED_ORDERS.reviewA, customer: "A", status: "eingereicht", shippingMethod: "standard", item: { productId: "DEMO-100020", name: "Tessaro Care Drops Sensitive", packLabel: "10 ml", unitPriceCents: 899 } },
  { ref: SEED_ORDERS.blockedPaid, customer: "B", status: "bezahlt", shippingMethod: "cold", item: { productId: "DEMO-100015", name: "Quivra Fresh Capsules", packLabel: "30 St", unitPriceCents: 2490, flags: { coldChain: true } } },
  { ref: SEED_ORDERS.reviewB, customer: "B", status: "eingereicht", shippingMethod: "standard", item: { productId: "DEMO-100024", name: "Tessaro Digital Scale", packLabel: "1 St", unitPriceCents: 3999 } },
  { ref: SEED_ORDERS.blockedReview, customer: "A", status: "rueckfrage", shippingMethod: "standard", item: { productId: "DEMO-100022", name: "Tessaro Replacement Filters", packLabel: "50 St", unitPriceCents: 1890 } },
] as const;

/**
 * (Re)creates the demo orders used by the back-office tests.
 * Development only: callers must refuse to run this in production.
 */
export async function seedDemoOrders(d: Db<typeof schema>) {
  if (process.env.NODE_ENV === "production") throw new Error("seed orders are development-only");
  const refs = DEMO.map((o) => o.ref as string);
  const old = await d.select({ id: schema.orders.id }).from(schema.orders).where(inArray(schema.orders.ref, refs));
  const oldIds = old.map((o) => o.id);
  if (oldIds.length) {
    await d.delete(schema.orderItems).where(inArray(schema.orderItems.orderId, oldIds));
    await d.delete(schema.orderEvents).where(inArray(schema.orderEvents.orderId, oldIds));
    await d.delete(schema.consents).where(inArray(schema.consents.orderId, oldIds));
    await d.delete(schema.messages).where(inArray(schema.messages.orderId, oldIds));
    await d.delete(schema.orders).where(inArray(schema.orders.id, oldIds));
  }
  for (const o of DEMO) {
    const c = DEV_CUSTOMERS.find((x) => x.key === o.customer)!;
    const [cust] = await d.select().from(schema.customers).where(eq(schema.customers.email, c.email));
    if (!cust) throw new Error(`demo customer ${c.email} missing`);
    const [order] = await d
      .insert(schema.orders)
      .values({
        ref: o.ref,
        customerId: cust.id,
        status: o.status,
        shippingMethod: o.shippingMethod,
        shippingAddress: { name: `${c.firstName} ${c.lastName}`, street: "1 Example Street", zip: "10115", city: "Berlin", country: "DE" },
        phone: "030 1234567",
        paymentMethod: "invoice",
        subtotalCents: o.item.unitPriceCents,
        totalCents: o.item.unitPriceCents,
        insuredValueCents: o.item.unitPriceCents,
        releasedAt: o.status === "bezahlt" ? new Date() : null,
      })
      .returning();
    const id = order!.id;
    await d.insert(schema.orderItems).values({ orderId: id, quantity: 1, flags: noFlags, ...o.item });
    await d.insert(schema.orderEvents).values({ orderId: id, fromStatus: null, toStatus: "eingereicht", actorType: "CUSTOMER", actorId: cust.id });
    if (o.status !== "eingereicht") await d.insert(schema.orderEvents).values({ orderId: id, fromStatus: "eingereicht", toStatus: o.status, actorType: "SYSTEM", actorId: null, noteEnc: encrypt("Demo record") });
  }
}
