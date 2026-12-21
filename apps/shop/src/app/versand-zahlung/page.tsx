import type { Metadata } from "next";
import { formatPrice, getConfig, paymentMethodLabel, paymentMethods, shippingMethods } from "@pharmacy/core";
import { TextPage } from "@/components/TextPage";

export const metadata: Metadata = { title: "Delivery and payment", alternates: { canonical: "/versand-zahlung" } };

export default function Page() {
  const c = getConfig();
  const methods = shippingMethods(c);
  return (
    <TextPage title="Delivery and payment">
      <h2>Delivery options</h2>
      <ul>
        {methods.map((m) => (
          <li key={m.id}>
            <strong>{m.label}</strong>: {formatPrice(m.feeCents)} – {m.description}
          </li>
        ))}
      </ul>
      <p>
        Free delivery from an order value of {formatPrice(Math.round(c.FREE_SHIPPING_FROM * 100))} (standard delivery), chilled items from {formatPrice(Math.round(c.FREE_SHIPPING_FROM_COLD * 100))}. Chilled items cannot be delivered to a parcel locker and are not dispatched before a weekend or public holiday.
      </p>
      <h2>Delivery time</h2>
      <p>We dispatch within two working days of confirming your order. If that is not possible we will tell you, and you may cancel free of charge. A second delivery attempt is free.</p>
      <h2>Payment methods</h2>
      <ul>
        {paymentMethods.map((p) => (
          <li key={p}>{paymentMethodLabel[p]}</li>
        ))}
      </ul>
    </TextPage>
  );
}
