import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpecialPage } from "@/components/SpecialPage";
import { getBrand } from "@/server/catalog";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const b = await getBrand((await params).slug);
  return b ? { title: b.name, description: b.description, alternates: { canonical: `/marken/${b.slug}` } } : {};
}

export default async function BrandPage({ params, searchParams }: Props) {
  const b = await getBrand((await params).slug);
  if (!b || b.slug === "demopharm") notFound();
  return <SpecialPage title={b.name} intro={b.description} path={`/marken/${b.slug}`} scope={{ kind: "brand", slug: b.slug }} scopeParam={`brand:${b.slug}`} searchParams={await searchParams} />;
}
