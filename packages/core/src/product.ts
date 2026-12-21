import { z } from "zod";
import type { UnitKind } from "./format";

/**
 * Product flags. Only logistics properties remain: the medicine-specific ones
 * (BtM, medical cannabis, in-person advice, emergency contraception) went with
 * the medicines themselves (D41). `coldChain` stays — chilled goods are ordinary
 * retail and drive the refrigerated shipping method.
 */
export const productFlagSchema = z.object({
  coldChain: z.boolean().default(false),
});
export type ProductFlags = z.infer<typeof productFlagSchema>;

/** Minimal product shape shared between the two apps. */
export interface ProductCore {
  id: string; // DEMO-xxxxxxx identifier, replaces PZN in seed data
  name: string;
  priceCents: number;
  /** Reference ("strike") price and its type. */
  referencePriceCents?: number | null;
  referencePriceType?: "UVP" | null;
  packAmount: number;
  packUnit: UnitKind;
  flags: ProductFlags;
  maxOrderQuantity: number;
}

/**
 * Identifier check, same rule as the CSV importer's `sku` column: 3 to 40 characters of
 * A–Z, 0–9, dot, hyphen and underscore. It has to accept whatever article numbers the
 * shop actually uses, not just the demo `DEMO-…` ids.
 */
export const PRODUCT_ID_PATTERN = /^[A-Z0-9._-]{3,40}$/i;
export const productIdSchema = z.string().regex(PRODUCT_ID_PATTERN);
