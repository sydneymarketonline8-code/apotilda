import { ProductImageField } from "./ProductImageField";

/**
 * The one form behind "add a product" and "edit product" (D49). Both post to a
 * server action that sends the fields to the catalogue, which validates them
 * with the same rules as the CSV importer.
 *
 * On edit the article number is shown but not editable: it is the product's
 * identity, so an edit updates the existing row and can never create a second.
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
  stock?: string;
  category?: string;
  image_url?: string;
  pack_label?: string;
  brand?: string;
  max_order_quantity?: string;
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

      <div className="grid gap-3 sm:grid-cols-4">
        <div>
          <label htmlFor={fid("price")} className="label">
            Price (€) <span aria-hidden="true">*</span>
          </label>
          <input id={fid("price")} name="price" inputMode="decimal" className="field" required defaultValue={defaults.price ?? ""} {...aria("price")} />
          {err("price")}
        </div>
        <div>
          <label htmlFor={fid("stock")} className="label">
            Stock <span aria-hidden="true">*</span>
          </label>
          <input id={fid("stock")} name="stock" type="number" min={0} max={100000} className="field" required defaultValue={defaults.stock ?? "0"} {...aria("stock")} />
          {err("stock")}
        </div>
        <div>
          <label htmlFor={fid("pack_label")} className="label">
            Pack size
          </label>
          <input id={fid("pack_label")} name="pack_label" className="field" placeholder="1 item" defaultValue={defaults.pack_label ?? ""} {...aria("pack_label")} />
          {err("pack_label")}
        </div>
        <div>
          <label htmlFor={fid("max_order_quantity")} className="label">
            Max per order
          </label>
          <input id={fid("max_order_quantity")} name="max_order_quantity" type="number" min={1} max={99} className="field" defaultValue={defaults.max_order_quantity ?? "5"} {...aria("max_order_quantity")} />
          {err("max_order_quantity")}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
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

      <ProductImageField
        id={fid("image_url")}
        defaultValue={defaults.image_url ?? ""}
        describedBy={errFor("image_url") ? `${fid("image_url")}-error` : undefined}
        fileError={errFor("image_file")}
      />
      {err("image_url")}

      <div>
        <button className="btn btn-primary">{submitLabel}</button>
      </div>
    </form>
  );
}
