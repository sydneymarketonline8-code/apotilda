import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db/client";

/**
 * Draft articles ("Draft – not yet approved") are shown, noindex,
 * outside production only. In production only reviewed, published articles
 * are visible. Publishing requires a named human reviewer (see publishArticle).
 */
export function visibleArticleStatuses(): ("draft" | "published")[] {
  return process.env.NODE_ENV === "production" ? ["published"] : ["draft", "published"];
}

export type ArticleType = "ratgeber" | "magazin";
export const articleTypeLabel: Record<ArticleType, string> = {
  ratgeber: "Guides",
  magazin: "Magazine",
};

export async function listArticles(type?: ArticleType) {
  const d = await db();
  const vis = sql`${schema.articles.status} in ${visibleArticleStatuses()}`;
  return d
    .select()
    .from(schema.articles)
    .where(type ? and(vis, eq(schema.articles.type, type)) : vis)
    .orderBy(asc(schema.articles.title));
}

export async function getArticle(type: ArticleType, slug: string) {
  const d = await db();
  const [a] = await d
    .select()
    .from(schema.articles)
    .where(and(eq(schema.articles.type, type), eq(schema.articles.slug, slug), sql`${schema.articles.status} in ${visibleArticleStatuses()}`));
  return a ?? null;
}

export class ReviewRequiredError extends Error {}

/** An article cannot be published without a named reviewer, dates and a source. */
export function assertPublishable(a: { reviewer: string | null; reviewerRole: string | null; reviewedAt: Date | null; nextReviewAt: Date | null; sources: string[] }) {
  if (!a.reviewer?.trim() || !a.reviewerRole?.trim()) throw new ReviewRequiredError("An article cannot be published without a named editorial reviewer.");
  if (!a.reviewedAt || !a.nextReviewAt) throw new ReviewRequiredError("The review date and the next review date are required.");
  if (a.sources.length === 0) throw new ReviewRequiredError("At least one source is required.");
}

export async function heroSlides() {
  const d = await db();
  return d.select().from(schema.heroSlides).where(eq(schema.heroSlides.active, true)).orderBy(asc(schema.heroSlides.sort)).limit(10);
}

export async function activeCampaign() {
  const d = await db();
  const [c] = await d
    .select()
    .from(schema.campaigns)
    .where(and(eq(schema.campaigns.active, true), sql`${schema.campaigns.endsAt} > now()`))
    .orderBy(asc(schema.campaigns.endsAt))
    .limit(1);
  return c ?? null;
}

export async function popularSearches() {
  const d = await db();
  return d.select().from(schema.popularSearches).orderBy(asc(schema.popularSearches.sort));
}

export async function footnotes() {
  const d = await db();
  return d.select().from(schema.footnotes).orderBy(asc(schema.footnotes.n));
}

export async function helpPages() {
  const d = await db();
  return d.select().from(schema.helpPages).orderBy(asc(schema.helpPages.section), asc(schema.helpPages.title));
}

export async function helpPage(slug: string) {
  const d = await db();
  const [p] = await d.select().from(schema.helpPages).where(eq(schema.helpPages.slug, slug));
  return p ?? null;
}

export async function coupons() {
  const d = await db();
  return d.select().from(schema.coupons).orderBy(desc(schema.coupons.code));
}

export async function verifiedSeals() {
  const d = await db();
  return d.select().from(schema.seals).where(eq(schema.seals.verified, true));
}
