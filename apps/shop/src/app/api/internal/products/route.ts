import { NextResponse } from "next/server";
import { getProductsByIds } from "@/server/catalog";
import { findCoupon } from "@/server/cart";
import { assertInternal } from "@/server/security";

export const dynamic = "force-dynamic";

/** Product master data for apps/care (prices and flags are re-read on every checkout). */
export async function GET(req: Request) {
  const denied = assertInternal(req);
  if (denied) return denied;
  const url = new URL(req.url);
  const ids = (url.searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 100);
  const all = url.searchParams.get("all") === "1";
  if (all) {
    // Back office list: filtered and paged in the database, never the whole catalogue.
    const { allProductsForStaff } = await import("@/server/catalog");
    const { rows, total } = await allProductsForStaff({
      q: url.searchParams.get("q") ?? "",
      limit: Number(url.searchParams.get("limit") ?? 30) || 30,
      offset: Number(url.searchParams.get("offset") ?? 0) || 0,
    });
    return NextResponse.json({ products: rows, total, coupon: null }, { headers: { "cache-control": "no-store" } });
  }
  const products = await getProductsByIds(ids);
  const coupon = await findCoupon(url.searchParams.get("coupon"));
  return NextResponse.json({ products, coupon }, { headers: { "cache-control": "no-store" } });
}
