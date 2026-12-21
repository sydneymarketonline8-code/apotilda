import type { ProductCore } from "./product";

/**
 * Promotion engine: coupons, loyalty points and reference-price comparison.
 * The medicines pricing law (§ 78 AMG, AMPreisV, § 7 HWG) that excluded
 * prescription lines from every promotion no longer applies to a general
 * catalogue, so all lines take part (D41).
 */

export interface CartLine {
  product: Pick<ProductCore, "id" | "name" | "priceCents">;
  quantity: number;
}

export interface Coupon {
  code: string;
  kind: "percent" | "fixed";
  /** percent (0–100) or cents */
  value: number;
  minOrderCents?: number;
  /** Which lines a coupon may touch. Currently every line of the order. */
  scope: "all";
  validUntil?: string | null;
}

export interface PromotionInput {
  lines: CartLine[];
  coupon?: Coupon | null;
  pointsToRedeem?: number;
  /** Points value: 1 point = 1 cent by default. */
  pointValueCents?: number;
  /** Points earned per euro on eligible lines. */
  pointsPerEuro?: number;
}

export interface PricedLine {
  productId: string;
  quantity: number;
  unitPriceCents: number;
  grossCents: number;
  discountCents: number;
  netCents: number;
  promotionEligible: boolean;
}

export interface PromotionResult {
  lines: PricedLine[];
  subtotalCents: number;
  couponDiscountCents: number;
  pointsDiscountCents: number;
  pointsRedeemed: number;
  pointsEarned: number;
  totalCents: number;
  messages: string[];
}

/** Every product in a general catalogue takes part in promotions (D41). */
export function lineIsPromotionEligible(_p: Pick<ProductCore, "id">, _scope: Coupon["scope"] = "all"): boolean {
  return true;
}

export function pointsEligible(_p: Pick<ProductCore, "id">): boolean {
  return true;
}

/** Distributes `amount` over `weights` proportionally, in integer cents. */
function allocate(amount: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || amount <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (amount * w) / total);
  const floored = raw.map(Math.floor);
  let rest = amount - floored.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (rest <= 0) break;
    floored[i]! += 1;
    rest -= 1;
  }
  return floored;
}

export function applyPromotions(input: PromotionInput): PromotionResult {
  const messages: string[] = [];
  const pointValue = input.pointValueCents ?? 1;
  const perEuro = input.pointsPerEuro ?? 1;

  const lines: PricedLine[] = input.lines.map((l) => {
    const gross = l.product.priceCents * l.quantity;
    return {
      productId: l.product.id,
      quantity: l.quantity,
      unitPriceCents: l.product.priceCents,
      grossCents: gross,
      discountCents: 0,
      netCents: gross,
      promotionEligible: lineIsPromotionEligible(l.product, input.coupon?.scope ?? "all"),
    };
  });

  const subtotal = lines.reduce((a, l) => a + l.grossCents, 0);

  // Coupon
  let couponDiscount = 0;
  const c = input.coupon;
  if (c) {
    const eligibleIdx = lines.map((l, i) => (l.promotionEligible ? i : -1)).filter((i) => i >= 0);
    const eligibleTotal = eligibleIdx.reduce((a, i) => a + lines[i]!.grossCents, 0);
    if (c.validUntil && new Date(c.validUntil) < new Date()) {
      messages.push("This voucher has expired.");
    } else if (eligibleTotal === 0) {
      messages.push("This voucher does not apply to the items in your basket.");
    } else if (c.minOrderCents && eligibleTotal < c.minOrderCents) {
      messages.push("Your basket has not reached the minimum order value for this voucher.");
    } else {
      couponDiscount = c.kind === "percent" ? Math.round((eligibleTotal * Math.min(100, Math.max(0, c.value))) / 100) : Math.min(c.value, eligibleTotal);
      const parts = allocate(couponDiscount, eligibleIdx.map((i) => lines[i]!.grossCents));
      eligibleIdx.forEach((i, k) => {
        lines[i]!.discountCents += parts[k]!;
      });
      if (lines.some((l, i) => !eligibleIdx.includes(i))) {
        messages.push("The voucher was not applied to some items.");
      }
    }
  }

  // Points redemption.
  let pointsDiscount = 0;
  let pointsRedeemed = 0;
  const requested = Math.max(0, Math.floor(input.pointsToRedeem ?? 0));
  if (requested > 0) {
    const idx = input.lines.map((l, i) => (pointsEligible(l.product) ? i : -1)).filter((i) => i >= 0);
    const room = idx.reduce((a, i) => a + (lines[i]!.grossCents - lines[i]!.discountCents), 0);
    pointsDiscount = Math.min(requested * pointValue, room);
    pointsRedeemed = Math.ceil(pointsDiscount / pointValue);
    const parts = allocate(pointsDiscount, idx.map((i) => lines[i]!.grossCents - lines[i]!.discountCents));
    idx.forEach((i, k) => {
      lines[i]!.discountCents += parts[k]!;
    });
    if (idx.length === 0) messages.push("Points cannot be redeemed against the items in your basket.");
  }

  for (const l of lines) l.netCents = l.grossCents - l.discountCents;

  const pointsEarned = input.lines.reduce((a, l, i) => {
    if (!pointsEligible(l.product)) return a;
    return a + Math.floor((lines[i]!.netCents / 100) * perEuro);
  }, 0);

  return {
    lines,
    subtotalCents: subtotal,
    couponDiscountCents: couponDiscount,
    pointsDiscountCents: pointsDiscount,
    pointsRedeemed,
    pointsEarned,
    totalCents: lines.reduce((a, l) => a + l.netCents, 0),
    messages,
  };
}

/** Price history entry, newest last. */
export interface PricePoint {
  priceCents: number;
  validFrom: Date | string;
}

/**
 * Lowest price in the 30 days before `at` (Preisangabenverordnung § 11).
 * Returns null when there is no history covering that window.
 */
export function lowestPriceLast30Days(history: PricePoint[], at: Date = new Date()): number | null {
  const sorted = [...history].map((h) => ({ p: h.priceCents, t: new Date(h.validFrom).getTime() })).sort((a, b) => a.t - b.t);
  const end = at.getTime();
  const start = end - 30 * 24 * 3600 * 1000;
  let lowest: number | null = null;
  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i]!;
    const next = sorted[i + 1];
    const from = cur.t;
    const to = next ? next.t : Infinity;
    // Price period [from, to) overlaps the window [start, end).
    if (from < end && to > start) lowest = lowest === null ? cur.p : Math.min(lowest, cur.p);
  }
  return lowest;
}

/** Whether a reduction may be advertised: needs a reference price and history. */
export function reductionInfo(current: number, history: PricePoint[], reductionStart: Date) {
  const before = history.filter((h) => new Date(h.validFrom) < reductionStart);
  const lowest = lowestPriceLast30Days(before, reductionStart);
  return { lowest30DaysCents: lowest, percentVsLowest: lowest && lowest > current ? Math.round(((lowest - current) / lowest) * 100) : 0 };
}
