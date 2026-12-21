import { randomInt } from "node:crypto";
import "server-only";
import { and, desc, eq } from "drizzle-orm";
import {
  addWorkingDays,
  applyPromotions,
  availableShipping,
  canTransition,
  evaluateDispatch,
  getConfig,
  isPspMethod,
  isWhatsAppCheckout,
  type Actor,
  type OrderState,
  type PaymentMethod,
  type ShippingMethodId,
} from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { audit } from "./audit";
import { encrypt, randomToken, sha256 } from "./crypto";
import { email, payment, shipping } from "./providers";
import { fetchProducts, toCore, type ShopProduct } from "./shop-client";

export class OrderError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = "order_error",
  ) {
    super(message);
  }
}

export type Order = typeof schema.orders.$inferSelect;
export type OrderItem = typeof schema.orderItems.$inferSelect;

function orderRef(prefix: "B" | "R") {
  // Cryptographic RNG: references must not be guessable or reveal order volume.
  const n = randomInt(0, 100_000_000).toString().padStart(8, "0");
  return `${prefix}-${new Date().getFullYear()}-${n}`;
}

export interface CheckoutInput {
  items: { id: string; q: number }[];
  coupon: string | null;
  customerId: string | null;
  guestEmail: string | null;
  phone: string | null;
  address: { name: string; street: string; zip: string; city: string; country: string; packstation?: string; postNumber?: string };
  shippingMethod: ShippingMethodId;
  paymentMethod: PaymentMethod;
  termsAccepted: boolean;
}

export async function priceCart(items: { id: string; q: number }[], coupon: string | null, postcode: string | null) {
  const { products, coupon: c } = await fetchProducts(
    items.map((i) => i.id),
    coupon,
  );
  const lines = items.map((i) => ({ product: products.find((p) => p.id === i.id), quantity: i.q })).filter((l): l is { product: ShopProduct; quantity: number } => !!l.product && l.product.active);
  const priced = applyPromotions({ lines: lines.map((l) => ({ product: toCore(l.product), quantity: l.quantity })), coupon: c });
  const cfg = getConfig();
  const ship = availableShipping(cfg, lines.map((l) => ({ product: toCore(l.product), quantity: l.quantity })), postcode, priced.totalCents);
  return { lines, priced, ship, couponObj: c };
}

/** Creates a shop order. Every rule is re-checked here, independent of the UI. */
export async function createShopOrder(input: CheckoutInput) {
  if (!input.termsAccepted) throw new OrderError(422, "Please accept the terms and conditions.");
  if (input.items.length === 0) throw new OrderError(422, "Your basket is empty.");
  const { lines, priced, ship } = await priceCart(input.items, input.coupon, input.address.zip);
  if (lines.length !== input.items.length) throw new OrderError(422, "One of the articles is no longer available.");

  for (const l of lines) {
    if (l.quantity > l.product.maxOrderQuantity) throw new OrderError(422, `Maximum quantity for ${l.product.name} exceeded.`);
  }

  // Shipping rules (cold chain → refrigerated only, no Packstation) before anything else.
  const choice = ship.find((s) => s.method.id === input.shippingMethod);
  if (!choice || !choice.available) throw new OrderError(422, choice?.reason ?? "That delivery method is not available.", "shipping_unavailable");
  if (input.shippingMethod === "packstation" && (!input.address.packstation || !input.address.postNumber)) throw new OrderError(422, "Please give the parcel locker number and your post number.");

  if (!input.customerId && !input.guestEmail) throw new OrderError(422, "Please give your e-mail address.");

  const d = await db();
  const ref = orderRef("B");
  const guestToken = input.customerId ? null : randomToken(18);
  const shippingCents = choice.feeCents;
  // WhatsApp mode (D32): no payment provider is involved at all, so nothing is
  // authorised here and nothing can be captured later.
  const whatsappMode = isWhatsAppCheckout(getConfig());
  if (whatsappMode && isPspMethod(input.paymentMethod)) throw new OrderError(422, "Online payment is not active at the moment. Your order is confirmed by WhatsApp.", "payment_disabled");
  if (!whatsappMode && !isPspMethod(input.paymentMethod)) throw new OrderError(422, "Please choose a payment method.", "payment_required");
  const auth = isPspMethod(input.paymentMethod) ? await payment().authorize({ orderRef: ref, amountCents: priced.totalCents + shippingCents, method: input.paymentMethod }) : null;
  if (auth && auth.status !== "authorized") throw new OrderError(402, "The payment was not authorised.");

  const [order] = await d
    .insert(schema.orders)
    .values({
      ref,
      customerId: input.customerId,
      guestEmail: input.customerId ? null : input.guestEmail,
      guestTokenHash: guestToken ? sha256(guestToken) : null,
      status: "eingereicht",
      shippingMethod: input.shippingMethod,
      shippingAddress: input.address,
      phone: input.phone,
      paymentMethod: input.paymentMethod,
      paymentAuthId: auth?.authorizationId ?? null,
      subtotalCents: priced.subtotalCents,
      discountCents: priced.couponDiscountCents + priced.pointsDiscountCents,
      shippingCents,
      totalCents: priced.totalCents + shippingCents,
      couponCode: priced.couponDiscountCents > 0 ? (input.coupon ?? null) : null,
      pointsEarned: priced.pointsEarned,
      insuredValueCents: priced.totalCents,
    })
    .returning();
  await d.insert(schema.orderItems).values(
    lines.map((l, i) => ({
      orderId: order!.id,
      productId: l.product.id,
      name: l.product.name,
      packLabel: l.product.packLabel,
      quantity: l.quantity,
      unitPriceCents: l.product.priceCents,
      discountCents: priced.lines[i]!.discountCents,
      flags: { coldChain: l.product.flags.coldChain },
    })),
  );
  await d.insert(schema.orderEvents).values({ orderId: order!.id, fromStatus: null, toStatus: "eingereicht", actorType: input.customerId ? "CUSTOMER" : "GUEST", actorId: input.customerId });
  await audit(input.customerId ? "CUSTOMER" : "GUEST", input.customerId, "order.create", `order:${order!.id}`);

  // Every order is confirmed right away. Capture only happens with a payment
  // provider: in WhatsApp mode the order waits in "Freigegeben" until the shop
  // has the message and agrees the payment (D32).
  await transition(order!.id, "freigegeben", "SYSTEM", null, {});
  if (!whatsappMode) await capture(order!.id);

  const to = input.guestEmail ?? (await customerEmail(input.customerId!));
  await email().send({
    to,
    category: "transactional",
    subject: `Your order ${ref}`,
    // No product names or health data in e-mails.
    text: `Thank you for your order ${ref}.\nYou can see its status and all the details in your customer account${guestToken ? ", or through the link on the confirmation page" : ""}.\n${whatsappMode ? "Please send us the order details by WhatsApp – your order becomes binding only then.\n" : ""}`,
  });
  return { order: order!, guestToken };
}

async function customerEmail(id: string) {
  const [c] = await (await db()).select({ email: schema.customers.email }).from(schema.customers).where(eq(schema.customers.id, id));
  return c!.email;
}

async function capture(orderId: string) {
  const d = await db();
  const [o] = await d.select().from(schema.orders).where(eq(schema.orders.id, orderId));
  if (!o) return;
  if (o.paymentAuthId) await payment().capture(o.paymentAuthId, o.totalCents);
  await transition(orderId, "bezahlt", "SYSTEM", null, {});
  if (o.customerId && o.pointsEarned > 0) {
    const [c] = await d.select().from(schema.customers).where(eq(schema.customers.id, o.customerId));
    if (c) await d.update(schema.customers).set({ points: c.points + o.pointsEarned }).where(eq(schema.customers.id, c.id));
  }
}

export interface TransitionOpts {
  note?: string;
  reauthAt?: Date | null;
}

/**
 * The only function that changes an order's status. Checks the state machine,
 * the actor's role, pharmacist re-authentication and the dispatch rules, then
 * records an order event and an audit entry.
 */
export async function transition(orderId: string, to: OrderState, actor: Actor, actorId: string | null, opts: TransitionOpts) {
  const d = await db();
  const [o] = await d.select().from(schema.orders).where(eq(schema.orders.id, orderId));
  if (!o) throw new OrderError(404, "Order not found.");
  const from = o.status as OrderState;
  const recently = !!opts.reauthAt && Date.now() - new Date(opts.reauthAt).getTime() < 5 * 60_000;
  const check = canTransition(from, to, actor, { recentlyReauthenticated: recently });
  if (!check.ok) {
    await audit(actor, actorId, "order.transition.denied", `order:${o.id}`, { from, to, code: check.code });
    throw new OrderError(check.code === "reauth_required" ? 401 : 403, check.message, check.code);
  }

  const items = await d.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
  if (["freigegeben", "verpackt", "versendet"].includes(to)) {
    const decision = evaluateDispatch({
      items: items.map((i) => ({ product: { id: i.productId, name: i.name, flags: i.flags }, quantity: i.quantity })),
      shippingMethod: o.shippingMethod as ShippingMethodId,
      dispatchDate: new Date(),
      misuseSuspected: o.misuseSuspected,
    });
    // The weekend rule for the cold chain applies on the actual dispatch day only.
    const relevant = to === "freigegeben" ? decision.blockers.filter((b) => b.code !== "cold_weekend") : decision.blockers;
    if (relevant.length) {
      await audit(actor, actorId, "order.dispatch.blocked", `order:${o.id}`, { to, codes: relevant.map((b) => b.code) });
      throw new OrderError(422, relevant.map((b) => b.message).join(" "), "dispatch_blocked");
    }
  }

  const patch: Partial<typeof schema.orders.$inferInsert> = { status: to, updatedAt: new Date() };
  if (to === "freigegeben") {
    patch.releasedAt = new Date();
    patch.releasedBy = actor === "PHARMACIST" ? actorId : null;
    patch.dispatchDeadline = addWorkingDays(new Date(), 2);
  }
  if (to === "abgelehnt" || to === "storniert") {
    patch.refusalReason = opts.note ?? null;
    if (o.paymentAuthId && !["bezahlt", "verpackt", "versendet", "zugestellt"].includes(from)) await payment().void(o.paymentAuthId);
  }
  await d.update(schema.orders).set(patch).where(and(eq(schema.orders.id, o.id), eq(schema.orders.status, from)));
  await d.insert(schema.orderEvents).values({ orderId: o.id, fromStatus: from, toStatus: to, actorType: actor, actorId, noteEnc: opts.note ? encrypt(opts.note) : null });
  await audit(actor, actorId, "order.transition", `order:${o.id}`, { from, to });

  // Orders settled over WhatsApp have no authorisation to capture (D32); the
  // pharmacy books the payment itself and moves the order on by hand.
  const psp = isPspMethod(o.paymentMethod as PaymentMethod);
  if (to === "freigegeben" && actor === "PHARMACIST" && psp) await capture(o.id);
  if (to === "versendet") {
    const s = await shipping().createShipment({ orderRef: o.ref, method: o.shippingMethod, recipientName: o.shippingAddress.name, insuredValueCents: o.insuredValueCents, requirements: [] });
    await d.update(schema.orders).set({ carrier: s.carrier, trackingNumber: s.trackingNumber }).where(eq(schema.orders.id, o.id));
  }
  if (["rueckfrage", "freigegeben", "abgelehnt", "versendet"].includes(to)) {
    const recipient = o.customerId ? await customerEmail(o.customerId) : o.guestEmail;
    if (recipient)
      await email().send({
        to: recipient,
        category: "transactional",
        subject: `An update on your order ${o.ref}`,
        text: `The status of your order ${o.ref} has changed. Please check your customer account.`,
      });
  }
}

/** Ownership-checked read: customers only ever see their own orders. */
export async function getOrderForCustomer(orderId: string, customerId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const d = await db();
  const [o] = await d.select().from(schema.orders).where(and(eq(schema.orders.id, orderId), eq(schema.orders.customerId, customerId)));
  if (!o) return null;
  const items = await d.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
  const events = await d.select().from(schema.orderEvents).where(eq(schema.orderEvents.orderId, o.id)).orderBy(schema.orderEvents.at);
  return { order: o, items, events };
}

export async function getOrderForGuest(ref: string, token: string) {
  const d = await db();
  const [o] = await d.select().from(schema.orders).where(and(eq(schema.orders.ref, ref), eq(schema.orders.guestTokenHash, sha256(token))));
  if (!o) return null;
  const items = await d.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
  return { order: o, items };
}

/** Confirmation page for a signed-in customer: look the order up by its reference. */
export async function getOrderByRefForCustomer(ref: string, customerId: string) {
  if (!/^[A-Z0-9-]{4,30}$/i.test(ref)) return null;
  const d = await db();
  const [o] = await d.select().from(schema.orders).where(and(eq(schema.orders.ref, ref), eq(schema.orders.customerId, customerId)));
  if (!o) return null;
  const items = await d.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
  return { order: o, items };
}

export async function listOrdersForCustomer(customerId: string) {
  const d = await db();
  return d.select().from(schema.orders).where(eq(schema.orders.customerId, customerId)).orderBy(desc(schema.orders.createdAt));
}
