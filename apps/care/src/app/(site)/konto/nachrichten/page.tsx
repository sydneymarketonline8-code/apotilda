import { eq } from "drizzle-orm";
import { formatDateTime } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { sendMessage } from "@/server/account-actions";
import { requireCustomer } from "@/server/auth";
import { decrypt } from "@/server/crypto";

export const metadata = { title: "Messages" };

export default async function Messages() {
  const c = await requireCustomer("/konto/nachrichten");
  const rows = await (await db()).select().from(schema.messages).where(eq(schema.messages.customerId, c.id)).orderBy(schema.messages.createdAt);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Messages to customer service</h1>
      <p className="max-w-3xl">Secure messages to our customer service. Replies appear here; by e-mail we only tell you that a new message is waiting.</p>
      <ul className="space-y-2">
        {rows.map((m) => (
          <li key={m.id} className={`card p-3 ${m.direction === "from_pharmacy" ? "bg-primary-50" : ""}`}>
            <p className="text-sm text-ink-muted">
              {m.direction === "from_pharmacy" ? "Customer service" : "You"} · {formatDateTime(m.createdAt)}
            </p>
            <p className="whitespace-pre-wrap">{decrypt(m.bodyEnc)}</p>
          </li>
        ))}
      </ul>
      <form action={sendMessage} className="card max-w-2xl space-y-2 p-4">
        <label htmlFor="msg" className="label">
          Your message
        </label>
        <textarea id="msg" name="body" rows={4} maxLength={2000} className="field" required />
        <button className="btn btn-primary">Send</button>
      </form>
    </div>
  );
}
