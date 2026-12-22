import { PRODUCT_DEFAULT_STOCK } from "@pharmacy/core/product-input";
import { ProductImageFields } from "./ProductImageField";

/**
 * The one form behind "add a product" and "edit product" (D49). Both post to a
 * server action that sends the fields to the catalogue, which validates them
 * with the same rules as the CSV importer.
 *
 * On edit the article number is shown but not editable: it is the product's
 * identity, so an edit updates the existing row and can never create a second.
 *
 * Stock, pack size and the per-order limit are deliberately not here (D55):
 * stock is kept up to date on the product row in the list, and the other two
 * keep the catalogue's defaults. A field this form does not send is a field the
 * catalogue leaves alone, so an edit cannot reset them.
 */

export interface ProductIssue {
  field: string;
  message: string;
}

export interface ProductFormDefaults {
  sku?: string;
  name?: string;
  description?: string;
  price?: string;
  category?: string;
  brand?: string;
  image_url?: string;
  image_url_2?: string;
  image_url_3?: string;
}

export function ProductForm({
  action,
  mode,
  idPrefix,
  categories,
  defaults = {},
  issues = [],
  submitLabel,
}: {
  action: (fd: FormData) => Promise<void>;
  mode: "create" | "edit";
  idPrefix: string;
  categories: { slug: string; name: string }[];
  defaults?: ProductFormDefaults;
  issues?: ProductIssue[];
  submitLabel: string;
}) {
  const fid = (f: string) => `${idPrefix}-${f}`;
  const errFor = (f: string) => issues.find((i) => i.field === f)?.message;
  // A plain render helper, not a component: a component defined during render
  // remounts its subtree on every pass.
  const err = (field: string) => {
    const m = errFor(field);
    return m ? (
      <span id={`${fid(field)}-error`} className="mt-1 block text-sm text-danger">
        {m}
      </span>
    ) : null;
  };
  const aria = (field: string) => ({ "aria-invalid": errFor(field) ? true : undefined, "aria-describedby": errFor(field) ? `${fid(field)}-error` : undefined });

  // No encType on the form: an action that is a server action already sends
  // the chosen file, and React warns about an encType it would override.
  return (
    <form action={action} className="grid gap-3">
      {mode === "edit" && <input type="hidden" name="id" value={defaults.sku ?? ""} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={fid("name")} className="label">
            Product name <span aria-hidden="true">*</span>
          </label>
          <input id={fid("name")} name="name" className="field" required maxLength={200} defaultValue={defaults.name ?? ""} {...aria("name")} />
          {err("name")}
        </div>
        <div>
          <label htmlFor={fid("sku")} className="label">
            Article number <span aria-hidden="true">*</span>
          </label>
          <input
            id={fid("sku")}
            name="sku"
            className="field"
            required
            maxLength={40}
            defaultValue={defaults.sku ?? ""}
            readOnly={mode === "edit"}
            aria-readonly={mode === "edit" || undefined}
            {...aria("sku")}
          />
          <p className="hint">{mode === "edit" ? "Fixed: it identifies the product in orders and links." : "3–40 characters: A–Z, 0–9, dot, hyphen, underscore."}</p>
          {err("sku")}
        </div>
      </div>

      <div>
        <label htmlFor={fid("description")} className="label">
          Description <span aria-hidden="true">*</span>
        </label>
        <textarea id={fid("description")} name="description" className="field" rows={3} required maxLength={2000} defaultValue={defaults.description ?? ""} {...aria("description")} />
        <p className="hint">10 to 2,000 characters. Shown on the product page.</p>
        {err("description")}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor={fid("price")} className="label">
            Price (€) <span aria-hidden="true">*</span>
          </label>
          <input id={fid("price")} name="price" inputMode="decimal" className="field" required defaultValue={defaults.price ?? ""} {...aria("price")} />
          {err("price")}
        </div>
        <div>
          <label htmlFor={fid("category")} className="label">
            Category <span aria-hidden="true">*</span>
          </label>
          <select id={fid("category")} name="category" className="field" required defaultValue={defaults.category ?? ""} {...aria("category")}>
            <option value="">Please choose …</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          {err("category")}
        </div>
        <div>
          <label htmlFor={fid("brand")} className="label">
            Brand
          </label>
          <input id={fid("brand")} name="brand" className="field" defaultValue={defaults.brand ?? ""} {...aria("brand")} />
          <p className="hint">A brand that does not exist yet is created.</p>
          {err("brand")}
        </div>
      </div>

      <ProductImageFields idPrefix={idPrefix} defaults={[defaults.image_url ?? "", defaults.image_url_2 ?? "", defaults.image_url_3 ?? ""]} issues={issues} />

      <div>
        <button className="btn btn-primary">{submitLabel}</button>
        <p className="hint mt-2">
          {mode === "create"
            ? `A new product starts with ${PRODUCT_DEFAULT_STOCK} in stock; change that on the product row in the list below.`
            : "Stock is changed on the product row above, not in this form."}
        </p>
      </div>
    </form>
  );
}
