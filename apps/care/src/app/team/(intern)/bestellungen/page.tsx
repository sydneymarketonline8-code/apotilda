import { asc, inArray } from "drizzle-orm";
import { formatDateTime, statusLabel, type OrderState, type StaffRole } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { requireStaff } from "@/server/auth";
import { teamTransition } from "@/server/team-actions";

export const metadata = { title: "Orders & dispatch" };

/**
 * Every order that still needs someone to act. "eingereicht" and "rueckfrage" are on the
 * list because the pharmaceutical review queue that used to show them went with the review
 * itself (D41): without them an order with an open query could not be found again (D44).
 */
const OPEN: OrderState[] = ["eingereicht", "rueckfrage", "freigegeben", "bezahlt", "verpackt", "versendet"];

/** The one transition this list offers for a status, or null when it waits on someone else. */
function nextStep(status: OrderState): OrderState | null {
  switch (status) {
    case "eingereicht":
    case "rueckfrage":
      return "freigegeben";
    case "freigegeben":
      return null; // waits for the payment to be booked
    case "bezahlt":
      return "verpackt";
    case "verpackt":
      return "versendet";
    case "versendet":
      return "zugestellt";
    default:
      return null;
  }
}

export default async function Logistics() {
  const s = await requireStaff("orders.view");
  const d = await db();
  const orders = await d.select().from(schema.orders).where(inArray(schema.orders.status, OPEN)).orderBy(asc(schema.orders.createdAt));
  const items = orders.length ? await d.select().from(schema.orderItems).where(inArray(schema.orderItems.orderId, orders.map((o) => o.id))) : [];
  const roles = s.roles as StaffRole[];
  const role = roles.includes("LOGISTICS") ? "LOGISTICS" : roles.includes("PHARMACIST") ? "PHARMACIST" : roles.includes("PTA") ? "PTA" : roles[0]!;
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Orders and dispatch</h1>
      <p className="mb-4">Dispatch within two working days of confirmation. Chilled goods go by refrigerated delivery only, and never before a weekend or public holiday.</p>
      <ul className="space-y-4">
        {orders.map((o) => {
          const its = items.filter((i) => i.orderId === o.id);
          const cold = its.some((i) => i.flags.coldChain);
          const status = o.status as OrderState;
          const next = nextStep(status);
          return (
            <li key={o.id} className="card p-4" data-testid={`logistics-${o.ref}`}>
              <h2 className="font-bold">
                <a className="link" href={`/team/vorgang/${o.id}`}>
                  {o.ref}
                </a>{" "}
                – {statusLabel(status)} – {formatDateTime(o.createdAt)}
              </h2>
              <p>
                Temperature class: <strong>{cold ? "2–8 °C (refrigerated)" : "Ambient"}</strong> · Delivery method: {o.shippingMethod}
                {o.dispatchDeadline && <> · Dispatch by {formatDateTime(o.dispatchDeadline)}</>}
              </p>
              <fieldset className="mt-2">
                <legend className="font-bold">Picking list</legend>
                {its.map((i) => (
                  <label key={i.id} className="flex min-h-[44px] items-center gap-2">
                    <input type="checkbox" className="size-5" /> {i.quantity} × {i.name} ({i.packLabel}) – {i.productId}
                  </label>
                ))}
                <label className="flex min-h-[44px] items-center gap-2">
                  <input type="checkbox" className="size-5" /> Delivery note and invoice enclosed
                </label>
                {cold && (
                  <label className="flex min-h-[44px] items-center gap-2">
                    <input type="checkbox" className="size-5" /> Cool packs and temperature indicator enclosed
                  </label>
                )}
              </fieldset>
              {o.trackingNumber && (
                <p>
                  Tracking number: {o.trackingNumber} ({o.carrier}) – Insured value: {(o.insuredValueCents / 100).toFixed(2).replace(".", ",")} €
                </p>
              )}
              {next ? (
                <form action={teamTransition} className="mt-2">
                  <input type="hidden" name="orderId" value={o.id} />
                  <input type="hidden" name="to" value={next} />
                  <input type="hidden" name="role" value={role} />
                  <button className="btn btn-primary">
                  {next === "freigegeben" ? "Confirm order" : next === "verpackt" ? "Mark as packed" : next === "versendet" ? "Create label and dispatch" : "Mark as delivered"}
                </button>
                </form>
              ) : (
                <p className="mt-2">Waiting for payment.</p>
              )}
            </li>
          );
        })}
        {orders.length === 0 && <li>No open consignments.</li>}
      </ul>
    </div>
  );
}
