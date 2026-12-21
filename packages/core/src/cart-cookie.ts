import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * The cart lives in a signed cookie shared by shop and care (same parent
 * domain in production, same host in development). It contains product ids
 * and quantities only. Prices and eligibility are always re-checked on the
 * server that reads it.
 */
export const CART_COOKIE = "cart";

export const cartSchema = z.object({
  v: z.literal(1),
  items: z.array(z.object({ id: z.string().max(40), q: z.number().int().min(1).max(99) })).max(50),
  coupon: z.string().max(40).nullable().optional(),
});
export type CartData = z.infer<typeof cartSchema>;

export const emptyCart: CartData = { v: 1, items: [], coupon: null };

function secret(): string {
  const s = process.env.CART_SECRET ?? (process.env.NODE_ENV === "production" ? "" : "dev-only-cart-secret");
  if (!s) throw new Error("CART_SECRET is not set");
  return s;
}

export function signCart(cart: CartData): string {
  const body = Buffer.from(JSON.stringify(cart)).toString("base64url");
  const mac = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function readCart(raw: string | undefined | null): CartData {
  if (!raw) return { ...emptyCart, items: [] };
  const [body, mac] = raw.split(".");
  if (!body || !mac) return { ...emptyCart, items: [] };
  const expected = createHmac("sha256", secret()).update(body).digest();
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ...emptyCart, items: [] };
  try {
    return cartSchema.parse(JSON.parse(Buffer.from(body, "base64url").toString("utf8")));
  } catch {
    return { ...emptyCart, items: [] };
  }
}
