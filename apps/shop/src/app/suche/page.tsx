import type { Metadata } from "next";
import Link from "@pharmacy/ui/ZoneLink";
import { redirect } from "next/navigation";
import { SearchBox } from "@pharmacy/ui/SearchBox";
import { pageOf, sortOf } from "@/components/CategoryPage";
import { Listing } from "@/components/Listing";
import { listProducts, parseFilters, productHref, getProductsByIds } from "@/server/catalog";
import { popularSearches } from "@/server/content";
import { searchProvider } from "@/server/search";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

export default async function SearchPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 100);
  if (!q) {
    const pop = await popularSearches();
    return (
      <div className="container-page py-6">
        <h1 className="mb-4 text-2xl font-bold">Search</h1>
        <div className="max-w-2xl">
          <SearchBox />
        </div>
        <h2 className="mb-2 mt-6 font-bold">Popular searches</h2>
        <ul className="flex flex-wrap gap-2">
          {pop.map((p) => (
            <li key={p.term}>
              <Link className="btn btn-secondary" href={`/suche?q=${encodeURIComponent(p.term)}`}>
                {p.term}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const res = await searchProvider().search(q);
  if (res.exactProductId) {
    const [p] = await getProductsByIds([res.exactProductId]);
    if (p) redirect(productHref(p));
  }
  const relevance = new Map(res.hits.map((h) => [h.id, h.score]));
  const filters = parseFilters(sp);
  const sort = sortOf(sp);
  const r = await listProducts({ scope: { kind: "ids", ids: res.hits.map((h) => h.id) }, filters, sort, page: pageOf(sp), relevance });

  return (
    <div className="container-page py-6">
      <h1 className="mb-2 text-2xl font-bold">Search results for “{q}”</h1>
      {res.synonymsApplied.length > 0 && <p className="mb-2">We also searched for “{res.synonymsApplied.map((s) => s.to).join(", ")}”.</p>}
      {res.didYouMean && (
        <p className="mb-2">
          No matches for “{q}”. Results for{" "}
          <Link className="link font-bold" href={`/suche?q=${encodeURIComponent(res.didYouMean)}`}>
            {res.didYouMean}
          </Link>
          :
        </p>
      )}
      {res.relatedCategory && (
        <p className="mb-4">
          Matching category:{" "}
          <Link href={`/${res.relatedCategory}`} className="link">
            {res.relatedCategory.split("/").pop()?.replace(/-/g, " ")}
          </Link>
        </p>
      )}
      {r.total === 0 && Object.keys(filters).length === 0 ? (
        <ZeroResults q={q} />
      ) : (
        <Listing basePath="/suche" scopeParam="search:" extraHidden={{ q }} {...r} sort={sort} filters={filters} searchParams={sp} />
      )}
    </div>
  );
}

async function ZeroResults({ q }: { q: string }) {
  const pop = await popularSearches();
  return (
    <div className="card space-y-4 p-6">
      <p className="text-lg">Sorry, we found nothing for “{q}”.</p>
      <ul className="list-disc pl-5">
        <li>Check the spelling, or try a more general term.</li>
        <li>Search for the article number printed on the pack.</li>
        <li>
          Our team is happy to help:{" "}
          <Link href="/kontakt" className="link">
            Customer service
          </Link>
        </li>
      </ul>
      <div>
        <p className="mb-2 font-bold">Popular searches</p>
        <ul className="flex flex-wrap gap-2">
          {pop.map((p) => (
            <li key={p.term}>
              <Link className="btn btn-secondary" href={`/suche?q=${encodeURIComponent(p.term)}`}>
                {p.term}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
