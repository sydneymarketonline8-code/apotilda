import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { paymentMethods, shippingMethodIds } from "@pharmacy/core";
import { CART_COOKIE, readCart, type CartData } from "@pharmacy/core/cart-cookie";
import { currentCustomer } from "@/server/auth";
import { createShopOrder, OrderError } from "@/server/orders";
import { assertSameOrigin, clientKey, jsonError, rateLimit } from "@/server/security";

const input = z.object({
  email: z.string().trim().email().max(200).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  address: z.object({
    name: z.string().trim().min(2).max(120),
    street: z.string().trim().min(2).max(120),
    zip: z.string().trim().regex(/^\d{5}$/, "Please give a five-digit postcode."),
    city: z.string().trim().min(2).max(80),
    country: z.literal("DE").default("DE"),
    packstation: z.string().trim().max(10).optional(),
    postNumber: z.string().trim().max(12).optional(),
  }),
  shippingMethod: z.enum(shippingMethodIds),
  paymentMethod: z.enum(paymentMethods),
  termsAccepted: z.boolean(),
  /** Optional: items sent directly (API clients). The cookie cart is used otherwise. */
  items: z.array(z.object({ id: z.string().max(40), q: z.number().int().min(1).max(99) })).max(50).optional(),
});

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  if (!rateLimit(`order:${clientKey(req)}`, 20, 60_000)) return jsonError(429, "Too many requests.");
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(422, parsed.error.issues[0]?.message ?? "Please check your entries.");
  const jar = await cookies();
  const cart: CartData = readCart(jar.get(CART_COOKIE)?.value);
  const items = parsed.data.items ?? cart.items;
  const customer = await currentCustomer();
  try {
    const { order, guestToken } = await createShopOrder({
      items,
      coupon: parsed.data.items ? null : (cart.coupon ?? null),
      customerId: customer?.id ?? null,
      guestEmail: customer ? null : (parsed.data.email ?? null),
      phone: parsed.data.phone ?? null,
      address: { ...parsed.data.address, country: "DE" },
      shippingMethod: parsed.data.shippingMethod,
      paymentMethod: parsed.data.paymentMethod,
      termsAccepted: parsed.data.termsAccepted,
    });
    if (!parsed.data.items) jar.delete(CART_COOKIE);
    return NextResponse.json({ ok: true, ref: order.ref, id: order.id, guestToken });
  } catch (e) {
    if (e instanceof OrderError) return jsonError(e.status, e.message, e.code);
    throw e;
  }
}
