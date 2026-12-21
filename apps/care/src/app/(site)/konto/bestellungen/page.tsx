import { formatDate, formatPrice, statusLabel } from "@pharmacy/core";
import { requireCustomer } from "@/server/auth";
import { listOrdersForCustomer } from "@/server/orders";

export const metadata = { title: "Orders" };

export default async function OrdersPage() {
  const c = await requireCustomer("/konto/bestellungen");
  const orders = await listOrdersForCustomer(c.id);
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Orders</h1>
      {orders.length === 0 ? (
        <p className="card p-4">You have no orders yet.</p>
      ) : (
        <ul className="space-y-2">
          {orders.map((o) => (
            <li key={o.id}>
              <a href={`/konto/bestellungen/${o.id}`} className="card flex flex-wrap items-center justify-between gap-2 p-4 hover:border-primary-600">
                <span>
                  <span className="block font-bold">{o.ref}</span>
                  <span className="text-sm text-ink-muted">
                    Order of {formatDate(o.createdAt)}
                  </span>
                </span>
                <span className="badge badge-neutral">{statusLabel(o.status)}</span>
                <span className="font-bold">{o.totalCents ? formatPrice(o.totalCents) : ""}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
