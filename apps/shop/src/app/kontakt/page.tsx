import type { Metadata } from "next";
import { getConfig } from "@pharmacy/core";
import { Cfg, TextPage } from "@/components/TextPage";

export const metadata: Metadata = { title: "Contact", alternates: { canonical: "/kontakt" } };

export default function Page() {
  const c = getConfig();
  return (
    <TextPage title="Contact" intro={<p>We are here for you in person: {c.HOTLINE_HOURS}.</p>}>
      <h2>Phone</h2>
      <p>
        <Cfg value={c.PHONE} /> – orders, delivery and questions about articles
      </p>
      <h2>E-mail</h2>
      <p>
        <Cfg value={c.EMAIL} />. For questions about an order, use the message function in your <a href="/konto/nachrichten">customer account</a>.
      </p>
      <h2>Address</h2>
      <p>
        <Cfg value={c.COMPANY_NAME} />
        <br />
        <Cfg value={c.ADDRESS} />
      </p>
      <h2>Frequently asked questions</h2>
      <p>
        Answers about ordering, delivery and your account are in <a href="/hilfe">Help</a>. To withdraw from a contract, use <a href="/vertrag-widerrufen">Withdraw from contract</a>.
      </p>
    </TextPage>
  );
}
