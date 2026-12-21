import { eq } from "drizzle-orm";
import { formatDate } from "@pharmacy/core";
import { PasskeyRegister } from "@/components/passkeys";
import { db, schema } from "@/db/client";
import { requireCustomer } from "@/server/auth";

export const metadata = { title: "Security" };

export default async function Security() {
  const c = await requireCustomer("/konto/sicherheit");
  const keys = await (await db()).select().from(schema.passkeys).where(eq(schema.passkeys.customerId, c.id));
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Security</h1>
      <p>With a passkey you sign in using a fingerprint, face recognition or your device PIN – no password needed.</p>
      <ul className="space-y-1">
        {keys.map((k) => (
          <li key={k.id} className="card p-3">
            Passkey angelegt am {formatDate(k.createdAt)}
          </li>
        ))}
      </ul>
      <PasskeyRegister />
    </div>
  );
}
