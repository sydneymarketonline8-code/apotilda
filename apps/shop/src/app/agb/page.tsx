import type { Metadata } from "next";
import { formatPrice, getConfig } from "@pharmacy/core";
import { Cfg, LawyerNote, TextPage } from "@/components/TextPage";

export const metadata: Metadata = { title: "Terms and conditions", alternates: { canonical: "/agb" } };

export default function Page() {
  const c = getConfig();
  return (
    <TextPage title="Terms and conditions">
      <LawyerNote />
      <h2>1. Scope and contracting party</h2>
      <p>
        These terms apply to every order placed with <Cfg value={c.COMPANY_NAME} />, <Cfg value={c.ADDRESS} />. We deliver to consumers with a delivery address in Germany only.
      </p>
      <h2>2. How a contract is formed</h2>
      <p>
        Showing a product is not a binding offer. By clicking “Order with obligation to pay” you make a binding offer; the contract comes into effect with our dispatch confirmation. We may refuse an order, in particular where misuse is suspected.
      </p>
      <h2>3. Prices and delivery costs</h2>
      <p>
        All prices include statutory VAT. Delivery costs {formatPrice(Math.round(c.SHIPPING_FEE * 100))}; from an order value of {formatPrice(Math.round(c.FREE_SHIPPING_FROM * 100))} we deliver free of charge (chilled items from {formatPrice(Math.round(c.FREE_SHIPPING_FROM_COLD * 100))}). See <a href="/versand-zahlung">Delivery and payment</a> for details.
      </p>
      <h2>4. Payment</h2>
      <p>
        You choose how to pay during checkout. See <a href="/versand-zahlung">Delivery and payment</a> for details.
      </p>
      <h2>5. Delivery</h2>
      <p>
        We dispatch within two working days of confirming your order. If that is not possible we will tell you, and you may cancel free of charge. A second delivery attempt is free.
      </p>
      <h2>6. Right of withdrawal</h2>
      <p>
        The <a href="/widerruf">withdrawal policy</a> applies. You can withdraw from the contract at any time, without signing in, using the <a href="/vertrag-widerrufen">Withdraw from contract</a> button.
      </p>
      <h2>7. Warranty</h2>
      <p>The statutory rights in respect of defects apply.</p>
    </TextPage>
  );
}
