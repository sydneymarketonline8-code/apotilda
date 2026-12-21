import { savePhone } from "@/server/account-actions";
import { requireCustomer } from "@/server/auth";
import { listOrdersForCustomer } from "@/server/orders";

export const metadata = { title: "My account" };

export default async function KontoPage() {
  const c = await requireCustomer();
  const orders = await listOrdersForCustomer(c.id);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My account</h1>
      {!c.emailVerifiedAt && <p className="card border-warn bg-warn-bg p-4 text-warn">Please confirm your e-mail address to use every part of your account.</p>}
      <div className="grid gap-4 md:grid-cols-3">
        <a href="/konto/bestellungen" className="card p-4 hover:border-primary-600">
          <p className="text-3xl font-bold">{orders.length}</p>
          <p>Orders</p>
        </a>
        <a href="/konto/punkte" className="card p-4 hover:border-primary-600">
          <p className="text-3xl font-bold">{c.points}</p>
          <p>Points</p>
        </a>
        <a href="/konto/adressen" className="card p-4 hover:border-primary-600">
          <p className="text-lg font-bold">Addresses</p>
          <p>Manage delivery and billing addresses</p>
        </a>
      </div>
      <form action={savePhone} className="card max-w-md space-y-3 p-4">
        <label htmlFor="phone" className="label">
          Phone number for questions about an order
        </label>
        <input id="phone" name="phone" type="tel" defaultValue={c.phone ?? ""} className="field" autoComplete="tel" />
        <button className="btn btn-secondary">Save</button>
      </form>
    </div>
  );
}
