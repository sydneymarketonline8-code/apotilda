import "server-only";
import { and, eq, ilike, or, sql } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { termToCategory } from "@/db/seed-data";
import { productHref } from "./catalog";
import { visibleArticleStatuses } from "./content";

/**
 * Search behind an interface so Postgres can be replaced by a dedicated
 * engine (OpenSearch, Meilisearch, …) without touching pages.
 */
export interface SearchHit {
  id: string;
  score: number;
}
export interface SearchResult {
  hits: SearchHit[];
  /** Query after synonym expansion. */
  effectiveQuery: string;
  synonymsApplied: { from: string; to: string }[];
  didYouMean: string | null;
  exactProductId: string | null;
  relatedCategory: string | null;
}
export interface Suggestion {
  kind: "product" | "category" | "brand" | "article" | "term";
  label: string;
  href: string;
  meta?: string;
}
export interface SearchProvider {
  search(q: string): Promise<SearchResult>;
  suggest(q: string): Promise<Suggestion[]>;
}

const ID_RE = /^(demo-\d{6,8}|\d{8})$/i;

function words(q: string): string[] {
  return q
    .toLowerCase()
    .normalize("NFC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2)
    .slice(0, 8);
}

function toTsQuery(ws: string[]): string {
  return ws.map((w) => `${w.replace(/[^\p{L}\p{N}]/gu, "")}:*`).join(" & ");
}

class PostgresSearchProvider implements SearchProvider {
  private async expand(q: string) {
    const d = await db();
    const syn = await d.select().from(schema.searchSynonyms);
    let text = ` ${q.toLowerCase().trim()} `;
    const applied: { from: string; to: string }[] = [];
    for (const s of syn.sort((a, b) => b.term.length - a.term.length)) {
      const re = new RegExp(`(?<=\\s)${s.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s)`, "i");
      if (re.test(text)) {
        text = text.replace(re, s.replacement);
        applied.push({ from: s.term, to: s.replacement });
      }
    }
    return { text: text.trim(), applied };
  }

  private async run(text: string): Promise<SearchHit[]> {
    const ws = words(text);
    if (ws.length === 0) return [];
    const d = await db();
    const tsq = toTsQuery(ws);
    const rows = (await d.execute(sql`
      select id, ts_rank(search_vector, to_tsquery('german', ${tsq})) as score
      from products
      where active and (search_vector @@ to_tsquery('german', ${tsq}) or lower(name) like ${`%${ws.join(" ")}%`})
      order by score desc
      limit 200`)) as unknown as { rows?: { id: string; score: number }[] } | { id: string; score: number }[];
    const list = Array.isArray(rows) ? rows : (rows.rows ?? []);
    return list.map((r) => ({ id: r.id, score: Number(r.score) }));
  }

  private async correct(text: string): Promise<string | null> {
    const d = await db();
    const ws = words(text);
    const out: string[] = [];
    let changed = false;
    for (const w of ws) {
      const res = (await d.execute(sql`select term, similarity(term, ${w}) as s from search_lexicon where term % ${w} order by s desc limit 1`)) as unknown as { rows?: { term: string }[] } | { term: string }[];
      const list = Array.isArray(res) ? res : (res.rows ?? []);
      const best = list[0]?.term;
      if (best && best !== w) {
        out.push(best);
        changed = true;
      } else out.push(w);
    }
    return changed ? out.join(" ") : null;
  }

  async search(q: string): Promise<SearchResult> {
    const trimmed = q.trim().slice(0, 100);
    const empty: SearchResult = { hits: [], effectiveQuery: trimmed, synonymsApplied: [], didYouMean: null, exactProductId: null, relatedCategory: null };
    if (!trimmed) return empty;
    const d = await db();
    if (ID_RE.test(trimmed)) {
      const id = trimmed.toUpperCase();
      const [p] = await d.select({ id: schema.products.id, flags: schema.products.flags }).from(schema.products).where(and(eq(schema.products.id, id), eq(schema.products.active, true)));
      if (p) return { ...empty, hits: [{ id: p.id, score: 1 }], exactProductId: p.id };
    }
    const { text, applied } = await this.expand(trimmed);
    const relatedCategory = Object.entries(termToCategory).find(([k]) => text.includes(k))?.[1] ?? null;
    let hits = await this.run(text);
    let didYouMean: string | null = null;
    if (hits.length === 0) {
      const corrected = await this.correct(text);
      if (corrected) {
        hits = await this.run(corrected);
        didYouMean = corrected;
      }
    }
    return { hits, effectiveQuery: text, synonymsApplied: applied, didYouMean, exactProductId: null, relatedCategory };
  }

  async suggest(q: string): Promise<Suggestion[]> {
    const trimmed = q.trim().slice(0, 60);
    if (trimmed.length < 2) return [];
    const d = await db();
    const res = await this.search(trimmed);
    const out: Suggestion[] = [];
    if (res.didYouMean) out.push({ kind: "term", label: `Did you mean “${res.didYouMean}”?`, href: `/suche?q=${encodeURIComponent(res.didYouMean)}` });
    const ids = res.hits.slice(0, 5).map((h) => h.id);
    if (ids.length) {
      const rows = await d.select({ id: schema.products.id, name: schema.products.name, slug: schema.products.slug, packLabel: schema.products.packLabel }).from(schema.products).where(sql`${schema.products.id} in ${ids}`);
      for (const id of ids) {
        const r = rows.find((x) => x.id === id);
        if (r) out.push({ kind: "product", label: `${r.name}, ${r.packLabel}`, href: productHref(r) });
      }
    }
    const like = `%${trimmed}%`;
    const term = res.didYouMean ?? res.effectiveQuery;
    const likeEff = `%${term}%`;
    const cats = await d.select().from(schema.categories).where(or(ilike(schema.categories.name, like), ilike(schema.categories.name, likeEff))).limit(3);
    for (const c of cats) out.push({ kind: "category", label: c.name, href: `/${c.slug}` });
    const brandRows = await d.select().from(schema.brands).where(ilike(schema.brands.name, like)).limit(2);
    for (const b of brandRows) out.push({ kind: "brand", label: b.name, href: `/marken/${b.slug}` });
    const arts = await d
      .select()
      .from(schema.articles)
      .where(and(sql`${schema.articles.status} in ${visibleArticleStatuses()}`, or(ilike(schema.articles.title, like), ilike(schema.articles.title, likeEff))))
      .limit(2);
    for (const a of arts) out.push({ kind: "article", label: a.title, href: `/ratgeber/${a.type}/${a.slug}` });
    return out.slice(0, 12);
  }
}

let provider: SearchProvider | undefined;
export function searchProvider(): SearchProvider {
  provider ??= new PostgresSearchProvider();
  return provider;
}
