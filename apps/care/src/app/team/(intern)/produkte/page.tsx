import { formatPrice } from "@pharmacy/core";
import { PRODUCT_CSV_MAX_ROWS } from "@pharmacy/core/product-csv";
import { ProductForm, type ProductFormDefaults, type ProductIssue } from "@/components/ProductForm";
import { requireStaff, staffCan } from "@/server/auth";
import { fetchCategoryChoices, fetchDeleteImpact, fetchProductsForStaff } from "@/server/shop-client";
import { createProduct, deleteProductConfirmed, editProductDetails, importCsv, previewProductCsv, updateProduct } from "@/server/team-actions";

export const metadata = { title: "Products" };

const FLAG_LABELS = { coldChain: "Chilled" } as const;

/** A rejected form hands its messages back through the URL (D49); neither value is trusted. */
function parseIssues(raw: string | undefined): ProductIssue[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter((i): i is ProductIssue => !!i && typeof i === "object" && typeof (i as ProductIssue).field === "string" && typeof (i as ProductIssue).message === "string").slice(0, 20);
  } catch {
    return [];
  }
}

function parseKeep(raw: string | undefined): ProductFormDefaults {
  if (!raw) return {};
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => typeof x === "string")) as ProductFormDefaults;
  } catch {
    return {};
  }
}

export default async function Products({
  searchParams,
}: {
  searchParams: Promise<{
    import?: string;
    neu?: string;
    meldung?: string;
    fehler?: string;
    details?: string;
    q?: string;
    angelegt?: string;
    geaendert?: string;
    geloescht?: string;
    warnung?: string;
    loeschen?: string;
    form?: string;
    issues?: string;
    keep?: string;
  }>;
}) {
  const s = await requireStaff("products.edit");
  const sp = await searchParams;
  const q = (sp.q ?? "").toLowerCase().slice(0, 80);
  const [{ products: list, total }, categories] = await Promise.all([fetchProductsForStaff({ q, limit: 30 }), fetchCategoryChoices()]);
  const flags = staffCan(s, "products.flags");

  // Which form was rejected, with what it was filled in with.
  const form = (sp.form ?? "").slice(0, 60);
  const issues = parseIssues(sp.issues);
  const keep = parseKeep(sp.keep);
  const editOpen = form.startsWith("edit:") ? form.slice(5) : "";
  const deleting = sp.loeschen ? await fetchDeleteImpact(sp.loeschen.slice(0, 40)) : null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Products</h1>
      <p className="text-sm text-ink-muted">
        {total.toLocaleString("en-GB")} {total === 1 ? "article" : "articles"} in the catalogue
        {q ? ` – matches for “${q}”, first 30` : " – the first 30 alphabetically; use the search to narrow it down"}.
      </p>
      {sp.angelegt && (
        <div role="status" className="card p-3" data-testid="product-result">
          <p>
            Product <strong>{sp.angelegt.slice(0, 40)}</strong> created. It is in the shop straight away.
          </p>
          {sp.warnung && <p className="mt-1 text-sm">{sp.warnung.slice(0, 300)}</p>}
        </div>
      )}
      {sp.geaendert && (
        <div role="status" className="card p-3" data-testid="product-result">
          <p>
            Product <strong>{sp.geaendert.slice(0, 40)}</strong> updated.
          </p>
          {sp.warnung && <p className="mt-1 text-sm">{sp.warnung.slice(0, 300)}</p>}
        </div>
      )}
      {sp.geloescht && (
        <div role="status" className="card p-3" data-testid="product-result">
          <p>
            Product <strong>{sp.geloescht.slice(0, 40)}</strong> deleted from the catalogue. Past orders keep their copy of the name and price.
          </p>
        </div>
      )}
      {sp.fehler === "loeschen" && (
        <div role="alert" className="card border-danger bg-danger-bg p-3">
          <p>The product could not be deleted. {sp.meldung ? sp.meldung.slice(0, 300) : ""}</p>
        </div>
      )}
      {form && issues.length > 0 && (
        <div role="alert" className="card border-danger bg-danger-bg p-3">
          <p>Nothing was saved. Please correct the fields marked below{form.startsWith("edit:") ? ` for article ${form.slice(5)}` : ""}.</p>
        </div>
      )}
      {sp.import && (
        <div role="status" className={`card p-3 ${Number(sp.fehler ?? 0) > 0 ? "border-danger bg-danger-bg" : ""}`}>
          <p>
            CSV import: {sp.import} articles updated, {sp.fehler ?? 0} errors.
          </p>
          {sp.details && (
            <p className="mt-1 text-sm" data-testid="import-details">
              {Number(sp.fehler ?? 0) > 5 ? "The first five messages: " : ""}
              {sp.details.slice(0, 400)}
            </p>
          )}
        </div>
      )}
      {sp.neu && (
        <div role="status" className={`card p-3 ${sp.neu === "fehler" || Number(sp.fehler ?? 0) > 0 ? "border-danger bg-danger-bg" : ""}`} data-testid="import-result">
          {sp.neu === "fehler" ? (
            <p>{sp.meldung ? sp.meldung.slice(0, 300) : "The import could not be started."}</p>
          ) : sp.neu === "verworfen" ? (
            <p>The import was discarded. Nothing was created.</p>
          ) : (
            <p>
              CSV import: {sp.neu} articles created, {sp.fehler ?? 0} errors.
            </p>
          )}
          {sp.details && (
            <p className="mt-1 text-sm" data-testid="new-import-details">
              {sp.details.slice(0, 400)}
            </p>
          )}
        </div>
      )}
      <details className="card p-4" open={form === "new"} data-testid="add-product">
        <summary className="cursor-pointer font-bold">Add a product</summary>
        <p className="hint mb-3 mt-2">A product saved here is in the shop immediately – no further step.</p>
        <ProductForm
          action={createProduct}
          mode="create"
          idPrefix="new"
          categories={categories}
          defaults={form === "new" ? keep : {}}
          issues={form === "new" ? issues : []}
          submitLabel="Create product"
        />
      </details>
      <section className="card p-4">
        <h2 className="mb-2 font-bold">Create products (CSV upload)</h2>
        <p className="hint mb-2">
          Creates <strong>new</strong> articles. Required columns: <code>name</code>, <code>description</code>, <code>price</code>, <code>sku</code>, <code>stock</code>, <code>category</code>. Optional:{" "}
          <code>image_url</code>, <code>pack_label</code>, <code>brand</code>, <code>max_order_quantity</code>. Comma or semicolon as the separator,
          at most {PRODUCT_CSV_MAX_ROWS.toLocaleString("en-GB")} rows per file. After uploading you see a preview first and then confirm.
        </p>
        <p className="hint mb-2">
          <a href="/team/produkte/vorlage" className="link">
            Download a sample file
          </a>
        </p>
        <form action={previewProductCsv} className="flex flex-wrap items-end gap-2">
          <label className="label">
            File
            <input type="file" name="csv" accept=".csv,text/csv" className="field" required />
          </label>
          <button className="btn btn-primary">Show preview</button>
        </form>
      </section>
      <section className="card p-4">
        <h2 className="mb-2 font-bold">CSV import (prices and stock)</h2>
        <p className="hint mb-2">
          Format: header “id;preis;bestand” (optionally “;kuehlware” with ja/nein), decimal comma allowed. Every price change is written to the price history. Only existing
          article numbers are updated – this import does not create new articles. At most 5,000 rows per file (please split larger price lists).
        </p>
        <form action={importCsv} className="flex flex-wrap items-end gap-2">
          <label className="label">
            File
            <input type="file" name="csv" accept=".csv,text/csv" className="field" required />
          </label>
          <button className="btn btn-secondary">Import</button>
        </form>
      </section>
      <form className="flex gap-2" role="search">
        <label className="sr-only" htmlFor="pq">
          Search products
        </label>
        <input id="pq" name="q" defaultValue={sp.q} className="field" placeholder="Name or article number" />
        <button className="btn btn-secondary">Search</button>
      </form>
      {sp.loeschen && !deleting && (
        <div role="alert" className="card border-danger bg-danger-bg p-3">
          <p>Article {sp.loeschen.slice(0, 40)} no longer exists.</p>
        </div>
      )}
      {deleting && (
        <section id="delete-confirm" className="card border-danger p-4" data-testid="delete-confirm">
          <h2 className="mb-2 font-bold text-danger">
            Delete “{deleting.name} ({deleting.packLabel})” permanently?
          </h2>
          <p className="mb-2 text-sm">
            Article {deleting.id} disappears from the shop at once. This cannot be undone. Deleted with it:
          </p>
          <ul className="mb-3 list-disc pl-5 text-sm">
            <li>{deleting.reviews.toLocaleString("en-GB")} reviews</li>
            <li>{deleting.questions.toLocaleString("en-GB")} customer questions</li>
            <li>{deleting.priceHistory.toLocaleString("en-GB")} price-history entries</li>
            <li>{deleting.articles.toLocaleString("en-GB")} guide articles lose their link to it</li>
          </ul>
          <p className="mb-3 text-sm">Past orders are not affected: they keep the name and price from the day they were placed.</p>
          <div className="flex flex-wrap items-center gap-3">
            <form action={deleteProductConfirmed}>
              <input type="hidden" name="id" value={deleting.id} />
              <button className="btn btn-secondary" data-testid="delete-confirm-button">
                Delete permanently
              </button>
            </form>
            <a href={`/team/produkte${q ? `?q=${encodeURIComponent(q)}` : ""}`} className="link">
              Cancel
            </a>
          </div>
        </section>
      )}
      <ul className="space-y-3">
        {list.map((p) => (
          <li key={p.id} className="card p-4">
            <p className="font-bold">
              {p.name} ({p.packLabel}) – {p.id} – {formatPrice(p.priceCents)}
            </p>
            <form action={updateProduct} className="mt-2 flex flex-wrap items-end gap-3">
              <input type="hidden" name="id" value={p.id} />
              <label className="label">
                Price (€)
                <input name="price" inputMode="decimal" className="field w-28" defaultValue={(p.priceCents / 100).toFixed(2)} />
              </label>
              <label className="label">
                Stock
                <input name="stock" type="number" min={0} className="field w-24" defaultValue={p.stock} />
              </label>
              {flags &&
                (Object.keys(FLAG_LABELS) as (keyof typeof FLAG_LABELS)[]).map((k) => (
                  <label key={k} className="flex min-h-[44px] items-center gap-2">
                    <input type="checkbox" name={k} defaultChecked={p.flags[k]} className="size-5" /> {FLAG_LABELS[k]}
                  </label>
                ))}
              <button className="btn btn-secondary">Save</button>
            </form>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <a href={`/team/produkte?loeschen=${encodeURIComponent(p.id)}${q ? `&q=${encodeURIComponent(q)}` : ""}#delete-confirm`} className="link">
                Delete this product …
              </a>
            </div>
            <details className="mt-2" open={editOpen === p.id}>
              <summary className="cursor-pointer font-bold">Edit all details</summary>
              <div className="mt-3">
                <ProductForm
                  action={editProductDetails}
                  mode="edit"
                  idPrefix={`edit-${p.id}`}
                  categories={categories}
                  defaults={
                    editOpen === p.id
                      ? { ...keep, sku: p.id }
                      : {
                          sku: p.id,
                          name: p.name,
                          description: p.description,
                          price: (p.priceCents / 100).toFixed(2),
                          stock: String(p.stock),
                          category: p.categorySlug,
                          image_url: p.imageUrl ?? "",
                          pack_label: p.packLabel,
                          brand: p.manufacturer,
                          max_order_quantity: String(p.maxOrderQuantity),
                        }
                  }
                  issues={editOpen === p.id ? issues : []}
                  submitLabel="Save changes"
                />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
