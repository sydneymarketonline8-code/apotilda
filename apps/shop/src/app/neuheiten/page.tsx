import type { Metadata } from "next";
import { SpecialPage } from "@/components/SpecialPage";

export const metadata: Metadata = { title: "New in", alternates: { canonical: "/neuheiten" } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <SpecialPage title="New in" intro="The latest additions to the range." path="/neuheiten" scope={{ kind: "special", special: "neuheiten" }} scopeParam="special:neuheiten" searchParams={await searchParams} />;
}
