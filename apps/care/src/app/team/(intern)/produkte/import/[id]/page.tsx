import { formatPrice } from "@pharmacy/core";
import { catalogImagePath } from "@pharmacy/core/product-csv";
import { ImportThumb } from "@/components/ImportThumb";
import { requireStaff } from "@/server/auth";
import { getProductImport } from "@/server/shop-client";
import { commitProductCsv, discardProductCsv } from "@/server/team-actions";

export const metadata = { title: "Review import" };

/**
 * Preview of a validated CSV upload (D33). Nothing has been written yet: the
 * rows shown here are exactly the rows the confirm button imports.
 */
export default async function ImportPreview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ meldung?: string }> }) {
  await requireStaff("products.edit");
  const { id } = await params;
  const { meldung } = await searchParams;
  const batchId = Number(id);
  if (!Number.isInteger(batchId) || batchId <= 0) {
    return <p role="alert">Unknown import.</p>;
  }
  let batch;
  try {
    batch = await getProductImport(batchId);
  } catch (e) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Review import</h1>
        <p role="alert" className="card border-danger bg-danger-bg p-3">
          {(e as Error).message}
        </p>
        <a href="/team/produkte" className="btn btn-secondary">
          Back to products
        </a>
      </div>
    );
  }

  const rest = batch.rowCount - batch.sample.length;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Review import</h1>
      <p className="text-sm text-ink-muted">
        File “{batch.fileName}” · {batch.dataRows.toLocaleString("en-GB")} rows read · {batch.rowCount.toLocaleString("en-GB")} valid · {batch.errors.length.toLocaleString("en-GB")} with errors
      </p>

      {meldung && (
        <p role="alert" className="card border-danger bg-danger-bg p-3">
          {meldung.slice(0, 300)}
        </p>
      )}

      {batch.status !== "preview" && (
        <p role="status" className="card p-3">
          Dieser Import wurde bereits {batch.status === "imported" ? "applied" : "discarded"}. It cannot be run again.
        </p>
      )}

      {batch.errors.length > 0 && (
        <section aria-labelledby="err-h" className="card border-danger bg-danger-bg p-4">
          <h2 id="err-h" className="mb-2 font-bold text-danger">
            Fehlerhafte Zeilen ({batch.errors.length.toLocaleString("de-DE")}) – they will not be imported
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm" data-testid="import-errors">
            {batch.errors.slice(0, 50).map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
          {batch.errors.length > 50 && <p className="mt-2 text-sm">… and {(batch.errors.length - 50).toLocaleString("de-DE")} more. Please correct the file and upload it again.</p>}
        </section>
      )}

      {batch.warnings.length > 0 && (
        <section aria-labelledby="warn-h" className="card border-warn bg-warn-bg p-4">
          <h2 id="warn-h" className="mb-2 font-bold text-warn">
            Warnings ({batch.warnings.length.toLocaleString("en-GB")})
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {batch.warnings.slice(0, 20).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      {batch.rowCount === 0 ? (
        <p className="card p-4">No valid row found. Nothing will be created.</p>
      ) : (
        <section aria-labelledby="prev-h">
          <h2 id="prev-h" className="mb-2 font-bold">
            Preview {batch.sample.length < batch.rowCount ? `(first ${batch.sample.length} of ${batch.rowCount.toLocaleString("en-GB")})` : `(${batch.rowCount.toLocaleString("en-GB")})`}
          </h2>
          {/* Horizontally scrollable on a phone; each row stays readable. */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] border-collapse text-sm">
              <caption className="sr-only">products that will be created</caption>
              <thead>
                <tr className="border-b border-line-strong text-left">
                  <th scope="col" className="p-2">Image</th>
                  <th scope="col" className="p-2">Name</th>
                  <th scope="col" className="p-2">Article number</th>
                  <th scope="col" className="p-2">Category</th>
                  <th scope="col" className="p-2">Pack</th>
                  <th scope="col" className="p-2 text-right">Price</th>
                  <th scope="col" className="p-2 text-right">Stock</th>
                </tr>
              </thead>
              <tbody>
                {batch.sample.map((r) => (
                  <tr key={r.sku} className="border-b border-line align-top">
                    <td className="p-2">
                      <ImportThumb src={r.imageUrl ? catalogImagePath(r.imageUrl) : null} alt={`${r.name} – preview`} />
                    </td>
                    <td className="p-2">
                      <span className="font-bold">{r.name}</span>
                      <span className="block text-ink-muted">{r.description.slice(0, 120)}{r.description.length > 120 ? " …" : ""}</span>
                    </td>
                    <td className="p-2">{r.sku}</td>
                    <td className="p-2">{r.categoryName}</td>
                    <td className="p-2">
                      {r.packLabel}
                    </td>
                    <td className="p-2 text-right">{formatPrice(r.priceCents)}</td>
                    <td className="p-2 text-right">{r.stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rest > 0 && <p className="hint mt-2">Weitere {rest.toLocaleString("de-DE")} further valid rows will also be created.</p>}
        </section>
      )}

      <p className="hint">
        Newly created articles start without images, a brand or tiered prices. Add those per article afterwards.
      </p>

      {batch.status === "preview" && (
        <div className="flex flex-wrap gap-3">
          {batch.rowCount > 0 && (
            <form action={commitProductCsv}>
              <input type="hidden" name="batchId" value={batch.id} />
              <button className="btn btn-primary" data-testid="import-confirm">
                Create {batch.rowCount.toLocaleString("en-GB")} {batch.rowCount === 1 ? "article" : "articles"}
              </button>
            </form>
          )}
          <form action={discardProductCsv}>
            <input type="hidden" name="batchId" value={batch.id} />
            <button className="btn btn-secondary">Discard</button>
          </form>
        </div>
      )}
      {batch.status !== "preview" && (
        <a href="/team/produkte" className="btn btn-secondary">
          Back to products
        </a>
      )}
    </div>
  );
}
