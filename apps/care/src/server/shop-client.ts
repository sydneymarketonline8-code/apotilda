import "server-only";
import type { ProductCore } from "@pharmacy/core";
import type { ProductCsvRow } from "@pharmacy/core/product-csv";
import type { ChromeData } from "@pharmacy/ui/types";

/** Service-to-service client for apps/shop (catalogue master data, CMS). */
const base = () => process.env.SHOP_INTERNAL_URL ?? "http://localhost:3100";
const token = () => process.env.INTERNAL_API_TOKEN ?? (process.env.NODE_ENV === "production" ? "" : "dev-internal-token");

export interface ShopProduct {
  id: string;
  slug: string;
  name: string;
  priceCents: number;
  referencePriceCents: number | null;
  referencePriceType: "UVP" | null;
  packAmount: number;
  packUnit: ProductCore["packUnit"];
  packLabel: string;
  flags: ProductCore["flags"];
  maxOrderQuantity: number;
  stock: number;
  active: boolean;
  categorySlug: string;
  manufacturer: string;
  brandSlug: string;
  description: string;
  imageUrl: string | null;
  /** Photos beside the main one (D55); older catalogue answers may omit the field. */
  extraImageUrls?: string[];
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${base()}${path}`, { ...init, headers: { ...(init?.headers ?? {}), "x-internal-token": token(), "content-type": "application/json" }, cache: "no-store" });
  if (!r.ok) {
    // Pass the catalogue's own message on: the back office shows it to staff.
    const body = (await r.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ? body.error : `shop ${path} → ${r.status}`);
  }
  return (await r.json()) as T;
}

export async function fetchProducts(ids: string[], coupon?: string | null) {
  const qs = new URLSearchParams({ ids: ids.join(",") });
  if (coupon) qs.set("coupon", coupon);
  return call<{ products: ShopProduct[]; coupon: import("@pharmacy/core").Coupon | null }>(`/api/internal/products?${qs}`);
}

/** Back-office product list: searched and paged in the shop database, not fetched whole. */
export async function fetchProductsForStaff({ q = "", limit = 30, offset = 0 }: { q?: string; limit?: number; offset?: number } = {}) {
  const qs = new URLSearchParams({ all: "1", q, limit: String(limit), offset: String(offset) });
  return call<{ products: ShopProduct[]; total: number }>(`/api/internal/products?${qs}`);
}

export function toCore(p: ShopProduct): ProductCore {
  return {
    id: p.id,
    name: p.name,
    priceCents: p.priceCents,
    referencePriceCents: p.referencePriceCents,
    referencePriceType: p.referencePriceType,
    packAmount: p.packAmount,
    packUnit: p.packUnit,
    flags: p.flags,
    maxOrderQuantity: p.maxOrderQuantity,
  };
}

let chromeCache: { at: number; data: ChromeData } | null = null;
export async function fetchChrome(): Promise<ChromeData> {
  if (chromeCache && Date.now() - chromeCache.at < 60_000) return chromeCache.data;
  const data = await call<ChromeData>("/api/internal/chrome");
  chromeCache = { at: Date.now(), data };
  return data;
}

export async function shopAdmin<T>(action: string, payload: unknown): Promise<T> {
  return call<T>("/api/internal/admin", { method: "POST", body: JSON.stringify({ action, payload }) });
}

// ---------------------------------------------------------------- single products (D49)

export interface ProductIssue {
  field: string;
  message: string;
}
export type ProductWriteResult = { ok: true; id: string; warnings: ProductIssue[] } | { ok: false; issues: ProductIssue[] };

export interface DeleteImpact {
  id: string;
  name: string;
  packLabel: string;
  reviews: number;
  questions: number;
  priceHistory: number;
  articles: number;
}

/** Sub-categories a product can be filed under. */
export async function fetchCategoryChoices() {
  return (await shopAdmin<{ categories: { slug: string; name: string }[] }>("product.formdata", {})).categories;
}

export async function createProductInShop(fields: Record<string, string>, changedBy: string) {
  return shopAdmin<ProductWriteResult>("product.create", { ...fields, changedBy });
}

export async function editProductInShop(id: string, fields: Record<string, string>, changedBy: string) {
  return shopAdmin<ProductWriteResult>("product.edit", { ...fields, id, changedBy });
}

export interface UploadedImage {
  id: string;
  path: string;
  width: number;
  height: number;
  byteSize: number;
}

/**
 * Sends one uploaded product photo to the catalogue, which re-encodes and stores
 * it, and returns the path it is served from (D53). The bytes travel as the raw
 * body: JSON would mean base64, which inflates a 4 MB photo by a third for nothing.
 */
export async function uploadProductImage(file: File, changedBy: string): Promise<{ ok: true; image: UploadedImage } | { ok: false; message: string }> {
  const r = await fetch(`${base()}/api/internal/catalog/image`, {
    method: "POST",
    headers: {
      "x-internal-token": token(),
      "content-type": file.type || "application/octet-stream",
      // Both are kept with the stored record only; nothing is decided from them.
      "x-file-name": encodeURIComponent(file.name).slice(0, 200),
      "x-changed-by": changedBy,
    },
    body: new Uint8Array(await file.arrayBuffer()),
    cache: "no-store",
  });
  if (r.ok) return { ok: true, image: (await r.json()) as UploadedImage };
  const body = (await r.json().catch(() => null)) as { error?: string } | null;
  return { ok: false, message: body?.error ?? `The image could not be saved (${r.status}).` };
}

export async function fetchDeleteImpact(id: string) {
  return (await shopAdmin<{ impact: DeleteImpact | null }>("product.delete.impact", { id })).impact;
}

export async function deleteProductInShop(id: string) {
  return (await shopAdmin<{ ok: true; impact: DeleteImpact }>("product.delete", { id })).impact;
}

// ---------------------------------------------------------------- bulk product import (D33)

export interface ImportBatch {
  id: number;
  fileName: string;
  createdBy: string;
  status: "preview" | "imported" | "discarded";
  /** Valid rows in the batch. */
  rowCount: number;
  /** Product rows found in the file, valid or not. */
  dataRows: number;
  errors: string[];
  warnings: string[];
  createdAt: string;
  sample: ProductCsvRow[];
}

export async function previewProductImport(input: { csv: string; fileName: string; createdBy: string }) {
  return shopAdmin<{ batchId: number; rowCount: number; dataRows: number; errors: { line: number | null; column: string | null; message: string }[] }>("product.import.preview", input);
}

export async function getProductImport(batchId: number) {
  return shopAdmin<ImportBatch>("product.import.get", { batchId });
}

export async function commitProductImport(batchId: number, changedBy: string) {
  return shopAdmin<{ created: number; errors: string[]; fileName: string }>("product.import.commit", { batchId, changedBy });
}

export async function discardProductImport(batchId: number) {
  return shopAdmin<{ ok: true }>("product.import.discard", { batchId });
}
