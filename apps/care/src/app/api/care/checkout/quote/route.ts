import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { formatPrice, getConfig, isWhatsAppCheckout, paymentMethods } from "@pharmacy/core";
import { CART_COOKIE, readCart } from "@pharmacy/core/cart-cookie";
import { currentCustomer } from "@/server/auth";
import { priceCart } from "@/server/orders";
import { readBody } from "@/server/security";

/** Server-calculated checkout summary: lines, totals and which shipping methods the cart may use. */
export async function POST(req: Request) {
  const body = await readBody(req);
  const zip = typeof body.zip === "string" ? body.zip.slice(0, 5) : null;
  const cart = readCart((await cookies()).get(CART_COOKIE)?.value);
  const q = await priceCart(cart.items, cart.coupon ?? null, zip);
  const customer = await currentCustomer();
  return NextResponse.json(
    {
      lines: q.lines.map((l, i) => ({ id: l.product.id, name: l.product.name, packLabel: l.product.packLabel, quantity: l.quantity, total: formatPrice(q.priced.lines[i]!.netCents), coldChain: l.product.flags.coldChain })),
      subtotal: formatPrice(q.priced.subtotalCents),
      discount: q.priced.couponDiscountCents ? formatPrice(q.priced.couponDiscountCents) : null,
      totalCents: q.priced.totalCents,
      shipping: q.ship.map((s) => ({ id: s.method.id, label: s.method.label, description: s.method.description, fee: formatPrice(s.feeCents), feeCents: s.feeCents, available: s.available, reason: s.reason ?? null })),
      // WhatsApp mode offers no PSP method at all (D32); the order is settled after the message.
      paymentMethods: isWhatsAppCheckout(getConfig()) ? ["whatsapp"] : paymentMethods.filter((m) => m !== "whatsapp"),
      customer: customer ? { email: customer.email, firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone } : null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
