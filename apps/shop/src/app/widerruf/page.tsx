import type { Metadata } from "next";
import { getConfig } from "@pharmacy/core";
import { Cfg, LawyerNote, TextPage } from "@/components/TextPage";

export const metadata: Metadata = { title: "Right of withdrawal", alternates: { canonical: "/widerruf" } };

export default function Page() {
  const c = getConfig();
  return (
    <TextPage title="Right of withdrawal">
      <LawyerNote />
      <h2>Your right of withdrawal</h2>
      <p>
        You have the right to withdraw from this contract within fourteen days without giving a reason. The withdrawal period is fourteen days from the day on which you, or a third party named by you who is not the carrier, took possession of the goods.
      </p>
      <p>
        To exercise it you must inform us (<Cfg value={c.COMPANY_NAME} />, <Cfg value={c.ADDRESS} />, e-mail: <Cfg value={c.EMAIL} />, phone: <Cfg value={c.PHONE} />) of your decision by a clear statement. The simplest way is the <a href="/vertrag-widerrufen">Withdraw from contract</a> button; you receive an acknowledgement with the date and time immediately.
      </p>
      <h2>When the right does not apply</h2>
      <p>
        There is no right of withdrawal for goods that are not suitable for return for reasons of health protection or hygiene once their seal has been removed after delivery, nor for goods that can perish quickly or whose use-by date would soon pass.
      </p>
      <h2>Consequences of withdrawal</h2>
      <p>
        If you withdraw from this contract we will refund all payments, including the standard delivery costs, without undue delay and within fourteen days at the latest. We use the same means of payment you used for the order. You bear the direct cost of returning the goods.
      </p>
      <h2>Model withdrawal form</h2>
      <p>
        To <Cfg value={c.COMPANY_NAME} />, <Cfg value={c.ADDRESS} />, <Cfg value={c.EMAIL} />: I/we hereby withdraw from the contract concluded by me/us for the purchase of the following goods (*) – ordered on (*)/received on (*) – name – address – date. (*) Delete as applicable.
      </p>
    </TextPage>
  );
}
