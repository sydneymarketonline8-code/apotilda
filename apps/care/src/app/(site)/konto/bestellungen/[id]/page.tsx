import { notFound } from "next/navigation";
import { formatDateTime, formatPrice, nextStates, statusLabel, type OrderState } from "@pharmacy/core";
import { WhatsAppConfirm } from "@/components/WhatsAppConfirm";
import { cancelOrder } from "@/server/account-actions";
import { audit } from "@/server/audit";
import { requireCustomer } from "@/server/auth";
import { getOrderForCustomer } from "@/server/orders";
import { shipping } from "@/server/providers";

export const metadata = { title: "Order" };

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await requireCustomer(`/konto/bestellungen/${id}`);
  const r = await getOrderForCustomer(id, c.id);
  if (!r) notFound();
  await audit("CUSTOMER", c.id, "order.read", `order:${r.order.id}`);
  const o = r.order;
  const cancellable = nextStates(o.status as OrderState).includes("storniert");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{o.ref}</h1>
      <p>
        Status: <strong>{statusLabel(o.status)}</strong>
      </p>
      {o.trackingNumber && (
        <p>
          Sendungsverfolgung: {o.carrier} {o.trackingNumber}{" "}
          <a className="link" href={shipping().trackingUrl(o.trackingNumber)}>
            Details
          </a>
        </p>
      )}
      {o.dispatchDeadline && <p className="hint">Dispatch planned by {formatDateTime(o.dispatchDeadline)}.</p>}
      {/* Still waiting for the customer's WhatsApp message? Offer it again (D32). */}
      {["eingereicht", "freigegeben"].includes(o.status) && (
        <WhatsAppConfirm order={{ ...o, guestEmail: o.guestEmail }} items={r.items} email={c.email} heading="Confirm your order by WhatsApp" />
      )}
      {r.items.length > 0 && (
        <table className="card w-full text-left">
          <caption className="sr-only">Article</caption>
          <thead>
            <tr className="border-b border-line">
              <th className="p-2">Article</th>
              <th className="p-2">Quantity</th>
              <th className="p-2 text-right">Price</th>
            </tr>
          </thead>
          <tbody>
            {r.items.map((i) => (
              <tr key={i.id} className="border-b border-line">
                <td className="p-2">
                  {i.name}, {i.packLabel}
                </td>
                <td className="p-2">{i.quantity}</td>
                <td className="p-2 text-right">{formatPrice(i.unitPriceCents * i.quantity - i.discountCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {o.totalCents > 0 && <p className="font-bold">Gesamt: {formatPrice(o.totalCents)}</p>}
      <h2 className="text-lg font-bold">History</h2>
      <ol className="space-y-1">
        {r.events.map((e) => (
          <li key={e.id}>
            {formatDateTime(e.at)} – {statusLabel(e.toStatus)}
          </li>
        ))}
      </ol>
      {cancellable && (
        <form action={cancelOrder}>
          <input type="hidden" name="id" value={o.id} />
          <button className="btn btn-secondary">Cancel order</button>
        </form>
      )}
    </div>
  );
}
