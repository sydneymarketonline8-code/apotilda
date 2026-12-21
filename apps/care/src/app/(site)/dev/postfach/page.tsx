import { notFound } from "next/navigation";
import { desc } from "drizzle-orm";
import { formatDateTime } from "@pharmacy/core";
import { db, schema } from "@/db/client";

export const metadata = { title: "Development mailbox" };

/** Development only: shows mails sent by the e-mail mock. */
export default async function Mailbox() {
  if (process.env.NODE_ENV === "production") notFound();
  const rows = await (await db()).select().from(schema.outbox).orderBy(desc(schema.outbox.id)).limit(50);
  return (
    <div className="container-page py-6">
      <h1 className="mb-2 text-2xl font-bold">Development mailbox</h1>
      <p className="badge badge-mock mb-4">E-mail mock – visible in development only</p>
      <ul className="space-y-3">
        {rows.map((m) => (
          <li key={m.id} className="card p-4" data-testid="mail">
            <p className="text-sm text-ink-muted">
              {formatDateTime(m.createdAt)} · an {m.to}
            </p>
            <p className="font-bold">{m.subject}</p>
            <pre className="mt-2 whitespace-pre-wrap font-sans">{m.text}</pre>
          </li>
        ))}
      </ul>
    </div>
  );
}
