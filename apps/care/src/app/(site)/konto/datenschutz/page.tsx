import { eq } from "drizzle-orm";
import { formatDate } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { requestDeletion } from "@/server/account-actions";
import { requireCustomer } from "@/server/auth";

export const metadata = { title: "Privacy" };

export default async function Privacy() {
  const c = await requireCustomer("/konto/datenschutz");
  const consents = await (await db()).select().from(schema.consents).where(eq(schema.consents.customerId, c.id));
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Privacy</h1>
      <section className="card p-4">
        <h2 className="mb-2 text-lg font-bold">Your consents</h2>
        <ul className="space-y-1">
          {consents.map((k) => (
            <li key={k.id}>
              {k.kind === "terms" ? "AGB" : k.kind === "privacy_notice" ? "Datenschutzhinweise" : "Werbung"} – given on {formatDate(k.givenAt)}
              {k.withdrawnAt ? `, withdrawn on ${formatDate(k.withdrawnAt)}` : ""}
            </li>
          ))}
        </ul>
      </section>
      <section className="card p-4">
        <h2 className="mb-2 text-lg font-bold">Data export</h2>
        <p className="mb-2">Download everything stored for your account as a file (Articles 15 and 20 GDPR).</p>
        <a className="btn btn-secondary" href="/api/care/account/export">
          Export my data (JSON)
        </a>
      </section>
      <section className="card p-4">
        <h2 className="mb-2 text-lg font-bold">Delete account</h2>
        {c.deletionRequestedAt ? (
          <p>Deletion requested on {formatDate(c.deletionRequestedAt)}. We will delete your data as far as no statutory retention obligation applies, and let you know.</p>
        ) : (
          <form action={requestDeletion}>
            <button className="btn btn-secondary">Request deletion</button>
          </form>
        )}
      </section>
    </div>
  );
}
