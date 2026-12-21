import { NextResponse } from "next/server";
import { z } from "zod";
import { formatPrice } from "@pharmacy/core";
import { getProductsByIds } from "@/server/catalog";
import { findCoupon, getCartData, resolveCart, saveCartData } from "@/server/cart";
import { assertSameOrigin } from "@/server/security";

export const dynamic = "force-dynamic";

async function summary() {
  const r = await resolveCart(await getCartData());
  return { count: r.count, totalCents: r.totalCents, totalFormatted: formatPrice(r.totalCents) };
}

export async function GET() {
  return NextResponse.json(await summary(), { headers: { "cache-control": "no-store" } });
}

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), id: z.string().max(40), quantity: z.number().int().min(1).max(99) }),
  z.object({ action: z.literal("set"), id: z.string().max(40), quantity: z.number().int().min(0).max(99) }),
  z.object({ action: z.literal("coupon"), code: z.string().trim().max(40).nullable() }),
]);

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  let input: z.infer<typeof body>;
  try {
    const isForm = req.headers.get("content-type")?.includes("form");
    const raw = isForm ? Object.fromEntries((await req.formData()).entries()) : await req.json();
    if (isForm && "quantity" in raw) (raw as Record<string, unknown>).quantity = Number(raw.quantity);
    input = body.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const cart = await getCartData();
  if (input.action === "coupon") {
    if (input.code && !(await findCoupon(input.code))) return NextResponse.json({ error: "That voucher code is not valid." }, { status: 422 });
    cart.coupon = input.code ? input.code.toUpperCase() : null;
  } else {
    const [p] = await getProductsByIds([input.id]);
    if (!p) return NextResponse.json({ error: "Product not found." }, { status: 404 });
    // Server-side guard: a delisted article never enters the cart (getProductsByIds reads active rows only).
    const existing = cart.items.find((i) => i.id === p.id);
    const wanted = input.action === "add" ? (existing?.q ?? 0) + input.quantity : input.quantity;
    if (wanted > p.maxOrderQuantity) return NextResponse.json({ error: `At most ${p.maxOrderQuantity} packs per order.` }, { status: 422 });
    if (wanted > p.stock) return NextResponse.json({ error: "Not available in that quantity." }, { status: 422 });
    if (wanted === 0) cart.items = cart.items.filter((i) => i.id !== p.id);
    else if (existing) existing.q = wanted;
    else cart.items.push({ id: p.id, q: wanted });
  }
  await saveCartData(cart);
  if (req.headers.get("content-type")?.includes("form")) return NextResponse.redirect(new URL("/warenkorb", req.url), 303);
  return NextResponse.json(await summary());
}
