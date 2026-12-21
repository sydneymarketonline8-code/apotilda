import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { addAddress } from "@/server/account-actions";
import { requireCustomer } from "@/server/auth";

export const metadata = { title: "Addresses" };

export default async function Addresses() {
  const c = await requireCustomer("/konto/adressen");
  const rows = await (await db()).select().from(schema.addresses).where(eq(schema.addresses.customerId, c.id));
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Addresses</h1>
      <ul className="space-y-2">
        {rows.map((a) => (
          <li key={a.id} className="card p-3">
            {a.name}, {a.street}, {a.zip} {a.city}
          </li>
        ))}
        {rows.length === 0 && <li className="card p-3">No addresses saved yet.</li>}
      </ul>
      <form action={addAddress} className="card grid max-w-2xl gap-3 p-4 sm:grid-cols-2">
        <h2 className="text-lg font-bold sm:col-span-2">Add an address</h2>
        {[
          ["name", "Name", "name"],
          ["street", "Street and house number", "street-address"],
          ["zip", "Postcode", "postal-code"],
          ["city", "Town or city", "address-level2"],
        ].map(([n, l, a]) => (
          <div key={n}>
            <label htmlFor={`a-${n}`} className="label">
              {l}
            </label>
            <input id={`a-${n}`} name={n} autoComplete={a} className="field" required />
          </div>
        ))}
        <div>
          <button className="btn btn-primary">Save</button>
        </div>
      </form>
    </div>
  );
}
