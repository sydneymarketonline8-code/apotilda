import "server-only";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { parseImageHosts, parsePackLabel } from "@pharmacy/core/product-csv";
import type { ProductInputValue } from "@pharmacy/core/product-input";
import { db, schema } from "@/db/client";
import { pruneUnusedUploads } from "./product-image";

/**
 * Writing single products from the back office (D49): create, edit, delete.
 *
 * Bulk creation from CSV (D33) lives in product-import.ts and shares
 * `insertProduct` with this file, so a product typed in by hand and a product
 * imported from a file end up as the same kind of row — same slug rule, same
 * brand handling, same price-history entry.
 */

const { products, brands, categories, priceHistory, reviews, questions, articles } = schema;

export const slugifyProduct = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function imageHosts(): string[] {
  return parseImageHosts(process.env.IMAGE_CDN_HOSTS);
}

/** Sub-categories only: a root category is a landing page and holds no products. */
export async function categoryChoices(): Promise<{ slug: string; name: string }[]> {
  const d = await db();
  return d.select({ slug: categories.slug, name: categories.name }).from(categories).where(sql`${categories.parentSlug} is not null`).orderBy(categories.name);
}

export async function existingSkus(): Promise<string[]> {
  const d = await db();
  return (await d.select({ id: products.id }).from(products)).map((r) => r.id);
}

/** Creates the brand if it is new, and returns the slug plus the display name. */
async function ensureBrand(brandName: string): Promise<{ slug: string; name: string }> {
  const d = await db();
  const name = brandName.trim() || "Placeholder";
  const slug = slugifyProduct(name) || "placeholder";
  // By slug first, then by display name: the same brand written differently
  // ("Aurelan GmbH" vs "aurelan-gmbh") must not become two brands, and a product
  // left without a brand must land on the placeholder brand that already exists
  // rather than creating a second one beside it.
  const [known] = await d
    .select({ slug: brands.slug, name: brands.name })
    .from(brands)
    .where(or(eq(brands.slug, slug), sql`lower(${brands.name}) = ${name.toLowerCase()}`))
    .limit(1);
  if (known) return known;
  await d.insert(brands).values({ slug, name, description: "Created with the first product of this brand." }).onConflictDoNothing();
  return { slug, name };
}

/** A slug is unique in the catalogue; a clash is resolved with the article number. */
async function freeSlug(name: string, packLabel: string, sku: string): Promise<string> {
  const d = await db();
  const base = slugifyProduct(`${name} ${packLabel}`) || slugifyProduct(sku);
  const [clash] = await d.select({ id: products.id }).from(products).where(eq(products.slug, base)).limit(1);
  return clash ? `${base}-${slugifyProduct(sku)}` : base;
}

/**
 * Inserts one new product and opens its price history. Shared with the CSV
 * importer. Throws if the article number is taken — the caller validates first,
 * so reaching that means two writers raced.
 */
export async function insertProduct(input: ProductInputValue, changedBy: string): Promise<void> {
  const d = await db();
  const brand = await ensureBrand(input.brandName);
  const pack = parsePackLabel(input.packLabel);
  await d.insert(products).values({
    id: input.sku,
    slug: await freeSlug(input.name, input.packLabel, input.sku),
    familyId: input.sku,
    name: input.name,
    brandSlug: brand.slug,
    manufacturer: brand.name,
    categorySlug: input.categorySlug,
    priceCents: input.priceCents,
    packAmount: pack.amount,
    packUnit: pack.unit,
    packLabel: input.packLabel,
    flags: { coldChain: false },
    maxOrderQuantity: input.maxOrderQuantity,
    stock: input.stock,
    description: input.description,
    imageUrl: input.imageUrl,
    active: true,
  });
  await d.insert(priceHistory).values({ productId: input.sku, priceCents: input.priceCents, validFrom: new Date(), changedBy });
}

/**
 * Updates an existing product in place — never inserts. The article number is
 * the identity and is not editable, so an edit can never produce a duplicate.
 * A price change is written to price_history, exactly as the price CSV does,
 * because the 30-day lowest price (PAngV § 11) is computed from that table.
 */
export async function editProduct(id: string, input: ProductInputValue, changedBy: string): Promise<void> {
  const d = await db();
  const [cur] = await d.select().from(products).where(eq(products.id, id));
  if (!cur) throw new Error(`Unknown article number ${id}`);

  const brand = await ensureBrand(input.brandName || cur.manufacturer);
  const pack = parsePackLabel(input.packLabel);
  const set: Partial<typeof products.$inferInsert> = {
    name: input.name,
    description: input.description,
    categorySlug: input.categorySlug,
    stock: input.stock,
    imageUrl: input.imageUrl,
    packAmount: pack.amount,
    packUnit: pack.unit,
    packLabel: input.packLabel,
    maxOrderQuantity: input.maxOrderQuantity,
    brandSlug: brand.slug,
    manufacturer: brand.name,
  };
  // The slug is part of the product URL. It only follows the name while nothing
  // links to the old one yet, so renaming an article does not break a shared link.
  if (input.name !== cur.name || input.packLabel !== cur.packLabel) set.slug = await freeSlug(input.name, input.packLabel, id);

  if (input.priceCents !== cur.priceCents) {
    set.priceCents = input.priceCents;
    set.reductionStartedAt = input.priceCents < cur.priceCents ? new Date() : null;
    await d.insert(priceHistory).values({ productId: id, priceCents: input.priceCents, validFrom: new Date(), changedBy });
  }
  await d.update(products).set(set).where(eq(products.id, id));
}

export interface DeleteImpact {
  id: string;
  name: string;
  packLabel: string;
  reviews: number;
  questions: number;
  priceHistory: number;
  articles: number;
}

/** What a delete would take with it. Shown in the confirmation step. */
export async function deleteImpact(id: string): Promise<DeleteImpact | null> {
  const d = await db();
  const [p] = await d.select({ id: products.id, name: products.name, packLabel: products.packLabel }).from(products).where(eq(products.id, id));
  if (!p) return null;
  const count = async (table: typeof reviews | typeof questions | typeof priceHistory) =>
    (await d.select({ n: sql<number>`count(*)::int` }).from(table).where(eq(table.productId, id)))[0]?.n ?? 0;
  const linked = await d.select({ slug: articles.slug }).from(articles).where(sql`${articles.relatedProductIds} @> ${JSON.stringify([id])}::jsonb`);
  return { ...p, reviews: await count(reviews), questions: await count(questions), priceHistory: await count(priceHistory), articles: linked.length };
}

/**
 * Removes the product and everything that points at it inside the catalogue:
 * its price history, its reviews and questions, and any mention in a guide
 * article's related-products list. Those three tables have a foreign key to
 * `products`, so the row cannot go while they stand.
 *
 * **Order history is not touched.** It lives in the care database with the name
 * and price copied in at the time of the order, so a past order still reads
 * correctly after the article is gone.
 */
export async function deleteProduct(id: string): Promise<DeleteImpact> {
  const d = await db();
  const impact = await deleteImpact(id);
  if (!impact) throw new Error(`Unknown article number ${id}`);
  await d.transaction(async (tx) => {
    await tx.delete(reviews).where(eq(reviews.productId, id));
    await tx.delete(questions).where(eq(questions.productId, id));
    await tx.delete(priceHistory).where(eq(priceHistory.productId, id));
    const linked = await tx.select({ slug: articles.slug, type: articles.type, ids: articles.relatedProductIds }).from(articles).where(sql`${articles.relatedProductIds} @> ${JSON.stringify([id])}::jsonb`);
    for (const a of linked) {
      await tx
        .update(articles)
        .set({ relatedProductIds: a.ids.filter((x) => x !== id) })
        .where(and(eq(articles.slug, a.slug), eq(articles.type, a.type)));
    }
    await tx.delete(products).where(eq(products.id, id));
  });
  // The photo goes with the article, unless another article uses the same file (D53).
  await pruneUnusedUploads();
  return impact;
}

/** One product with every field the edit form needs. */
export async function getProductForEdit(id: string) {
  const d = await db();
  const [row] = await d.select().from(products).where(inArray(products.id, [id]));
  return row ?? null;
}
