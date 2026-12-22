import type { MetadataRoute } from "next";
import { getConfig } from "@pharmacy/core";
import { gatePassword } from "@pharmacy/core/access-gate";
import { productSitemapCount } from "./sitemap";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const cfg = getConfig();
  // A gated deployment is not a public site, so it offers crawlers nothing —
  // no sitemap either, which would otherwise list every product URL (D56).
  if (gatePassword(process.env)) return { rules: { userAgent: "*", disallow: "/" } };
  // Products span several files (50 000 URLs each at most), so list every chunk.
  const ids = ["seiten", "kategorien", "marken", "ratgeber", ...Array.from({ length: await productSitemapCount() }, (_, i) => `produkte-${i}`)];
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/suche", "/warenkorb", "/kasse", "/konto", "/team", "/api/", "/vertrag-widerrufen", "/_care/"] },
    sitemap: ids.map((id) => `${cfg.SHOP_URL}/sitemap/${id}.xml`),
  };
}
