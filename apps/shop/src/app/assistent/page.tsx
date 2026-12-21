import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/product-bits";
import { Assistant } from "@/components/Assistant";

export const metadata: Metadata = { title: "Assistant", alternates: { canonical: "/assistent" } };

export default function Page() {
  return (
    <div className="container-page py-6">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Assistant" }]} />
      <h1 className="mt-2 text-3xl font-bold">Automated assistant</h1>
      <div className="card mt-3 max-w-2xl border-primary-300 p-4" role="note">
        <p className="font-bold">You are talking to an automated system, not to a person.</p>
        <p>
          The assistant answers only from the content of this website (help pages and guides) and names its source. In this version it works from rules, without an AI language model. Your questions are not stored.
        </p>
        <p className="mt-2">
          Prefer to talk to someone? <a className="link" href="/kontakt">Customer service</a>
        </p>
      </div>
      <Assistant />
    </div>
  );
}
