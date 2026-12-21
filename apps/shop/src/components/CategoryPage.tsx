import type { Metadata } from "next";
import Link from "@pharmacy/ui/ZoneLink";
import { notFound } from "next/navigation";
import { brandName, getConfig } from "@pharmacy/core";
import { getCategory, isIndexableFilterCombo, listProducts, parseFilters, popularBrandsIn, SORTS, type SortKey } from "@/server/catalog";
import { Breadcrumbs } from "./product-bits";
import { Listing, buildQuery } from "./Listing";

type SP = Record<string, string | string[] | undefined>;

export function sortOf(sp: SP): SortKey {
  const s = typeof sp.sort === "string" ? sp.sort : "relevanz";
  return (s in SORTS ? s : "relevanz") as SortKey;
}
export function pageOf(sp: SP): number {
  const n = Number(typeof sp.page === "string" ? sp.page : 1);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

export async function categoryMetadata(slug: string, sp: SP): Promise<Metadata> {
  const c = await getCategory(slug);
  if (!c) return {};
  const filters = parseFilters(sp);
  const page = pageOf(sp);
  const canonical = `/${slug}${buildQuery({}, { page: page > 1 ? String(page) : null, ...Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v?.[0] ?? null])) })}`;
  return {
    title: `${c.cat.name}${page > 1 ? ` – page ${page}` : ""}`,
    description: c.cat.intro || `Browse ${c.cat.name} in the ${brandName()} online shop.`,
    alternates: { canonical: isIndexableFilterCombo(filters) ? canonical : `/${slug}` },
    ...(isIndexableFilterCombo(filters) ? {} : { robots: { index: false, follow: true } }),
  };
}

export async function CategoryPage({ slug, searchParams }: { slug: string; searchParams: SP }) {
  const c = await getCategory(slug);
  if (!c) notFound();
  const filters = parseFilters(searchParams);
  const sort = sortOf(searchParams);
  const result = await listProducts({ scope: { kind: "category", slug }, filters, sort, page: pageOf(searchParams) });
  const brands = await popularBrandsIn(slug);
  const crumbs = [{ label: "Home", href: `${getConfig().SHOP_URL}/` }];
  if (c.parent) crumbs.push({ label: c.parent.name, href: `/${c.parent.slug}` });
  crumbs.push({ label: c.cat.name, href: `/${c.cat.slug}` });
  return (
    <div className="container-page pb-8">
      <Breadcrumbs items={crumbs} />
      <h1 className="mb-2 text-2xl font-bold md:text-3xl">{c.cat.name}</h1>
      {c.cat.intro && <p className="mb-4 max-w-3xl">{c.cat.intro}</p>}
      {c.children.length > 0 && (
        <nav aria-label="Subcategories" className="mb-6">
          <ul className="flex flex-wrap gap-2">
            {c.children.map((ch) => (
              <li key={ch.slug}>
                <Link href={`/${ch.slug}`} className="btn btn-secondary">
                  {ch.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <Listing basePath={`/${slug}`} scopeParam={`category:${slug}`} {...result} sort={sort} filters={filters} searchParams={searchParams} />
      {brands.length > 0 && (
        <section aria-labelledby="pop-brands" className="mt-10">
          <h2 id="pop-brands" className="mb-3 text-xl font-bold">
            Popular brands
          </h2>
          <ul className="flex flex-wrap gap-2">
            {brands.map((b) => (
              <li key={b.slug}>
                <Link href={`/marken/${b.slug}`} className="btn btn-secondary">
                  {b.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {c.cat.guideText && (
        <section aria-labelledby="guide" className="prose-page mt-10">
          <h2 id="guide">Guide: choosing {c.cat.name}</h2>
          <p>{c.cat.guideText}</p>
        </section>
      )}
      {c.cat.faq.length > 0 && (
        <section aria-labelledby="faq" className="mt-8">
          <h2 id="faq" className="mb-3 text-xl font-bold">
            Frequently asked questions
          </h2>
          {c.cat.faq.map((f) => (
            <details key={f.q} className="card mb-2 p-4">
              <summary className="cursor-pointer font-bold">{f.q}</summary>
              <p className="mt-2">{f.a}</p>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
