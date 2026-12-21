import type { Metadata } from "next";
import { SpecialPage } from "@/components/SpecialPage";

export const metadata: Metadata = { title: "Bundles", alternates: { canonical: "/sparsets" } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <SpecialPage title="Bundles" intro="Combinations and sets at a better price." path="/sparsets" scope={{ kind: "special", special: "sparsets" }} scopeParam="special:sparsets" searchParams={await searchParams} />;
}
