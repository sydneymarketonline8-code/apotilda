import type { MetadataRoute } from "next";
import { getConfig } from "@pharmacy/core";
import { productSitemapCount } from "./sitemap";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const cfg = getConfig();
  // Products span several files (50 000 URLs each at most), so list every chunk.
  const ids = ["seiten", "kategorien", "marken", "ratgeber", ...Array.from({ length: await productSitemapCount() }, (_, i) => `produkte-${i}`)];
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/suche", "/warenkorb", "/kasse", "/konto", "/team", "/api/", "/vertrag-widerrufen", "/_care/"] },
    sitemap: ids.map((id) => `${cfg.SHOP_URL}/sitemap/${id}.xml`),
  };
}
