import type { Metadata } from "next";
import { getConfig } from "@pharmacy/core";
import { Cfg, LawyerNote, TextPage } from "@/components/TextPage";

export const metadata: Metadata = { title: "Disposal information", alternates: { canonical: "/batterie-entsorgung" } };

export default function Page() {
  const c = getConfig();
  return (
    <TextPage title="Disposing of batteries and electrical equipment">
      <LawyerNote />
      <h2>Batteries (German Battery Act)</h2>
      <p>Batteries and rechargeable cells must not go in household waste. You are required by law to return them. You can hand in used batteries free of charge at municipal collection points, in shops, or with us:</p>
      <p>
        <Cfg value={c.COMPANY_NAME} />, <Cfg value={c.ADDRESS} />
      </p>
      <p>The crossed-out wheeled bin symbol means batteries must not be disposed of in household waste. Chemical symbols beneath it: Pb (lead), Cd (cadmium), Hg (mercury).</p>
      <h2>Electrical equipment (German ElektroG)</h2>
      <p>Please dispose of electrical equipment separately from household waste at a municipal collection point. Remove any batteries first and delete any personal data stored on the device.</p>
      <h2>Other used products</h2>
      <p>Your local authority can tell you how to dispose of other used products where you live.</p>
    </TextPage>
  );
}
