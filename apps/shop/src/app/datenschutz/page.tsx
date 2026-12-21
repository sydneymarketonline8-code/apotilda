import type { Metadata } from "next";
import { getConfig } from "@pharmacy/core";
import { ConsentSettingsLink } from "@pharmacy/ui/Consent";
import { Cfg, LawyerNote, TextPage } from "@/components/TextPage";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: "/datenschutz" } };

export default function Page() {
  const c = getConfig();
  return (
    <TextPage title="Privacy policy">
      <LawyerNote />
      <h2>Controller</h2>
      <p>
        <Cfg value={c.COMPANY_NAME} />, <Cfg value={c.ADDRESS} />, <Cfg value={c.EMAIL} />. Data protection officer: <Cfg value={c.DATA_PROTECTION_OFFICER} />.
      </p>
      <h2>Account and order data</h2>
      <p>
        We process your account, address and order data, and any messages to our customer service, in order to fulfil your order and look after you (Article 6(1)(b) GDPR). They are stored encrypted in a system separate from the catalogue, are seen only by authorised staff, and every access is logged. Order contents never appear in address lines, e-mails, push notifications or analytics tools.
      </p>
      <h2>Cookies and audience measurement</h2>
      <p>
        Without your consent we set only cookies that are technically necessary (basket, sign-in, your cookie choice). An anonymous, cookieless page-view count runs outside the protected areas only. Third-party marketing services load only after your consent, and never on pages that carry personal data (account, checkout), nor in the catalogue or the guides.
      </p>
      <p>
        <ConsentSettingsLink />
      </p>
      <h2>Search</h2>
      <p>Search terms are not stored permanently. Server logs contain no search parameters.</p>
      <h2>Your rights</h2>
      <p>
        You have the right of access, rectification, erasure, restriction of processing, data portability and objection, as well as the right to lodge a complaint with a supervisory authority. In your customer account you can export your data and request its deletion. Statutory retention obligations, for example under commercial and tax law, remain unaffected.
      </p>
      <h2>Retention</h2>
      <p>We delete data as soon as it is no longer needed for its purpose and no statutory retention period applies.</p>
    </TextPage>
  );
}
