import Link from "@pharmacy/ui/ZoneLink";
import { FILTER_KEYS, SORTS, type Facet, type Filters, type ProductView, type SortKey } from "@/server/catalog";
import { FilterSheet, AutoSubmit } from "./filters-client";
import { ProductGrid } from "./product-bits";

export function buildQuery(base: Record<string, string | string[] | undefined>, patch: Record<string, string | null>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(base)) {
    if (v === undefined || k in patch) continue;
    for (const x of Array.isArray(v) ? v : [v]) u.append(k, x);
  }
  for (const [k, v] of Object.entries(patch)) if (v !== null) u.set(k, v);
  const s = u.toString();
  return s ? `?${s}` : "";
}

function FilterForm({ facets, sort, idPrefix, scopeParam, extraHidden }: { facets: Facet[]; sort: SortKey; idPrefix: string; scopeParam: string; extraHidden?: Record<string, string> }) {
  return (
    <form method="get" data-scope={scopeParam} className="space-y-3" id={`${idPrefix}-form`}>
      <input type="hidden" name="sort" value={sort} />
      {extraHidden && Object.entries(extraHidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {facets.map((f) => (
        <details key={f.key} open={f.options.some((o) => o.selected) || ["marke", "form", "preis"].includes(f.key)} className="border-b border-line pb-2">
          <summary className="flex min-h-[44px] cursor-pointer items-center font-bold">{f.label}</summary>
          <fieldset>
            <legend className="sr-only">{f.label}</legend>
            <ul className="max-h-64 space-y-1 overflow-auto">
              {f.options.map((o) => (
                <li key={o.value}>
                  <label className="flex min-h-[40px] cursor-pointer items-center gap-2">
                    <input type="checkbox" name={f.key} value={o.value} defaultChecked={o.selected} className="h-5 w-5 shrink-0 accent-[var(--color-primary-700)]" />
                    <span className="flex-1">{o.label}</span>
                    <span className="text-sm text-ink-muted">({o.count})</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        </details>
      ))}
      <noscript>
        <button className="btn btn-primary w-full">Apply filters</button>
      </noscript>
    </form>
  );
}

export function Listing({
  basePath,
  scopeParam,
  items,
  total,
  page,
  pages,
  facets,
  sort,
  filters,
  searchParams,
  extraHidden,
}: {
  basePath: string;
  scopeParam: string;
  items: ProductView[];
  total: number;
  page: number;
  pages: number;
  facets: Facet[];
  sort: SortKey;
  filters: Filters;
  searchParams: Record<string, string | string[] | undefined>;
  extraHidden?: Record<string, string>;
}) {
  const active = (Object.keys(FILTER_KEYS) as (keyof typeof FILTER_KEYS)[]).flatMap((k) => (filters[k] ?? []).map((v) => ({ k, v, label: facets.find((f) => f.key === k)?.options.find((o) => o.value === v)?.label ?? v })));
  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_1fr]">
      <aside aria-label="Filters" className="hidden lg:block">
        <h2 className="mb-2 text-lg font-bold">Filters</h2>
        <FilterForm facets={facets} sort={sort} idPrefix="desk" scopeParam={scopeParam} extraHidden={extraHidden} />
        <AutoSubmit formId="desk-form" />
      </aside>
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p role="status">
            <strong>{total}</strong> {total === 1 ? "product" : "products"}
          </p>
          <div className="flex items-center gap-2">
            <FilterSheet scopeParam={scopeParam} initialTotal={total}>
              <FilterForm facets={facets} sort={sort} idPrefix="mob" scopeParam={scopeParam} extraHidden={extraHidden} />
            </FilterSheet>
            <form method="get" className="flex items-center gap-2">
              {Object.entries(searchParams).flatMap(([k, v]) =>
                k === "sort" || k === "page" || v === undefined ? [] : (Array.isArray(v) ? v : [v]).map((x, i) => <input key={`${k}-${i}`} type="hidden" name={k} value={x} />),
              )}
              <label htmlFor="sort" className="text-sm font-bold">
                Sort by
              </label>
              <select id="sort" name="sort" defaultValue={sort} className="field w-auto">
                {Object.entries(SORTS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
              <button className="btn btn-secondary">OK</button>
            </form>
          </div>
        </div>
        {active.length > 0 && (
          <ul className="mb-3 flex flex-wrap gap-2" aria-label="Active filters">
            {active.map((a) => {
              const rest = { ...searchParams, page: undefined } as Record<string, string | string[] | undefined>;
              const vals = (Array.isArray(rest[a.k]) ? (rest[a.k] as string[]) : rest[a.k] ? [rest[a.k] as string] : []).filter((x) => x !== a.v);
              rest[a.k] = vals.length ? vals : undefined;
              return (
                <li key={`${a.k}-${a.v}`}>
                  <Link href={`${basePath}${buildQuery(rest, {})}`} className="badge badge-neutral inline-flex min-h-[36px] items-center gap-1 px-3">
                    {a.label} <span aria-hidden="true">×</span>
                    <span className="sr-only">Clear filters</span>
                  </Link>
                </li>
              );
            })}
            <li>
              <Link href={basePath} className="link inline-flex min-h-[36px] items-center text-sm">
                Reset all filters
              </Link>
            </li>
          </ul>
        )}
        {items.length ? <ProductGrid items={items} /> : <p className="card p-6">No products found. Try changing the filters.</p>}
        {pages > 1 && (
          <nav aria-label="Pages" className="mt-6">
            <ul className="flex flex-wrap items-center gap-1">
              {page > 1 && (
                <li>
                  <Link className="btn btn-secondary" href={`${basePath}${buildQuery(searchParams, { page: page === 2 ? null : String(page - 1) })}`} rel="prev">
                    Back
                  </Link>
                </li>
              )}
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <li key={n}>
                  <Link className={`btn ${n === page ? "btn-primary" : "btn-secondary"} min-w-[44px]`} aria-current={n === page ? "page" : undefined} href={`${basePath}${buildQuery(searchParams, { page: n === 1 ? null : String(n) })}`}>
                    {n}
                  </Link>
                </li>
              ))}
              {page < pages && (
                <li>
                  <Link className="btn btn-secondary" href={`${basePath}${buildQuery(searchParams, { page: String(page + 1) })}`} rel="next">
                    Next
                  </Link>
                </li>
              )}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}
