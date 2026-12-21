import type { Metadata } from "next";
import { SpecialPage } from "@/components/SpecialPage";

export const metadata: Metadata = { title: "Stark reduziert", alternates: { canonical: "/angebote/stark-reduziert" } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <SpecialPage title="Heavily reduced" intro="Products at least 20% below the reference price." path="/angebote/stark-reduziert" scope={{ kind: "special", special: "stark-reduziert" }} scopeParam="special:stark-reduziert" searchParams={await searchParams} />;
}
