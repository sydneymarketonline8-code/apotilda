import { desc } from "drizzle-orm";
import { formatDateTime } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { requireStaff, staffCan } from "@/server/auth";
import { decrypt } from "@/server/crypto";
import { reportAdverseEvent, startRecall } from "@/server/team-actions";

export const metadata = { title: "Product safety" };

export default async function Safety() {
  const s = await requireStaff("safety.reports");
  const d = await db();
  const events = await d.select().from(schema.adverseEvents).orderBy(desc(schema.adverseEvents.createdAt)).limit(50);
  const recalls = await d.select().from(schema.recalls).orderBy(desc(schema.recalls.createdAt)).limit(50);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Product safety</h1>
      <section className="card p-4">
        <h2 className="mb-2 font-bold">Record a product defect or incident</h2>
        <p className="hint mb-2">Records a report about an article. Management decides whether an authority must be informed.</p>
        <form action={reportAdverseEvent} className="grid gap-2 sm:grid-cols-3">
          <label className="label">Article number<input name="productId" className="field" required /></label>
          <label className="label">Batch<input name="batch" className="field" /></label>
          <label className="label sm:col-span-3">Description<textarea name="description" className="field" required /></label>
          <button className="btn btn-secondary">Record</button>
        </form>
        <ul className="mt-3">
          {events.map((e) => (
            <li key={e.id}>
              {formatDateTime(e.createdAt)} – {e.productId} {e.batch ? `(Charge ${e.batch})` : ""} – {e.status}: {decrypt(e.descriptionEnc)}
            </li>
          ))}
        </ul>
      </section>
      {staffCan(s, "safety.recall") && (
        <section className="card p-4">
          <h2 className="mb-2 font-bold">Start a recall</h2>
          <p className="hint mb-2">Every customer who received the product (or that batch) is notified.</p>
          <form action={startRecall} className="grid gap-2 sm:grid-cols-3">
            <label className="label">Article number<input name="productId" className="field" required /></label>
            <label className="label">Batch (optional)<input name="batch" className="field" /></label>
            <label className="label">Reason<input name="reason" className="field" required /></label>
            <button className="btn btn-primary">Trigger recall</button>
          </form>
          <ul className="mt-3">
            {recalls.map((r) => (
              <li key={r.id}>
                {formatDateTime(r.createdAt)} – {r.productId} {r.batch ?? ""} – {r.reason} – {r.notifiedCount} notified
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
