import { desc } from "drizzle-orm";
import { formatDateTime } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { requireStaff } from "@/server/auth";
import { decrypt } from "@/server/crypto";
import { answerMessage } from "@/server/team-actions";

export const metadata = { title: "Messages" };

export default async function Messages() {
  await requireStaff("messages.answer");
  const d = await db();
  const msgs = await d.select().from(schema.messages).orderBy(desc(schema.messages.createdAt)).limit(100);
  const threads = new Map<string, typeof msgs>();
  for (const m of msgs) threads.set(m.customerId, [...(threads.get(m.customerId) ?? []), m]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Messages</h1>
      <section>
        <h2 className="mb-2 text-lg font-bold">Threads</h2>
        <ul className="space-y-3">
          {[...threads.entries()].map(([customerId, list]) => (
            <li key={customerId} className="card p-4">
              <ol className="space-y-1">
                {[...list].reverse().map((m) => (
                  <li key={m.id}>
                    <span className="text-sm text-ink-muted">
                      {formatDateTime(m.createdAt)} {m.direction === "from_customer" ? "Kundin/Kunde" : "Apotheke"}:
                    </span>{" "}
                    {decrypt(m.bodyEnc)}
                  </li>
                ))}
              </ol>
              <form action={answerMessage} className="mt-2 space-y-2">
                <input type="hidden" name="customerId" value={customerId} />
                <label className="label" htmlFor={`r-${customerId}`}>
                  Reply
                </label>
                <textarea id={`r-${customerId}`} name="body" className="field" required />
                <button className="btn btn-primary">Send</button>
              </form>
            </li>
          ))}
          {threads.size === 0 && <li>No messages.</li>}
        </ul>
      </section>
    </div>
  );
}
