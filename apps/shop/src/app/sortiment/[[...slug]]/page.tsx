import { CategoryPage, categoryMetadata } from "@/components/CategoryPage";

type Props = { params: Promise<{ slug?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const slugOf = (s?: string[]) => ["sortiment", ...(s ?? [])].join("/");

export async function generateMetadata({ params, searchParams }: Props) {
  return categoryMetadata(slugOf((await params).slug), await searchParams);
}

export default async function Page({ params, searchParams }: Props) {
  return <CategoryPage slug={slugOf((await params).slug)} searchParams={await searchParams} />;
}
