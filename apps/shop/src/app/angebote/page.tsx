import type { Metadata } from "next";
import { SpecialPage } from "@/components/SpecialPage";

export const metadata: Metadata = { title: "Offers", alternates: { canonical: "/angebote" } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <SpecialPage title="Offers" intro="Current price reductions from every category." path="/angebote" scope={{ kind: "special", special: "angebote" }} scopeParam="special:angebote" searchParams={await searchParams} />;
}
