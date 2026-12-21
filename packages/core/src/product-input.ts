/**
 * Validation for one product entered by hand in the back office (D49).
 *
 * Pure, like the CSV parser next to it, so the same rules are unit-testable and
 * the form cannot accept something the importer would reject. It deliberately
 * shares `categoryIndex`, `checkImageUrl`, `parsePriceToCents` and
 * `parsePackLabel` with `product-csv.ts`: two implementations of "is this a
 * valid price" would drift apart within a release.
 *
 * Issues are keyed by field name, not by line number, because the form shows
 * each message next to the input it belongs to.
 */
import { categoryIndex, checkImageUrl, parseImageHosts, parsePriceToCents, type CategoryRef } from "./product-csv";
import { PRODUCT_ID_PATTERN } from "./product";

export interface ProductInputIssue {
  field: string;
  message: string;
}

export interface ProductInputValue {
  sku: string;
  name: string;
  description: string;
  priceCents: number;
  stock: number;
  categorySlug: string;
  categoryName: string;
  imageUrl: string | null;
  packLabel: string;
  brandName: string;
  maxOrderQuantity: number;
}

export interface ProductInputResult {
  value: ProductInputValue | null;
  issues: ProductInputIssue[];
  /** Not a reason to refuse the product: the shop falls back to its drawn pack. */
  warnings: ProductInputIssue[];
}

export interface ProductInputOptions {
  categories: CategoryRef[];
  /** Article numbers already in the catalogue. On edit, the product's own id is ignored. */
  existingSkus?: string[];
  imageHosts?: string[];
  /** "edit" keeps the article number fixed: changing it would create a second product. */
  mode: "create" | "edit";
}

export const PRODUCT_NAME_MIN = 3;
export const PRODUCT_NAME_MAX = 200;
export const PRODUCT_DESCRIPTION_MIN = 10;
export const PRODUCT_DESCRIPTION_MAX = 2000;
export const PRODUCT_PRICE_MAX_CENTS = 1_000_000;
export const PRODUCT_STOCK_MAX = 100_000;

/**
 * Validates one product. `raw` holds the form fields as strings; anything
 * missing is treated as empty, so a partially submitted form reports every
 * problem at once instead of one per round trip.
 */
export function parseProductInput(raw: Record<string, string | undefined>, opts: ProductInputOptions): ProductInputResult {
  const issues: ProductInputIssue[] = [];
  const warnings: ProductInputIssue[] = [];
  const bad = (field: string, message: string) => issues.push({ field, message });
  const get = (k: string) => (raw[k] ?? "").trim();

  const name = get("name");
  if (name.length < PRODUCT_NAME_MIN || name.length > PRODUCT_NAME_MAX)
    bad("name", `The product name must be ${PRODUCT_NAME_MIN} to ${PRODUCT_NAME_MAX} characters long${name ? "" : " and must not be empty"}.`);

  const description = get("description");
  if (description.length < PRODUCT_DESCRIPTION_MIN || description.length > PRODUCT_DESCRIPTION_MAX)
    bad("description", `The description must be ${PRODUCT_DESCRIPTION_MIN} to ${PRODUCT_DESCRIPTION_MAX} characters long${description ? "" : " and must not be empty"}.`);

  const priceRaw = get("price");
  const priceCents = parsePriceToCents(priceRaw);
  if (priceCents === null) bad("price", `“${priceRaw || "empty"}” is not a valid price. Expected an amount in euros, for example 4.99.`);
  else if (priceCents <= 0) bad("price", "The price must be above €0.00.");
  else if (priceCents > PRODUCT_PRICE_MAX_CENTS) bad("price", "The price is implausibly high (at most €10,000.00).");

  const sku = get("sku").toUpperCase();
  if (!PRODUCT_ID_PATTERN.test(sku)) {
    bad("sku", `“${get("sku") || "empty"}” is not a valid article number. Allowed are 3 to 40 characters from A–Z, 0–9, dot, hyphen and underscore.`);
  } else if (opts.mode === "create" && (opts.existingSkus ?? []).some((s) => s.toUpperCase() === sku)) {
    bad("sku", `The article number ${sku} is already used in the catalogue. Open that product to edit it instead.`);
  }

  const stockRaw = get("stock");
  const stock = Number(stockRaw);
  if (!/^\d+$/.test(stockRaw) || !Number.isInteger(stock) || stock > PRODUCT_STOCK_MAX)
    bad("stock", `“${stockRaw || "empty"}” is not a valid stock figure. Expected a whole number from 0 to ${PRODUCT_STOCK_MAX.toLocaleString("en-GB")}.`);

  const categoryRaw = get("category");
  const cat = categoryIndex(opts.categories)(categoryRaw);
  if (!cat) bad("category", categoryRaw ? `The category “${categoryRaw}” does not exist.` : "Please choose a category.");

  const img = checkImageUrl(get("image_url"), parseImageHosts((opts.imageHosts ?? []).join(" ")));
  if (img.error) bad("image_url", img.error);
  if (img.warning) warnings.push({ field: "image_url", message: `Note: ${img.warning}` });

  const maxRaw = get("max_order_quantity");
  let maxOrderQuantity = 5;
  if (maxRaw) {
    const m = Number(maxRaw);
    if (!/^\d+$/.test(maxRaw) || m < 1 || m > 99) bad("max_order_quantity", `“${maxRaw}” is not a valid maximum (a whole number from 1 to 99).`);
    else maxOrderQuantity = m;
  }

  if (issues.length) return { value: null, issues, warnings };
  return {
    value: {
      sku,
      name,
      description,
      priceCents: priceCents!,
      stock,
      categorySlug: cat!.slug,
      categoryName: cat!.name,
      imageUrl: img.url,
      packLabel: get("pack_label") || "1 item",
      brandName: get("brand"),
      maxOrderQuantity,
    },
    issues,
    warnings,
  };
}
