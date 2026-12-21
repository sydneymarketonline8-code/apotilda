import type { MetadataRoute } from "next";
import { getConfig } from "@pharmacy/core";
import { allBrands, allCategories, allListableProducts, countListableProducts, productHref } from "@/server/catalog";
import { listArticles } from "@/server/content";

export const dynamic = "force-dynamic";

const TYPES = ["seiten", "kategorien", "marken", "ratgeber"] as const;

/** A sitemap file may hold at most 50 000 URLs, so products are split into chunks. */
export const PRODUCT_CHUNK = 20_000;

/** How many produkte-N files the catalogue currently needs. */
export async function productSitemapCount() {
  return Math.max(1, Math.ceil((await countListableProducts()) / PRODUCT_CHUNK));
}

/** One sitemap per content type: /sitemap/seiten.xml, /sitemap/produkte-0.xml, … */
export async function generateSitemaps() {
  const chunks = await productSitemapCount();
  return [...TYPES.map((id) => ({ id })), ...Array.from({ length: chunks }, (_, i) => ({ id: `produkte-${i}` }))];
}

export default async function sitemap(props: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const id = await props.id;
  const base = getConfig().SHOP_URL;
  const u = (p: string) => `${base}${p}`;

  if (id.startsWith("produkte")) {
    const n = Number(id.split("-")[1] ?? 0);
    const page = Number.isInteger(n) && n >= 0 ? n : 0;
    const rows = await allListableProducts({ limit: PRODUCT_CHUNK, offset: page * PRODUCT_CHUNK });
    return rows.map((p) => ({ url: u(productHref(p)) }));
  }

  switch (id) {
    case "seiten":
      return ["/", "/angebote", "/topseller", "/neuheiten", "/sparsets", "/coupons", "/marken", "/ratgeber", "/hilfe", "/kontakt", "/versand-zahlung", "/impressum", "/agb", "/datenschutz", "/widerruf", "/barrierefreiheit"].map((p) => ({ url: u(p) }));
    case "kategorien":
      return (await allCategories()).map((c) => ({ url: u(`/${c.slug}`) }));
    case "marken":
      return (await allBrands()).map((b) => ({ url: u(`/marken/${b.slug}`) }));
    case "ratgeber":
      // Drafts are never listed.
      return (await listArticles()).filter((a) => a.status === "published").map((a) => ({ url: u(`/ratgeber/${a.type}/${a.slug}`), lastModified: a.updatedAt }));
    default:
      return [];
  }
}
