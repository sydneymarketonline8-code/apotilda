/**
 * Creates (or resets with --reset) the shop database, runs migrations and seeds demo data.
 * Usage: npm run db:setup -w @app/shop [-- --reset]
 */
import { existsSync, rmSync } from "node:fs";

// Root .env (see .env.example), if present.
if (existsSync("../../.env")) process.loadEnvFile("../../.env");
import path from "node:path";
import { sql } from "drizzle-orm";
import { openDatabase } from "../src/db/open";
import * as schema from "../src/db/schema";
import { articleSeed, brandSeed, couponSeed, families, footnoteSeed, helpSeed, heroSeed, popularSearchSeed, rootCategories, subCategories, synonymSeed } from "../src/db/seed-data";

const dataDir = ".data/shop-db";
const url = process.env.SHOP_DATABASE_URL;

async function migrateDb(d: Awaited<ReturnType<typeof openDatabase<typeof schema>>>) {
  const folder = path.resolve("drizzle");
  if (url && /^postgres/.test(url)) {
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(d as never, { migrationsFolder: folder });
  } else {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(d as never, { migrationsFolder: folder });
  }
}

const day = 86_400_000;
const ago = (n: number) => new Date(Date.now() - n * day);

const catTexts: Record<string, { intro: string; guide: string; faq: { q: string; a: string }[] }> = {
  sortiment: {
    intro: "Our whole range. Placeholder assortment: every article is invented and exists only for testing.",
    guide: "When choosing, compare the pack size and the unit price. Chilled items are sent by refrigerated delivery only.",
    faq: [
      { q: "How long does delivery take?", a: "We usually dispatch within two working days of confirming your order." },
      { q: "Why do you need my phone number?", a: "Only for questions about your order. It is optional." },
    ],
  },
};

async function seed(d: Awaited<ReturnType<typeof openDatabase<typeof schema>>>) {
  // Categories
  await d.insert(schema.categories).values(
    rootCategories.map((c, i) => ({ slug: c.slug, name: c.name, sort: i, intro: catTexts[c.slug]!.intro, guideText: catTexts[c.slug]!.guide, faq: catTexts[c.slug]!.faq })),
  );
  await d.insert(schema.categories).values(
    subCategories.map((c, i) => ({
      slug: `${c.parent}/${c.slug}`,
      parentSlug: c.parent,
      name: c.name,
      sort: i,
      intro: `${c.name}: articles from our range.`,
      guideText: "",
      faq: [],
    })),
  );
  await d.insert(schema.brands).values(brandSeed);

  // Products
  let n = 100001;
  const rows: (typeof schema.products.$inferInsert)[] = [];
  const history: (typeof schema.priceHistory.$inferInsert)[] = [];
  for (const f of families) {
    const parent = subCategories.find((c) => c.slug === f.category)!.parent;
    const brand = brandSeed.find((b) => b.slug === f.brand)!;
    for (const s of f.sizes) {
      const id = `DEMO-${n++}`;
      const slug = `${f.name}-${s.label}`
        .toLowerCase()
        .replace(/ä/g, "ae")
        .replace(/ö/g, "oe")
        .replace(/ü/g, "ue")
        .replace(/ß/g, "ss")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const reduced = f.key === "wundsalbe" || f.key === "blutdruck";
      rows.push({
        id,
        slug,
        familyId: f.key,
        name: f.name,
        brandSlug: f.brand,
        manufacturer: `${brand.name} Demo GmbH (fiktiv)`,
        categorySlug: `${parent}/${f.category}`,
        priceCents: s.price,
        referencePriceCents: s.ref ?? null,
        referencePriceType: s.ref ? (f.refType ?? "UVP") : null,
        reductionStartedAt: reduced ? ago(10) : null,
        packAmount: s.amount,
        packUnit: s.unit,
        packLabel: s.label,
        flags: { coldChain: false, ...f.flags },
        maxOrderQuantity: f.maxQ ?? 10,
        stock: s.stock ?? 40,
        description: f.description,
        application: f.application ?? "See the information on the packaging.",
        properties: f.properties ?? [],
        suitableFor: f.suitableFor ?? [],
        salesRank: f.rank ?? 0,
        isNew: f.isNew ?? false,
        couponEligibleTeaser: f.coupon ?? false,
        isSet: f.isSet ?? false,
        ownBrand: brand.ownBrand,
      });
      if (reduced) {
        const base = s.ref ?? s.price + 300;
        history.push({ productId: id, priceCents: base, validFrom: ago(60) }, { productId: id, priceCents: s.price + 200, validFrom: ago(25) }, { productId: id, priceCents: base, validFrom: ago(15) }, { productId: id, priceCents: s.price, validFrom: ago(10) });
      } else history.push({ productId: id, priceCents: s.price, validFrom: ago(90) });
    }
  }
  // Guard against an accidental seed edit: the pharmaceuticals-only catalogue (D34) has 41 articles.
  if (rows.length !== 41) throw new Error(`Expected 41 seed products, got ${rows.length}`);
  await d.insert(schema.products).values(rows);
  await d.insert(schema.priceHistory).values(history);

  await d.insert(schema.searchSynonyms).values(synonymSeed.map(([term, replacement]) => ({ term, replacement })));
  await d.insert(schema.popularSearches).values(popularSearchSeed.map((term, sort) => ({ term, sort })));

  const famIds = (keys: string[]) => rows.filter((r) => keys.includes(r.familyId)).map((r) => r.id);
  await d.insert(schema.articles).values(
    articleSeed.map((a) => ({
      slug: a.slug,
      type: a.type,
      title: a.title,
      teaser: a.teaser,
      body: a.body,
      author: "Redaktion (Platzhalter)",
      reviewer: null,
      reviewerRole: null,
      sources: [],
      status: "draft" as const,
      relatedProductIds: famIds(a.related),
    })),
  );
  await d.insert(schema.heroSlides).values(heroSeed.map((h, sort) => ({ ...h, sort })));
  await d.insert(schema.campaigns).values({ slug: "aktionswochen", title: "Promotion weeks", text: "Placeholder promotion: selected articles from the range.", href: "/sortiment/sonstiges", endsAt: new Date(Date.now() + 10 * day) });
  await d.insert(schema.coupons).values(couponSeed);
  await d.insert(schema.footnotes).values(footnoteSeed);
  await d.insert(schema.helpPages).values(helpSeed);
}

async function refreshLexicon(d: Awaited<ReturnType<typeof openDatabase<typeof schema>>>) {
  await d.execute(sql`delete from search_lexicon`);
  await d.execute(sql`
    insert into search_lexicon(term)
    select distinct w from (
      select regexp_split_to_table(lower(name), '[^[:alnum:]äöüß]+') w from products where active
      union select lower(name) from brands
      union select regexp_split_to_table(lower(name), '[^[:alnum:]äöüß]+') from categories
      union select lower(term) from search_synonyms
      union select lower(replacement) from search_synonyms
    ) t where length(w) >= 3
    on conflict do nothing`);
}

async function main() {
  const reset = process.argv.includes("--reset");
  if (!url && reset && existsSync(dataDir)) rmSync(dataDir, { recursive: true, force: true });
  const d = await openDatabase(schema, url, dataDir);
  await migrateDb(d);
  const [{ n }] = (await d.$raw("select count(*)::int as n from products")) as [{ n: number }];
  if (n === 0) {
    await seed(d);
    console.log("shop: seeded demo data");
  } else console.log(`shop: ${n} products present, seed skipped (use --reset to recreate)`);
  await d.execute(sql`update products set id = id`); // fire search trigger for all rows
  await refreshLexicon(d);
  console.log("shop: database ready");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
