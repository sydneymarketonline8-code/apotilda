import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/product-bits";
import { articleTypeLabel, listArticles, type ArticleType } from "@/server/content";

export const metadata: Metadata = { title: "Guides", alternates: { canonical: "/ratgeber" } };

const TYPE_INTRO: Record<ArticleType, string> = {
  ratgeber: "Notes on ordering, delivery and choosing products.",
  magazin: "Tips and background on the things we sell.",
};

export default async function Page() {
  const all = await listArticles();
  return (
    <div className="container-page py-6">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Guides" }]} />
      <h1 className="mt-2 text-3xl font-bold">Guides</h1>
      <p className="mt-2 max-w-2xl">Every article is reviewed by our editors before publication.</p>
      <ul className="mt-6 grid gap-4 md:grid-cols-2">
        {(Object.keys(articleTypeLabel) as ArticleType[]).map((t) => (
          <li key={t} className="card p-5">
            <h2 className="text-xl font-bold">
              <a href={`/ratgeber/${t}`} className="link">
                {articleTypeLabel[t]}
              </a>
            </h2>
            <p className="mt-1">{TYPE_INTRO[t]}</p>
            <p className="mt-1 text-sm text-ink-muted">{all.filter((a) => a.type === t).length} articles</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
