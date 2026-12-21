import { brandName, buildWhatsAppOrderMessage, getConfig, isWhatsAppCheckout, shippingMethods, whatsAppLink, WHATSAPP_PENDING_NOTICE, type ShippingMethodId } from "@pharmacy/core";

interface OrderLike {
  ref: string;
  shippingAddress: { name: string; street: string; zip: string; city: string; country: string; packstation?: string; postNumber?: string };
  shippingMethod: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  phone: string | null;
  guestEmail: string | null;
  status: string;
}

interface ItemLike {
  name: string;
  packLabel: string;
  quantity: number;
  unitPriceCents: number;
}

/**
 * Hand-off to WhatsApp (D32). The message is built on the server from the stored
 * order, so it always matches what the pharmacy sees. The link is a plain
 * navigation to wa.me — no script, no third-party code on the page.
 *
 * Shown on the confirmation screen and again in the customer's order view, so a
 * message that was never sent can be sent later.
 */
export function WhatsAppConfirm({ order, items, email, heading = "Last step: confirm your order by WhatsApp" }: { order: OrderLike; items: ItemLike[]; email?: string | null; heading?: string }) {
  const cfg = getConfig();
  if (!isWhatsAppCheckout(cfg)) return null;
  const method = shippingMethods(cfg).find((m) => m.id === (order.shippingMethod as ShippingMethodId));
  const message = buildWhatsAppOrderMessage({
    brand: brandName(cfg),
    ref: order.ref,
    customerName: order.shippingAddress.name,
    items: items.map((i) => ({ name: i.name, packLabel: i.packLabel, quantity: i.quantity, unitPriceCents: i.unitPriceCents })),
    subtotalCents: order.subtotalCents,
    discountCents: order.discountCents,
    shippingCents: order.shippingCents,
    totalCents: order.totalCents,
    delivery: order.shippingAddress,
    shippingMethodLabel: method?.label ?? order.shippingMethod,
    phone: order.phone,
    email: email ?? order.guestEmail,
  });
  const link = whatsAppLink(cfg.WHATSAPP_NUMBER, message);

  return (
    <section aria-labelledby="wa-h" className="card border-primary-600 p-4">
      <h2 id="wa-h" className="mb-2 text-xl font-bold">
        {heading}
      </h2>
      <p role="status" className="mb-3 rounded border border-warn bg-warn-bg p-3 font-bold text-warn">
        {WHATSAPP_PENDING_NOTICE}
      </p>
      {link ? (
        <>
          <p className="mb-3">The message is already filled in – all you have to do is send it in WhatsApp.</p>
          <a href={link} target="_blank" rel="noopener noreferrer" className="btn btn-cta w-full sm:w-auto" data-testid="whatsapp-link">
            Send order via WhatsApp
          </a>
          <details className="mt-4">
            <summary className="link cursor-pointer">Show the message text (to copy)</summary>
            <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded border border-line bg-canvas p-3 text-sm">{message}</pre>
            <p className="hint mt-1">If WhatsApp does not open: copy the text and send it to {cfg.WHATSAPP_NUMBER}.</p>
          </details>
        </>
      ) : (
        <p role="alert" className="rounded border border-danger bg-danger-bg p-3 text-danger">
          No valid WhatsApp number is configured for this shop yet (WHATSAPP_NUMBER). Please call us so that we can confirm your order.
        </p>
      )}
    </section>
  );
}
