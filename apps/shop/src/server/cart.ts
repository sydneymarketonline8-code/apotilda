import "server-only";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { applyPromotions, availableShipping, getConfig, type Coupon } from "@pharmacy/core";
import { CART_COOKIE, readCart, signCart, type CartData } from "@pharmacy/core/cart-cookie";
import { db, schema } from "@/db/client";
import { getProductsByIds, toCore, type ProductRow } from "./catalog";

export async function getCartData(): Promise<CartData> {
  const jar = await cookies();
  return readCart(jar.get(CART_COOKIE)?.value);
}

export async function saveCartData(cart: CartData) {
  const jar = await cookies();
  jar.set(CART_COOKIE, signCart(cart), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function findCoupon(code: string | null | undefined): Promise<Coupon | null> {
  if (!code) return null;
  const d = await db();
  const [c] = await d.select().from(schema.coupons).where(eq(schema.coupons.code, code.toUpperCase()));
  if (!c) return null;
  return { code: c.code, kind: c.kind, value: c.value, minOrderCents: c.minOrderCents ?? undefined, scope: c.scope, validUntil: c.validUntil?.toISOString() ?? null };
}

export interface CartLineView {
  product: ProductRow;
  quantity: number;
  grossCents: number;
  discountCents: number;
  netCents: number;
}

export async function resolveCart(cart: CartData) {
  const rows = await getProductsByIds(cart.items.map((i) => i.id));
  const lines = cart.items
    .map((i) => ({ product: rows.find((r) => r.id === i.id), quantity: i.q }))
    .filter((l): l is { product: ProductRow; quantity: number } => !!l.product);
  const coupon = await findCoupon(cart.coupon);
  const priced = applyPromotions({ lines: lines.map((l) => ({ product: toCore(l.product), quantity: l.quantity })), coupon });
  const views: CartLineView[] = lines.map((l, i) => ({ product: l.product, quantity: l.quantity, grossCents: priced.lines[i]!.grossCents, discountCents: priced.lines[i]!.discountCents, netCents: priced.lines[i]!.netCents }));
  const cfg = getConfig();
  const cold = views.filter((v) => v.product.flags.coldChain);
  const shop = views.filter((v) => !v.product.flags.coldChain);
  const merchandise = priced.totalCents;
  const threshold = Math.round((cold.length ? cfg.FREE_SHIPPING_FROM_COLD : cfg.FREE_SHIPPING_FROM) * 100);
  const shipping = availableShipping(cfg, lines.map((l) => ({ product: toCore(l.product), quantity: l.quantity })), null, merchandise);
  const cheapest = shipping.filter((s) => s.available && !s.method.postcodePrefixes).sort((a, b) => a.feeCents - b.feeCents)[0];
  return {
    lines: views,
    groups: { shop, cold },
    count: views.reduce((a, v) => a + v.quantity, 0),
    subtotalCents: priced.subtotalCents,
    couponDiscountCents: priced.couponDiscountCents,
    totalCents: merchandise,
    coupon: coupon ? { code: coupon.code, applied: priced.couponDiscountCents > 0 } : cart.coupon ? { code: cart.coupon, applied: false } : null,
    messages: priced.messages,
    freeShipping: { thresholdCents: threshold, missingCents: Math.max(0, threshold - merchandise) },
    shippingFromCents: cheapest?.feeCents ?? 0,
  };
}
