import type { Metadata } from "next";
import { getConfig } from "@pharmacy/core";
import { Cfg, LawyerNote, TextPage } from "@/components/TextPage";

export const metadata: Metadata = { title: "Legal notice", alternates: { canonical: "/impressum" } };

/** Provider identification (§ 5 DDG). Missing values stay visibly marked. */
export default function Page() {
  const c = getConfig();
  return (
    <TextPage title="Legal notice">
      <LawyerNote />
      <h2>Provider</h2>
      <p>
        <Cfg value={c.COMPANY_NAME} />
        <br />
        Authorised representative: <Cfg value={c.MANAGING_DIRECTOR} />
        <br />
        <Cfg value={c.ADDRESS} />
      </p>
      <h2>Contact</h2>
      <p>
        Phone: <Cfg value={c.PHONE} /> ({c.HOTLINE_HOURS})
        <br />
        E-mail: <Cfg value={c.EMAIL} />
      </p>
      <h2>Register entry</h2>
      <p>
        Commercial register: <Cfg value={c.COMMERCIAL_REGISTER} />
      </p>
      <h2>VAT</h2>
      <p>
        VAT identification number: <Cfg value={c.VAT_ID} />
      </p>
      <h2>Consumer dispute resolution</h2>
      <p>We are neither willing nor obliged to take part in dispute resolution proceedings before a consumer arbitration board.</p>
    </TextPage>
  );
}
