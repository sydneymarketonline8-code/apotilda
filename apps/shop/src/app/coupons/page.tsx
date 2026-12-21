import type { Metadata } from "next";
import { formatPrice } from "@pharmacy/core";
import { SpecialPage } from "@/components/SpecialPage";
import { coupons } from "@/server/content";

export const metadata: Metadata = { title: "Coupons", alternates: { canonical: "/coupons" } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const list = await coupons();
  return (
    <>
      <section aria-labelledby="codes" className="container-page pt-4">
        <h2 id="codes" className="sr-only">
          Voucher codes
        </h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((c) => (
            <li key={c.code} className="card border-dashed p-4">
              <p className="text-lg font-bold">
                {c.kind === "percent" ? `${c.value} %` : formatPrice(c.value)} · Code <code className="rounded bg-canvas px-1">{c.code}</code>
              </p>
              <p>{c.description}</p>
            </li>
          ))}
        </ul>
      </section>
      <SpecialPage title="Products with a voucher" intro="Redeem a voucher in your basket." path="/coupons" scope={{ kind: "special", special: "coupons" }} scopeParam="special:coupons" searchParams={await searchParams} />
    </>
  );
}
