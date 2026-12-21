import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/product-bits";
import { articleTypeLabel, listArticles, type ArticleType } from "@/server/content";

const isType = (t: string): t is ArticleType => t in articleTypeLabel;

export async function generateMetadata({ params }: { params: Promise<{ type: string }> }): Promise<Metadata> {
  const { type } = await params;
  return isType(type) ? { title: articleTypeLabel[type], alternates: { canonical: `/ratgeber/${type}` } } : {};
}

export default async function Page({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (!isType(type)) notFound();
  const list = await listArticles(type);
  const letters = [...new Set(list.map((a) => a.title[0]!.toUpperCase()))].sort((a, b) => a.localeCompare(b, "de"));
  return (
    <div className="container-page py-6">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Guides", href: "/ratgeber" }, { label: articleTypeLabel[type] }]} />
      <h1 className="mt-2 text-3xl font-bold">{articleTypeLabel[type]}</h1>
      {letters.length > 1 && (
        <nav aria-label="Letters" className="mt-4 flex flex-wrap gap-2">
          {letters.map((l) => (
            <a key={l} href={`#buchstabe-${l}`} className="btn btn-ghost min-w-[44px]">
              {l}
            </a>
          ))}
        </nav>
      )}
      {letters.map((l) => (
        <section key={l} id={`buchstabe-${l}`} className="mt-6">
          <h2 className="text-xl font-bold">{l}</h2>
          <ul className="mt-2 grid gap-3 md:grid-cols-2">
            {list
              .filter((a) => a.title[0]!.toUpperCase() === l)
              .map((a) => (
                <li key={a.slug} className="card p-4">
                  <a href={`/ratgeber/${type}/${a.slug}`} className="link font-bold">
                    {a.title}
                  </a>
                  {a.status === "draft" && <span className="badge ml-2">Draft – not yet approved</span>}
                  <p className="mt-1">{a.teaser}</p>
                </li>
              ))}
          </ul>
        </section>
      ))}
      {list.length === 0 && <p className="mt-4">No reviewed articles have been published in this section yet.</p>}
    </div>
  );
}
