import type { AppConfig } from "./config";
import type { ProductCore } from "./product";

export const shippingMethodIds = ["standard", "express", "next_day", "same_day", "cold", "packstation"] as const;
export type ShippingMethodId = (typeof shippingMethodIds)[number];

export interface ShippingMethod {
  id: ShippingMethodId;
  label: string;
  description: string;
  feeCents: number;
  freeFromCents: number | null;
  /** Postcode prefixes where the method is offered; null = everywhere. */
  postcodePrefixes: string[] | null;
  refrigerated: boolean;
  parcelLocker: boolean;
  maxTransitHours: number;
}

export function shippingMethods(cfg: AppConfig): ShippingMethod[] {
  const fee = Math.round(cfg.SHIPPING_FEE * 100);
  const free = Math.round(cfg.FREE_SHIPPING_FROM * 100);
  const freeCold = Math.round(cfg.FREE_SHIPPING_FROM_COLD * 100);
  return [
    { id: "standard", label: "Standard delivery", description: "Arrives in 1–3 working days", feeCents: fee, freeFromCents: free, postcodePrefixes: null, refrigerated: false, parcelLocker: false, maxTransitHours: 72 },
    { id: "express", label: "Express", description: "Next working day by 12:00", feeCents: 799, freeFromCents: null, postcodePrefixes: null, refrigerated: false, parcelLocker: false, maxTransitHours: 24 },
    { id: "next_day", label: "Next day", description: "Arrives the next working day", feeCents: 599, freeFromCents: null, postcodePrefixes: null, refrigerated: false, parcelLocker: false, maxTransitHours: 24 },
    { id: "same_day", label: "Same day", description: "Same day when ordered before 12:00", feeCents: 999, freeFromCents: null, postcodePrefixes: ["10", "12", "13", "14"], refrigerated: false, parcelLocker: false, maxTransitHours: 10 },
    { id: "cold", label: "Refrigerated delivery", description: "Chilled (2–8 °C), arrives the next working day", feeCents: 699, freeFromCents: freeCold, postcodePrefixes: null, refrigerated: true, parcelLocker: false, maxTransitHours: 24 },
    { id: "packstation", label: "Parcel locker / parcel shop", description: "Collect from a parcel locker or parcel shop", feeCents: fee, freeFromCents: free, postcodePrefixes: null, refrigerated: false, parcelLocker: true, maxTransitHours: 72 },
  ];
}

type Item = { product: Pick<ProductCore, "flags">; quantity: number };

export interface ShippingAvailability {
  method: ShippingMethod;
  available: boolean;
  reason?: string;
  feeCents: number;
}

/** Which methods a cart may use. Server-side source of truth for checkout. */
export function availableShipping(cfg: AppConfig, items: Item[], postcode: string | null, merchandiseCents: number): ShippingAvailability[] {
  const hasCold = items.some((i) => i.product.flags.coldChain);
  return shippingMethods(cfg).map((m) => {
    let reason: string | undefined;
    if (hasCold && !m.refrigerated) reason = "Chilled items are sent by refrigerated delivery only.";
    else if (!hasCold && m.refrigerated) reason = "For chilled items only.";
    if (m.parcelLocker && hasCold) reason = "Not available for chilled items.";
    if (m.postcodePrefixes && (!postcode || !m.postcodePrefixes.some((p) => postcode.startsWith(p)))) reason ??= "Not available for your postcode.";
    const fee = m.freeFromCents !== null && merchandiseCents >= m.freeFromCents ? 0 : m.feeCents;
    return { method: m, available: !reason, reason, feeCents: fee };
  });
}
