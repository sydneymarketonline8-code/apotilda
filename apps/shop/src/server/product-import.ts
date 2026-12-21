import "server-only";
import { and, eq, isNotNull, lt } from "drizzle-orm";
import { parseProductCsv, PRODUCT_CSV_MAX_ROWS, type ProductCsvIssue, type ProductCsvRow } from "@pharmacy/core/product-csv";
import { db, schema } from "@/db/client";
import { imageHosts, insertProduct } from "./product-write";

/**
 * Bulk creation of products from a CSV upload (D33), in two steps:
 *
 *  1. `previewImport` parses and validates the file against the live catalogue
 *     (categories, existing article numbers) and parks the valid rows in
 *     `product_imports`.
 *  2. `commitImport` writes exactly those parked rows. The file is never parsed
 *     twice, so the staff member confirms what they saw.
 *
 * Prices and stock of *existing* articles are updated by the other CSV route
 * (`product.csv`); this one only creates.
 */

const { products, categories, productImports } = schema;

export interface ImportPreview {
  batchId: number | null;
  rowCount: number;
  dataRows: number;
  errors: ProductCsvIssue[];
  warnings: ProductCsvIssue[];
  ignoredColumns: string[];
  delimiter: "," | ";" | null;
  /** First rows for the preview table; `rowCount` says how many there are in all. */
  sample: ProductCsvRow[];
}

const PREVIEW_SAMPLE = 50;
/** Previews older than this are housekeeping waste, not history. */
const PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;

export async function previewImport(input: { csv: string; fileName: string; createdBy: string }): Promise<ImportPreview> {
  const d = await db();
  const [cats, skus] = await Promise.all([
    // Products hang under a sub-category; a root category is a landing page only.
    d.select({ slug: categories.slug, name: categories.name }).from(categories).where(isNotNull(categories.parentSlug)),
    d.select({ id: products.id }).from(products),
  ]);
  const result = parseProductCsv(input.csv, {
    categories: cats,
    existingSkus: skus.map((s) => s.id),
    imageHosts: imageHosts(),
    maxRows: PRODUCT_CSV_MAX_ROWS,
  });

  // A preview is always parked, even when every row failed: the result page then
  // shows the errors without carrying them through a redirect URL.
  await d.delete(productImports).where(and(eq(productImports.status, "preview"), lt(productImports.createdAt, new Date(Date.now() - PREVIEW_TTL_MS))));
  const message = (i: ProductCsvIssue) => (i.line && !i.message.startsWith("Row") ? `Row ${i.line}: ${i.message}` : i.message);
  const [row] = await d
    .insert(productImports)
    .values({
      fileName: input.fileName.slice(0, 200),
      createdBy: input.createdBy.slice(0, 200),
      rows: result.rows,
      warnings: result.warnings.map(message),
      errors: result.errors.map(message),
      dataRows: result.dataRows,
      status: "preview",
    })
    .returning({ id: productImports.id });
  return {
    batchId: row!.id,
    rowCount: result.rows.length,
    dataRows: result.dataRows,
    errors: result.errors,
    warnings: result.warnings,
    ignoredColumns: result.ignoredColumns,
    delimiter: result.delimiter,
    sample: result.rows.slice(0, PREVIEW_SAMPLE),
  };
}

export interface ImportBatch {
  id: number;
  fileName: string;
  createdBy: string;
  status: "preview" | "imported" | "discarded";
  rowCount: number;
  dataRows: number;
  errors: string[];
  warnings: string[];
  createdAt: string;
  /** Capped for the preview table; `rowCount` is the full number. */
  sample: ProductCsvRow[];
}

export async function getImport(batchId: number): Promise<ImportBatch | null> {
  const d = await db();
  const [row] = await d.select().from(productImports).where(eq(productImports.id, batchId));
  if (!row) return null;
  return {
    id: row.id,
    fileName: row.fileName,
    createdBy: row.createdBy,
    status: row.status,
    rowCount: row.rows.length,
    dataRows: row.dataRows,
    errors: row.errors,
    warnings: row.warnings,
    createdAt: row.createdAt.toISOString(),
    sample: row.rows.slice(0, PREVIEW_SAMPLE),
  };
}

export async function discardImport(batchId: number) {
  const d = await db();
  await d.update(productImports).set({ status: "discarded" }).where(and(eq(productImports.id, batchId), eq(productImports.status, "preview")));
}

/** Writes the parked rows. Returns what was created and the rows that failed. */
export async function commitImport(batchId: number, changedBy: string): Promise<{ created: number; errors: string[]; fileName: string }> {
  const d = await db();
  const [batch] = await d.select().from(productImports).where(eq(productImports.id, batchId));
  if (!batch) throw new Error("That import no longer exists. Please upload the file again.");
  if (batch.status !== "preview") throw new Error(`That import has already been ${batch.status === "imported" ? "applied" : "discarded"}.`);

  const errors: string[] = [];
  let created = 0;

  for (const row of batch.rows) {
    try {
      await insertProduct(row, changedBy);
      created++;
    } catch (e) {
      errors.push(`Row ${row.line} (${row.sku}): ${(e as Error).message}`);
    }
  }
  await d.update(productImports).set({ status: "imported", importedAt: new Date() }).where(eq(productImports.id, batchId));
  return { created, errors, fileName: batch.fileName };
}
