import { formatPrice } from "@pharmacy/core";
import { requireStaff, staffCan } from "@/server/auth";
import { shopAdmin } from "@/server/shop-client";
import { cmsSave, reviewArticle } from "@/server/team-actions";

export const metadata = { title: "CMS" };

interface CmsData {
  slides: { id: number; title: string; text: string; href: string; cta: string; sponsored: boolean; active: boolean; sort: number }[];
  campaigns: { slug: string; title: string; text: string; href: string; endsAt: string | null; active: boolean }[];
  coupons: { code: string; kind: string; value: number; scope: string; description: string }[];
  footnotes: { n: number; text: string }[];
  articles: { slug: string; type: string; title: string; status: string; reviewer: string | null; sources: string[] }[];
}

export default async function Cms({ searchParams }: { searchParams: Promise<{ fehler?: string }> }) {
  const s = await requireStaff();
  const { fehler } = await searchParams;
  const canEdit = staffCan(s, "cms.edit");
  const canReview = staffCan(s, "articles.review");
  if (!canEdit && !canReview) await requireStaff("cms.edit");
  const data = await shopAdmin<CmsData>("cms.list", {});
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Content</h1>
      {fehler && (
        <p role="alert" className="card border-danger bg-danger-bg p-3 text-danger">
          {fehler === "artikel" ? "Publication refused: an editorial review, a date and sources are required." : "Could not save. Please check your entries."}
        </p>
      )}
      {canEdit && (
        <>
          <section className="card p-4">
            <h2 className="mb-2 font-bold">Homepage banners</h2>
            {[...data.slides, { id: 0, title: "", text: "", href: "/", cta: "", sponsored: false, active: true, sort: data.slides.length }].map((sl) => (
              <form key={sl.id} action={cmsSave} className="mb-3 grid gap-2 border-b border-line pb-3 sm:grid-cols-3">
                <input type="hidden" name="$kind" value="slide" />
                {sl.id > 0 && <input type="hidden" name="id" value={sl.id} />}
                <label className="label">Title<input name="title" className="field" defaultValue={sl.title} required /></label>
                <label className="label">Text<input name="text" className="field" defaultValue={sl.text} /></label>
                <label className="label">Target (path)<input name="href" className="field" defaultValue={sl.href} required /></label>
                <label className="label">Button<input name="cta" className="field" defaultValue={sl.cta} required /></label>
                <label className="label">Order<input name="sort" type="number" className="field" defaultValue={sl.sort} /></label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2"><input type="checkbox" name="sponsored" defaultChecked={sl.sponsored} className="size-5" /> Advertisement</label>
                  <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={sl.active} className="size-5" /> Active</label>
                  <button className="btn btn-secondary">{sl.id ? "Save" : "Create"}</button>
                </div>
              </form>
            ))}
          </section>
          <section className="card p-4">
            <h2 className="mb-2 font-bold">Vouchers</h2>
            <p className="hint mb-2">Vouchers apply to the whole range; set a minimum order value and a validity per code.</p>
            <ul className="mb-3">
              {data.coupons.map((c) => (
                <li key={c.code}>
                  {c.code}: {c.kind === "percent" ? `${c.value}%` : formatPrice(c.value)} – {c.description}
                </li>
              ))}
            </ul>
            <form action={cmsSave} className="grid gap-2 sm:grid-cols-3">
              <input type="hidden" name="$kind" value="coupon" />
              <label className="label">Code<input name="code" className="field" pattern="[A-Z0-9]{3,20}" required /></label>
              <label className="label">Type
                <select name="kind" className="field" defaultValue="percent">
                  <option value="percent">Percentage</option>
                  <option value="fixed">Fixed amount (cents)</option>
                </select>
              </label>
              <label className="label">Value<input name="value" type="number" min={1} className="field" required /></label>
              <label className="label">Description<input name="description" className="field" required /></label>
              <button className="btn btn-secondary">Save voucher</button>
            </form>
          </section>
          <section className="card p-4">
            <h2 className="mb-2 font-bold">Footnotes</h2>
            {data.footnotes.map((f) => (
              <form key={f.n} action={cmsSave} className="mb-2 flex flex-wrap items-end gap-2">
                <input type="hidden" name="$kind" value="footnote" />
                <input type="hidden" name="n" value={f.n} />
                <label className="label grow">Footnote {f.n}<textarea name="text" className="field" defaultValue={f.text} /></label>
                <button className="btn btn-secondary">Save</button>
              </form>
            ))}
          </section>
        </>
      )}
      <section className="card p-4">
        <h2 className="mb-2 font-bold">Guide articles</h2>
        <p className="hint mb-2">Publish only after an editorial review by a named person, with sources.</p>
        <ul className="space-y-3">
          {data.articles.map((a) => (
            <li key={a.type + a.slug} className="border-b border-line pb-3">
              <p>
                <strong>{a.title}</strong> ({a.type}) – {a.status === "draft" ? "Draft – not approved by the editors" : `published, reviewed by ${a.reviewer}`}
              </p>
              {canReview && a.status === "draft" && (
                <form action={reviewArticle} className="mt-2 space-y-2">
                  <input type="hidden" name="type" value={a.type} />
                  <input type="hidden" name="slug" value={a.slug} />
                  <label className="label" htmlFor={`src-${a.slug}`}>Sources (one per line)</label>
                  <textarea id={`src-${a.slug}`} name="sources" className="field" defaultValue={a.sources.join("\n")} required />
                  <button className="btn btn-secondary">Reviewed – publish as {s.name}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
