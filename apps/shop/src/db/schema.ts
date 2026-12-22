import type { ProductCsvRow } from "@pharmacy/core/product-csv";
import { boolean, customType, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

/** Logistics flags. The medicine flags went with the medicines (D41). */
export type Flags = {
  coldChain: boolean;
};

export const categories = pgTable("categories", {
  slug: text("slug").primaryKey(), // full path, e.g. "arzneimittel-gesundheit/allergie"
  parentSlug: text("parent_slug"),
  name: text("name").notNull(),
  sort: integer("sort").notNull().default(0),
  intro: text("intro").notNull().default(""),
  guideText: text("guide_text").notNull().default(""),
  faq: jsonb("faq").$type<{ q: string; a: string }[]>().notNull().default([]),
});

export const brands = pgTable("brands", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  ownBrand: boolean("own_brand").notNull().default(false),
});

export const products = pgTable(
  "products",
  {
    id: text("id").primaryKey(), // DEMO-xxxxxx (replaces PZN in seed data)
    slug: text("slug").notNull(),
    familyId: text("family_id").notNull(), // groups pack sizes of one product
    name: text("name").notNull(),
    brandSlug: text("brand_slug").notNull().references(() => brands.slug),
    manufacturer: text("manufacturer").notNull(),
    categorySlug: text("category_slug").notNull().references(() => categories.slug),
    priceCents: integer("price_cents").notNull(),
    referencePriceCents: integer("reference_price_cents"),
    referencePriceType: text("reference_price_type", { enum: ["UVP"] }),
    reductionStartedAt: timestamp("reduction_started_at", { withTimezone: true }),
    packAmount: integer("pack_amount").notNull(),
    packUnit: text("pack_unit", { enum: ["St", "ml", "g", "l", "kg"] }).notNull(),
    packLabel: text("pack_label").notNull(),
    flags: jsonb("flags").$type<Flags>().notNull(),
    maxOrderQuantity: integer("max_order_quantity").notNull().default(5),
    stock: integer("stock").notNull().default(0),
    description: text("description").notNull(),
    application: text("application").notNull().default(""),
    properties: jsonb("properties").$type<string[]>().notNull().default([]),
    suitableFor: jsonb("suitable_for").$type<string[]>().notNull().default([]),
    imageUrl: text("image_url"), // optional product photo; null falls back to the drawn pack illustration
    // Further photos shown beside the main one on the product page (D55); at most
    // PRODUCT_MAX_IMAGES - 1 of them. Empty is the normal case.
    extraImageUrls: jsonb("extra_image_urls").$type<string[]>().notNull().default([]),
    salesRank: integer("sales_rank").notNull().default(0),
    isNew: boolean("is_new").notNull().default(false),
    couponEligibleTeaser: boolean("coupon_teaser").notNull().default(false),
    isSet: boolean("is_set").notNull().default(false),
    ownBrand: boolean("own_brand").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("products_category_idx").on(t.categorySlug), index("products_family_idx").on(t.familyId), index("products_brand_idx").on(t.brandSlug)],
);

/**
 * Product photos uploaded in the back office (D53), as opposed to the ones
 * referenced by a supplier URL. The bytes live here rather than in object
 * storage so that the shop needs no second service and no extra credentials:
 * at catalogue scale (hundreds of articles, one photo each, re-encoded to at
 * most ~200 KB) that is a few tens of megabytes. `products.image_url` then
 * holds the path `/api/catalog/bild/<id>` instead of a foreign URL.
 *
 * The id is the sha-256 of the stored bytes, so the same photo uploaded twice
 * is stored once and the URL can be cached forever: its content cannot change.
 */
export const productUploads = pgTable("product_uploads", {
  id: text("id").primaryKey(), // sha-256 hex of `bytes`
  contentType: text("content_type").notNull(),
  bytes: customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" })("bytes").notNull(),
  byteSize: integer("byte_size").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  originalName: text("original_name").notNull().default(""),
  uploadedBy: text("uploaded_by").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const priceHistory = pgTable(
  "price_history",
  {
    id: serial("id").primaryKey(),
    productId: text("product_id").notNull().references(() => products.id),
    priceCents: integer("price_cents").notNull(),
    validFrom: timestamp("valid_from", { withTimezone: true }).notNull(),
    changedBy: text("changed_by").notNull().default("seed"),
  },
  (t) => [index("price_history_product_idx").on(t.productId, t.validFrom)],
);

export const searchSynonyms = pgTable("search_synonyms", {
  id: serial("id").primaryKey(),
  term: text("term").notNull(),
  replacement: text("replacement").notNull(),
});

export const popularSearches = pgTable("popular_searches", {
  term: text("term").primaryKey(),
  sort: integer("sort").notNull().default(0),
});

export const articles = pgTable("articles", {
  slug: text("slug").notNull(),
  type: text("type", { enum: ["ratgeber", "magazin"] }).notNull(),
  title: text("title").notNull(),
  teaser: text("teaser").notNull(),
  body: jsonb("body").$type<{ heading: string; text: string }[]>().notNull(),
  author: text("author").notNull(),
  reviewer: text("reviewer"),
  reviewerRole: text("reviewer_role"),
  sources: jsonb("sources").$type<string[]>().notNull().default([]),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  nextReviewAt: timestamp("next_review_at", { withTimezone: true }),
  status: text("status", { enum: ["draft", "published"] }).notNull().default("draft"),
  relatedProductIds: jsonb("related_product_ids").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("articles_type_slug").on(t.type, t.slug)]);

export const heroSlides = pgTable("hero_slides", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  text: text("text").notNull(),
  href: text("href").notNull(),
  cta: text("cta").notNull(),
  sponsored: boolean("sponsored").notNull().default(false),
  tone: text("tone").notNull().default("primary"),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const campaigns = pgTable("campaigns", {
  slug: text("slug").primaryKey(),
  title: text("title").notNull(),
  text: text("text").notNull(),
  href: text("href").notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
});

export const coupons = pgTable("coupons", {
  code: text("code").primaryKey(),
  kind: text("kind", { enum: ["percent", "fixed"] }).notNull(),
  value: integer("value").notNull(),
  minOrderCents: integer("min_order_cents"),
  scope: text("scope", { enum: ["all"] }).notNull().default("all"),
  validUntil: timestamp("valid_until", { withTimezone: true }),
  description: text("description").notNull(),
});

export const reviews = pgTable("reviews", {
  id: serial("id").primaryKey(),
  productId: text("product_id").notNull().references(() => products.id),
  rating: integer("rating").notNull(),
  title: text("title").notNull(),
  text: text("text").notNull(),
  authorDisplay: text("author_display").notNull(),
  verifiedPurchase: boolean("verified_purchase").notNull().default(false),
  status: text("status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const questions = pgTable("questions", {
  id: serial("id").primaryKey(),
  productId: text("product_id").notNull().references(() => products.id),
  question: text("question").notNull(),
  answer: text("answer"),
  answeredBy: text("answered_by"),
  status: text("status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const newsletterSubscriptions = pgTable("newsletter_subscriptions", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  token: text("token").notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Mock mailbox for the shop app (newsletter double opt-in). */
export const outbox = pgTable("outbox", {
  id: serial("id").primaryKey(),
  to: text("to").notNull(),
  subject: text("subject").notNull(),
  text: text("text").notNull(),
  category: text("category").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const helpPages = pgTable("help_pages", {
  slug: text("slug").primaryKey(),
  title: text("title").notNull(),
  section: text("section").notNull(),
  body: jsonb("body").$type<{ heading: string; text: string }[]>().notNull(),
});

export const footnotes = pgTable("footnotes", {
  n: integer("n").primaryKey(),
  text: text("text").notNull(),
});

/** Seal slots stay empty until real certificates exist (section 4). */
export const seals = pgTable("seals", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  href: text("href").notNull(),
  verified: boolean("verified").notNull().default(false),
});


/**
 * Validated CSV uploads awaiting confirmation in the back office (D33). The
 * preview step parks the parsed rows here, so the confirm step imports exactly
 * what was shown and never re-interprets a file.
 */
export const productImports = pgTable("product_imports", {
  id: serial("id").primaryKey(),
  fileName: text("file_name").notNull(),
  createdBy: text("created_by").notNull(),
  rows: jsonb("rows").$type<ProductCsvRow[]>().notNull(),
  warnings: jsonb("warnings").$type<string[]>().notNull().default([]),
  errors: jsonb("errors").$type<string[]>().notNull().default([]),
  dataRows: integer("data_rows").notNull().default(0),
  status: text("status", { enum: ["preview", "imported", "discarded"] }).notNull().default("preview"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  importedAt: timestamp("imported_at", { withTimezone: true }),
});
