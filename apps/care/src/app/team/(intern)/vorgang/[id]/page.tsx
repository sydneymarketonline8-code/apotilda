import { notFound } from "next/navigation";
import { and, desc, eq, ne } from "drizzle-orm";
import { canTransition, evaluateDispatch, formatDateTime, formatPrice, nextStates, orderStateLabel, statusLabel, type OrderState, type ShippingMethodId, type StaffRole } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { JsonForm, Field } from "@/components/JsonForm";
import { audit } from "@/server/audit";
import { isRecentlyReauthenticated, requireStaff, staffCan } from "@/server/auth";
import { decrypt } from "@/server/crypto";
import { flagMisuse, notifyDelay, secondDeliveryAttempt, sendQuery, teamTransition } from "@/server/team-actions";

export const metadata = { title: "Order" };

const QUERY_TEMPLATES = [
  "We have a question about your order. Please get in touch with us briefly.",
  "One article in your order is currently unavailable. Would you like to wait, or cancel that line?",
  "Please confirm your delivery address.",
  "Please give us a quick call so we can go through the order with you.",
];

export default async function Vorgang({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ meldung?: string }> }) {
  const s = await requireStaff("orders.view");
  const { id } = await params;
  const { meldung } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await db();
  const [o] = await d.select().from(schema.orders).where(eq(schema.orders.id, id));
  if (!o) notFound();
  await audit("STAFF", s.id, "order.view", `order:${o.id}`);

  const items = await d.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
  const events = await d.select().from(schema.orderEvents).where(eq(schema.orderEvents.orderId, o.id)).orderBy(desc(schema.orderEvents.at));
  const customer = o.customerId ? (await d.select().from(schema.customers).where(eq(schema.customers.id, o.customerId)))[0] : null;
  const history = o.customerId ? await d.select().from(schema.orders).where(and(eq(schema.orders.customerId, o.customerId), ne(schema.orders.id, o.id))).orderBy(desc(schema.orders.createdAt)).limit(10) : [];

  const status = o.status as OrderState;
  const dispatch = evaluateDispatch({
    items: items.map((i) => ({ product: { id: i.productId, name: i.name, flags: i.flags }, quantity: i.quantity })),
    shippingMethod: o.shippingMethod as ShippingMethodId,
    dispatchDate: new Date(),
    misuseSuspected: o.misuseSuspected,
  });
  const roles = s.roles as StaffRole[];
  const reauthed = isRecentlyReauthenticated(s.session);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-ink-muted">
          <a className="link" href="/team/bestellungen">
            Back to the list
          </a>
        </p>
        <h1 className="text-2xl font-bold">
          Order {o.ref} <span className="badge" data-testid="order-status">{statusLabel(o.status)}</span>
        </h1>
        <p>
          Order placed {formatDateTime(o.createdAt)} · Delivery: {o.shippingMethod} · Payment: {o.paymentMethod}
        </p>
      </div>
      {meldung && (
        <p role="status" data-testid="team-message" className="card border-primary-300 bg-primary-50 p-3">
          {meldung}
        </p>
      )}

      {dispatch.blockers.length > 0 && (
        <section className="card border-danger bg-danger-bg p-4 text-danger" aria-labelledby="blockers">
          <h2 id="blockers" className="font-bold">
            Dispatch holds
          </h2>
          <ul className="list-disc pl-5" data-testid="dispatch-blockers">
            {dispatch.blockers.map((b) => (
              <li key={b.code}>{b.message}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="card p-4" aria-labelledby="pos">
        <h2 id="pos" className="mb-2 text-lg font-bold">
          Items
        </h2>
        <ul className="divide-y divide-line">
          {items.map((i) => (
            <li key={i.id} className="py-2">
              {i.quantity} × {i.name} ({i.packLabel}) – {formatPrice(i.unitPriceCents)}
              {i.flags.coldChain && <span className="badge ml-2">Chilled</span>}
            </li>
          ))}
          {items.length === 0 && <li className="py-2">No items recorded.</li>}
        </ul>
        <p className="mt-2 font-bold">Total: {formatPrice(o.totalCents)}</p>
      </section>

      <section className="card p-4" aria-labelledby="kunde">
        <h2 id="kunde" className="mb-2 text-lg font-bold">
          Customer
        </h2>
        {customer ? (
          <p>
            {customer.firstName} {customer.lastName} · Phone {o.phone ?? customer.phone ?? "not provided"}
          </p>
        ) : (
          <p>Guest order{o.guestEmail ? `: ${o.guestEmail}` : ""}</p>
        )}
        <h3 className="mt-3 font-bold">Earlier orders</h3>
        <ul>
          {history.map((h) => (
            <li key={h.id}>
              <a className="link" href={`/team/vorgang/${h.id}`}>
                {h.ref}
              </a>{" "}
              – {formatDateTime(h.createdAt)} – {statusLabel(h.status)}
            </li>
          ))}
          {history.length === 0 && <li>None.</li>}
        </ul>
      </section>

      {staffCan(s, "orders.query") && status === "eingereicht" && (
        <section className="card p-4" aria-labelledby="query">
          <h2 id="query" className="mb-2 text-lg font-bold">
            Send a query
          </h2>
          <form action={sendQuery} className="space-y-2">
            <input type="hidden" name="orderId" value={o.id} />
            <label className="label" htmlFor="q-body">
              Message (pick a template and adjust it)
            </label>
            <textarea id="q-body" name="body" className="field min-h-24" defaultValue={QUERY_TEMPLATES[0]} required />
            <details>
              <summary className="cursor-pointer">More templates</summary>
              <ul className="list-disc pl-5">
                {QUERY_TEMPLATES.slice(1).map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </details>
            <button className="btn btn-secondary">Send query</button>
          </form>
        </section>
      )}

      <section className="card p-4" aria-labelledby="actions">
        <h2 id="actions" className="mb-2 text-lg font-bold">
          Change status
        </h2>
        {roles.includes("PHARMACIST") && (
          <div className="mb-4">
            {reauthed ? (
              <p data-testid="reauth-ok">Identity confirmed – you can confirm orders for the next 5 minutes.</p>
            ) : (
              <>
                <p className="mb-2">Please confirm your identity again before releasing an order.</p>
                <JsonForm action="/api/care/team/reauth" redirectTo={`/team/vorgang/${o.id}`} submitLabel="Confirm identity" className="grid gap-2 sm:grid-cols-2 sm:items-end">
                  <Field label="Password" name="password" type="password" autoComplete="current-password" required />
                </JsonForm>
              </>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          {nextStates(status).flatMap((to) =>
            roles
              // Only offer what this role may do; the server re-checks every transition.
              .filter((role) => canTransition(status, to, role, { recentlyReauthenticated: true }).ok)
              .map((role) => (
              <form key={`${to}-${role}`} action={teamTransition} className="flex flex-col gap-1">
                <input type="hidden" name="orderId" value={o.id} />
                <input type="hidden" name="to" value={to} />
                <input type="hidden" name="role" value={role} />
                {to === "abgelehnt" && <input name="note" className="field" placeholder="Reason" aria-label="Reason for refusal" required />}
                <button className={to === "freigegeben" ? "btn btn-primary" : "btn btn-secondary"} data-testid={`to-${to}-${role}`}>
                  {orderStateLabel[to]} ({role})
                </button>
              </form>
            )),
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {staffCan(s, "orders.refuse") && !o.misuseSuspected && (
            <form action={flagMisuse} className="flex gap-2">
              <input type="hidden" name="orderId" value={o.id} />
              <input name="reason" className="field" placeholder="Reason" aria-label="Reason for the misuse suspicion" />
              <button className="btn btn-ghost">Suspected misuse – hold the order</button>
            </form>
          )}
          {!o.delayNotifiedAt && ["freigegeben", "bezahlt", "verpackt"].includes(status) && (
            <form action={notifyDelay}>
              <input type="hidden" name="orderId" value={o.id} />
              <button className="btn btn-ghost">Notify of a delay</button>
            </form>
          )}
          {staffCan(s, "orders.ship") && status === "versendet" && (
            <form action={secondDeliveryAttempt}>
              <input type="hidden" name="orderId" value={o.id} />
              <button className="btn btn-ghost">Request a free second delivery attempt</button>
            </form>
          )}
        </div>
      </section>

      <section className="card p-4" aria-labelledby="hist">
        <h2 id="hist" className="mb-2 text-lg font-bold">
          History
        </h2>
        <ol className="space-y-1">
          {events.map((e) => (
            <li key={e.id}>
              {formatDateTime(e.at)}: {e.fromStatus ? statusLabel(e.fromStatus) : "–"} → {statusLabel(e.toStatus)} ({e.actorType})
              {e.noteEnc ? ` – ${decrypt(e.noteEnc)}` : ""}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
