import { getConfig } from "@pharmacy/core";
import { listProducts, parseFilters, type Scope } from "@/server/catalog";
import { pageOf, sortOf } from "./CategoryPage";
import { Listing } from "./Listing";
import { Breadcrumbs } from "./product-bits";

type SP = Record<string, string | string[] | undefined>;

export async function SpecialPage({ title, intro, path, scope, searchParams, scopeParam }: { title: string; intro: string; path: string; scope: Scope; scopeParam: string; searchParams: SP }) {
  const filters = parseFilters(searchParams);
  const sort = sortOf(searchParams);
  const r = await listProducts({ scope, filters, sort, page: pageOf(searchParams) });
  return (
    <div className="container-page pb-8">
      <Breadcrumbs items={[{ label: "Home", href: `${getConfig().SHOP_URL}/` }, { label: title, href: path }]} />
      <h1 className="mb-2 text-2xl font-bold md:text-3xl">{title}</h1>
      <p className="mb-4 max-w-3xl">{intro}</p>
      <Listing basePath={path} scopeParam={scopeParam} {...r} sort={sort} filters={filters} searchParams={searchParams} />
    </div>
  );
}
