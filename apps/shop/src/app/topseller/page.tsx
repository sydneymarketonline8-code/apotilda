import type { Metadata } from "next";
import { SpecialPage } from "@/components/SpecialPage";

export const metadata: Metadata = { title: "Best sellers", alternates: { canonical: "/topseller" } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <SpecialPage title="Best sellers" intro="The most-bought products in our range." path="/topseller" scope={{ kind: "special", special: "topseller" }} scopeParam="special:topseller" searchParams={await searchParams} />;
}
