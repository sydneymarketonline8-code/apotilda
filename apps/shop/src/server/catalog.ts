import "server-only";
import { and, asc, eq, inArray, like, or, sql } from "drizzle-orm";
import { lowestPriceLast30Days, type ProductCore, unitPriceCents } from "@pharmacy/core";
import { db, schema } from "@/db/client";

const { products, brands, categories, priceHistory, reviews } = schema;

export type ProductRow = typeof products.$inferSelect;
export type CategoryRow = typeof categories.$inferSelect;

export interface ProductView extends ProductRow {
  brandName: string;
  familySizes: number;
  rating: { avg: number; count: number } | null;
  lowest30DaysCents: number | null;
}

export function toCore(p: ProductRow): ProductCore {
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

export function productHref(p: Pick<ProductRow, "slug" | "id">) {
  return `/${p.slug}/${p.id}`;
}

export async function decorate(rows: ProductRow[]): Promise<ProductView[]> {
  if (rows.length === 0) return [];
  const d = await db();
  const ids = rows.map((r) => r.id);
  const fams = [...new Set(rows.map((r) => r.familyId))];
  const [brandRows, famRows, ratingRows, hist] = await Promise.all([
    d.select({ slug: brands.slug, name: brands.name }).from(brands),
    d.select({ familyId: products.familyId, n: sql<number>`count(*)::int` }).from(products).where(and(inArray(products.familyId, fams), eq(products.active, true))).groupBy(products.familyId),
    d
      .select({ productId: reviews.productId, avg: sql<number>`avg(${reviews.rating})::float`, n: sql<number>`count(*)::int` })
      .from(reviews)
      .where(and(inArray(reviews.productId, ids), eq(reviews.status, "approved")))
      .groupBy(reviews.productId),
    d.select().from(priceHistory).where(inArray(priceHistory.productId, ids)),
  ]);
  const bmap = new Map(brandRows.map((b) => [b.slug, b.name]));
  const fmap = new Map(famRows.map((f) => [f.familyId, f.n]));
  const rmap = new Map(ratingRows.map((r) => [r.productId, { avg: r.avg, count: r.n }]));
  return rows.map((r) => {
    const h = hist.filter((x) => x.productId === r.id && r.reductionStartedAt && x.validFrom < r.reductionStartedAt);
    return {
      ...r,
      brandName: bmap.get(r.brandSlug) ?? r.brandSlug,
      familySizes: fmap.get(r.familyId) ?? 1,
      rating: rmap.get(r.id) ?? null,
      lowest30DaysCents: r.reductionStartedAt ? lowestPriceLast30Days(h, r.reductionStartedAt) : null,
    };
  });
}

export async function getProduct(id: string) {
  const d = await db();
  const [row] = await d.select().from(products).where(and(eq(products.id, id), eq(products.active, true)));
  if (!row) return null;
  const [view] = await decorate([row]);
  const family = await d.select().from(products).where(and(eq(products.familyId, row.familyId), eq(products.active, true))).orderBy(asc(products.packAmount));
  const [cat] = await d.select().from(categories).where(eq(categories.slug, row.categorySlug));
  const parent = cat?.parentSlug ? (await d.select().from(categories).where(eq(categories.slug, cat.parentSlug)))[0] : undefined;
  const approvedReviews = await d.select().from(reviews).where(and(eq(reviews.productId, id), eq(reviews.status, "approved")));
  const approvedQuestions = await d.select().from(schema.questions).where(and(eq(schema.questions.productId, id), eq(schema.questions.status, "approved")));
  return { product: view!, family, category: cat ?? null, parentCategory: parent ?? null, reviews: approvedReviews, questions: approvedQuestions };
}

export async function getProductsByIds(ids: string[]): Promise<ProductRow[]> {
  if (ids.length === 0) return [];
  const d = await db();
  return d.select().from(products).where(and(inArray(products.id, ids), eq(products.active, true)));
}

/** "Wird zusammen gekauft": other families from the same top-level category. */
export async function getBoughtTogether(p: ProductRow): Promise<ProductView[]> {
  const d = await db();
  const parent = p.categorySlug.split("/")[0]!;
  const rows = await d
    .select()
    .from(products)
    .where(and(eq(products.active, true), like(products.categorySlug, `${parent}/%`), sql`${products.familyId} <> ${p.familyId}`))
    .orderBy(asc(products.salesRank))
    .limit(12);
  return decorate(dedupeFamilies(rows).slice(0, 4));
}

function dedupeFamilies(rows: ProductRow[]): ProductRow[] {
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.familyId) ? false : (seen.add(r.familyId), true)));
}

// ------------------------------------------------------------------ listing, filters, facets

export const FILTER_KEYS = {
  groesse: "Pack size",
  marke: "Brand",
  hersteller: "Manufacturer",
  preis: "Price",
  bewertung: "Rating",
  fuer: "Suitable for",
  eigenschaft: "Product features",
} as const;
export type FilterKey = keyof typeof FILTER_KEYS;
export type Filters = Partial<Record<FilterKey, string[]>>;

export const SORTS = {
  relevanz: "Relevance",
  topseller: "Best sellers",
  "preis-auf": "Price, low to high",
  "preis-ab": "Price, high to low",
  grundpreis: "Unit price",
  bewertung: "Rating",
} as const;
export type SortKey = keyof typeof SORTS;

const PRICE_BUCKETS: { key: string; label: string; min: number; max: number }[] = [
  { key: "0-5", label: "Up to €5", min: 0, max: 500 },
  { key: "5-10", label: "€5 to €10", min: 500, max: 1000 },
  { key: "10-20", label: "€10 to €20", min: 1000, max: 2000 },
  { key: "20-50", label: "€20 to €50", min: 2000, max: 5000 },
  { key: "50+", label: "over €50", min: 5000, max: Infinity },
];

function facetValues(p: ProductView, key: FilterKey): { value: string; label: string }[] {
  switch (key) {
    case "groesse":
      return [{ value: p.packLabel, label: p.packLabel }];
    case "marke":
      return [{ value: p.brandSlug, label: p.brandName }];
    case "hersteller":
      return [{ value: p.manufacturer, label: p.manufacturer }];
    case "preis": {
      const b = PRICE_BUCKETS.find((x) => p.priceCents >= x.min && p.priceCents < x.max)!;
      return [{ value: b.key, label: b.label }];
    }
    case "bewertung":
      return p.rating && p.rating.avg >= 4 ? [{ value: "4", label: "4 stars and up" }] : [];
    case "fuer":
      return p.suitableFor.map((s) => ({ value: s, label: s }));
    case "eigenschaft":
      return p.properties.map((s) => ({ value: s, label: s }));
  }
}

function matches(p: ProductView, filters: Filters, except?: FilterKey) {
  for (const [k, vals] of Object.entries(filters) as [FilterKey, string[]][]) {
    if (k === except || !vals?.length) continue;
    const have = facetValues(p, k).map((v) => v.value);
    if (!vals.some((v) => have.includes(v))) return false;
  }
  return true;
}

export interface Facet {
  key: FilterKey;
  label: string;
  options: { value: string; label: string; count: number; selected: boolean }[];
}

export type Scope =
  | { kind: "category"; slug: string }
  | { kind: "brand"; slug: string }
  | { kind: "special"; special: "angebote" | "stark-reduziert" | "topseller" | "sparsets" | "coupons" | "neuheiten" | "eigenmarken" }
  | { kind: "ids"; ids: string[] };

async function scopeRows(scope: Scope): Promise<ProductRow[]> {
  const d = await db();
  const active = eq(products.active, true);
  switch (scope.kind) {
    case "category":
      return d.select().from(products).where(and(active, or(eq(products.categorySlug, scope.slug), like(products.categorySlug, `${scope.slug}/%`))));
    case "brand":
      return d.select().from(products).where(and(active, eq(products.brandSlug, scope.slug)));
    case "ids":
      return scope.ids.length ? d.select().from(products).where(and(active, inArray(products.id, scope.ids))) : [];
    case "special": {
      const base = active;
      switch (scope.special) {
        case "angebote":
          return d.select().from(products).where(and(base, sql`${products.referencePriceCents} > ${products.priceCents}`));
        case "stark-reduziert":
          return d.select().from(products).where(and(base, sql`${products.referencePriceCents} >= ${products.priceCents} * 1.25`));
        case "topseller":
          return d.select().from(products).where(and(base, sql`${products.salesRank} > 0`)).orderBy(asc(products.salesRank)).limit(24);
        case "sparsets":
          return d.select().from(products).where(and(base, eq(products.isSet, true)));
        case "coupons":
          return d.select().from(products).where(and(base, eq(products.couponEligibleTeaser, true)));
        case "neuheiten":
          return d.select().from(products).where(and(base, eq(products.isNew, true)));
        case "eigenmarken":
          return d.select().from(products).where(and(base, eq(products.ownBrand, true)));
      }
    }
  }
}

export async function listProducts(opts: { scope: Scope; filters?: Filters; sort?: SortKey; page?: number; pageSize?: number; relevance?: Map<string, number> }) {
  const filters = opts.filters ?? {};
  const pageSize = opts.pageSize ?? 24;
  const raw = await scopeRows(opts.scope);
  const all = await decorate(raw);
  const sizeFilterActive = (filters.groesse?.length ?? 0) > 0;
  const filtered = all.filter((p) => matches(p, filters));
  const list = sizeFilterActive ? filtered : dedupeByFamily(filtered);

  const sort = opts.sort ?? "relevanz";
  const unit = (p: ProductView) => unitPriceCents(p.priceCents, p.packAmount, p.packUnit);
  list.sort((a, b) => {
    switch (sort) {
      case "preis-auf":
        return a.priceCents - b.priceCents;
      case "preis-ab":
        return b.priceCents - a.priceCents;
      case "grundpreis":
        return unit(a) - unit(b);
      case "bewertung":
        return (b.rating?.avg ?? 0) - (a.rating?.avg ?? 0) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0);
      case "topseller":
        return (a.salesRank || 999) - (b.salesRank || 999);
      default:
        if (opts.relevance) return (opts.relevance.get(b.id) ?? 0) - (opts.relevance.get(a.id) ?? 0);
        return (a.salesRank || 999) - (b.salesRank || 999);
    }
  });

  const facets: Facet[] = (Object.keys(FILTER_KEYS) as FilterKey[]).map((key) => {
    const counts = new Map<string, { label: string; count: number }>();
    const pool = all.filter((p) => matches(p, filters, key));
    const poolList = key === "groesse" ? pool : dedupeByFamily(pool);
    for (const p of poolList)
      for (const v of facetValues(p, key)) {
        const c = counts.get(v.value) ?? { label: v.label, count: 0 };
        c.count++;
        counts.set(v.value, c);
      }
    const options = [...counts.entries()]
      .map(([value, c]) => ({ value, label: c.label, count: c.count, selected: filters[key]?.includes(value) ?? false }))
      .sort((a, b) => (key === "preis" ? PRICE_BUCKETS.findIndex((x) => x.key === a.value) - PRICE_BUCKETS.findIndex((x) => x.key === b.value) : b.count - a.count || a.label.localeCompare(b.label, "de")));
    return { key, label: FILTER_KEYS[key], options };
  });

  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, opts.page ?? 1), pages);
  return { items: list.slice((page - 1) * pageSize, page * pageSize), total, page, pages, facets: facets.filter((f) => f.options.length > 0) };
}

function dedupeByFamily(rows: ProductView[]): ProductView[] {
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.familyId) ? false : (seen.add(r.familyId), true)));
}

export function parseFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const f: Filters = {};
  for (const k of Object.keys(FILTER_KEYS) as FilterKey[]) {
    const v = sp[k];
    if (v) f[k] = (Array.isArray(v) ? v : [v]).filter(Boolean).slice(0, 20);
  }
  return f;
}

/** Filter combinations are noindex except this curated allowlist (one value of one facet). */
export const INDEXABLE_FILTERS: FilterKey[] = ["marke", "groesse"];
export function isIndexableFilterCombo(f: Filters): boolean {
  const used = Object.entries(f).filter(([, v]) => v && v.length);
  if (used.length === 0) return true;
  return used.length === 1 && used[0]![1]!.length === 1 && INDEXABLE_FILTERS.includes(used[0]![0] as FilterKey);
}

// ------------------------------------------------------------------ categories, brands

export async function getCategory(slug: string) {
  const d = await db();
  const [cat] = await d.select().from(categories).where(eq(categories.slug, slug));
  if (!cat) return null;
  const children = await d.select().from(categories).where(eq(categories.parentSlug, slug)).orderBy(asc(categories.sort));
  const parent = cat.parentSlug ? (await d.select().from(categories).where(eq(categories.slug, cat.parentSlug)))[0] ?? null : null;
  return { cat, children, parent };
}

export async function allCategories() {
  const d = await db();
  return d.select().from(categories).orderBy(asc(categories.sort));
}

export async function allBrands() {
  const d = await db();
  return d.select().from(brands).orderBy(asc(brands.name));
}

export async function getBrand(slug: string) {
  const d = await db();
  const [b] = await d.select().from(brands).where(eq(brands.slug, slug));
  return b ?? null;
}

export async function popularBrandsIn(slug: string): Promise<{ slug: string; name: string }[]> {
  const d = await db();
  const rows = await d
    .select({ slug: brands.slug, name: brands.name, n: sql<number>`count(*)::int` })
    .from(products)
    .innerJoin(brands, eq(brands.slug, products.brandSlug))
    .where(and(eq(products.active, true), or(eq(products.categorySlug, slug), like(products.categorySlug, `${slug}/%`))))
    .groupBy(brands.slug, brands.name)
    .orderBy(sql`count(*) desc`)
    .limit(6);
  return rows;
}

/**
 * Every product the sitemap may list. Selects only the columns the sitemap needs and
 * filters in SQL, so a 50 000-article catalogue does not mean 50 000 full rows in memory.
 */
const listable = () => eq(products.active, true);

export async function allListableProducts({ limit, offset = 0 }: { limit?: number; offset?: number } = {}): Promise<Pick<ProductRow, "id" | "slug">[]> {
  const d = await db();
  const q = d
    .select({ id: products.id, slug: products.slug })
    .from(products)
    .where(listable())
    .orderBy(asc(products.id));
  return limit === undefined ? q : q.limit(limit).offset(offset);
}

export async function countListableProducts(): Promise<number> {
  const d = await db();
  const [row] = await d.select({ n: sql<number>`count(*)::int` }).from(products).where(listable());
  return row?.n ?? 0;
}

/**
 * Back-office product list. Filtered and paged in the database: the catalogue can hold
 * well over 50 000 articles, and shipping all of them to apps/care for a 30-row page cost
 * 136 MB per request.
 */
export async function allProductsForStaff({ q = "", limit = 30, offset = 0 }: { q?: string; limit?: number; offset?: number } = {}): Promise<{ rows: ProductRow[]; total: number }> {
  const d = await db();
  const term = q.trim().toLowerCase();
  const where = term ? or(sql`lower(${products.name}) like ${`%${term}%`}`, sql`lower(${products.id}) like ${`%${term}%`}`) : undefined;
  const [rows, [count]] = await Promise.all([
    d.select().from(products).where(where).orderBy(asc(products.name)).limit(Math.min(Math.max(limit, 1), 200)).offset(Math.max(offset, 0)),
    d.select({ n: sql<number>`count(*)::int` }).from(products).where(where),
  ]);
  return { rows, total: count?.n ?? 0 };
}
