import type { Metadata } from "next";
import { formatPrice, getConfig, isWhatsAppCheckout, orderStateLabel, type OrderState } from "@pharmacy/core";
import { WhatsAppConfirm } from "@/components/WhatsAppConfirm";
import { currentCustomer } from "@/server/auth";
import { getOrderByRefForCustomer, getOrderForGuest } from "@/server/orders";

export const metadata: Metadata = { title: "Order received" };

export default async function Confirmation({ searchParams }: { searchParams: Promise<{ ref?: string; t?: string }> }) {
  const { ref, t } = await searchParams;
  const customer = await currentCustomer();
  // Guests identify their order with the token from checkout, customers through their session.
  const found = ref && t ? await getOrderForGuest(ref, t) : ref && customer ? await getOrderByRefForCustomer(ref, customer.id) : null;
  const whatsapp = isWhatsAppCheckout(getConfig());

  return (
    <div className="container-page max-w-2xl py-8">
      <h1 className="mb-2 text-2xl font-bold">Thank you for your order</h1>
      <p className="mb-4 text-lg">
        Bestellnummer: <strong data-testid="order-ref">{ref}</strong>
      </p>

      {found && (
        <div className="mb-4">
          <WhatsAppConfirm order={found.order} items={found.items} email={customer?.email ?? null} />
        </div>
      )}
      {!found && whatsapp && (
        <p className="card mb-4 p-4">
          Open the order in{" "}
          <a className="link" href="/konto/bestellungen">
            your customer account
          </a>
          , to send the order details by WhatsApp. Your order becomes binding only once we have received that message.
        </p>
      )}

      {found ? (
        <div className="card p-4">
          <p>Status: {orderStateLabel[found.order.status as OrderState]}</p>
          <ul className="my-2 list-disc pl-5">
            {found.items.map((i) => (
              <li key={i.id}>
                {i.quantity} × {i.name}, {i.packLabel} – {formatPrice(i.unitPriceCents * i.quantity)}
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t border-line pt-2">
            <dt>Subtotal</dt>
            <dd>{formatPrice(found.order.subtotalCents)}</dd>
            {found.order.discountCents > 0 && (
              <>
                <dt>Discount</dt>
                <dd>−{formatPrice(found.order.discountCents)}</dd>
              </>
            )}
            <dt>Delivery</dt>
            <dd>{found.order.shippingCents === 0 ? "free" : formatPrice(found.order.shippingCents)}</dd>
            <dt className="font-bold">Total</dt>
            <dd className="font-bold">{formatPrice(found.order.totalCents)}</dd>
          </dl>
          <p className="mt-2">
            Delivery to: {found.order.shippingAddress.name},{" "}
            {found.order.shippingAddress.packstation ? `Packstation ${found.order.shippingAddress.packstation}` : found.order.shippingAddress.street}, {found.order.shippingAddress.zip}{" "}
            {found.order.shippingAddress.city}
          </p>
          {!customer && <p className="hint mt-2">Save this page to check your order status without an account.</p>}
        </div>
      ) : customer ? (
        <a className="btn btn-primary" href="/konto/bestellungen">
          To my orders
        </a>
      ) : null}
      <p className="mt-4">We have sent you a confirmation by e-mail.</p>
    </div>
  );
}
