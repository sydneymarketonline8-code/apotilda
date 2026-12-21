import type { ProductCore } from "./product";
import type { ShippingMethodId } from "./shipping";
import { isColdChainDispatchDay } from "./calendar";

/**
 * Server-side dispatch rules. Pure function, used by every code path that packs
 * or ships an order, regardless of the acting role. The medicine rules (never
 * dispatch, in-person advice, BtM, medical cannabis, prescription handover,
 * paper original) went with the medicines (D41); what remains is the cold chain
 * and the fraud hold.
 */

type DispatchProduct = Pick<ProductCore, "id" | "name" | "flags">;

export interface DispatchContext {
  items: { product: DispatchProduct; quantity: number }[];
  shippingMethod: ShippingMethodId;
  /** Planned dispatch day. */
  dispatchDate: Date;
  extraHolidays?: string[];
  /** Fraud or abuse suspected by staff: the order is held. */
  misuseSuspected?: boolean;
}

export interface DispatchDecision {
  allowed: boolean;
  blockers: { productId?: string; code: string; message: string }[];
  requirements: string[];
}

export function evaluateDispatch(ctx: DispatchContext): DispatchDecision {
  const blockers: DispatchDecision["blockers"] = [];
  const requirements = new Set<string>();

  for (const { product: p } of ctx.items) {
    if (p.flags.coldChain) {
      if (ctx.shippingMethod !== "cold") blockers.push({ productId: p.id, code: "cold_carrier", message: `${p.name}: refrigerated delivery only.` });
      if (!isColdChainDispatchDay(ctx.dispatchDate, ctx.extraHolidays)) {
        blockers.push({ productId: p.id, code: "cold_weekend", message: `${p.name}: no refrigerated dispatch before a weekend or public holiday.` });
      }
      requirements.add("Cold chain 2–8 °C, maximum transit time 24 hours");
    }
  }

  if (ctx.misuseSuspected) {
    blockers.push({ code: "misuse", message: "Order held: misuse suspected." });
  }

  return { allowed: blockers.length === 0, blockers, requirements: [...requirements] };
}
