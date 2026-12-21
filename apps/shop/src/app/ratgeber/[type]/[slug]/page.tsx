import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDate } from "@pharmacy/core";
import { Breadcrumbs, ProductGrid } from "@/components/product-bits";
import { decorate, getProductsByIds } from "@/server/catalog";
import { articleTypeLabel, getArticle, type ArticleType } from "@/server/content";

const isType = (t: string): t is ArticleType => t in articleTypeLabel;

export async function generateMetadata({ params }: { params: Promise<{ type: string; slug: string }> }): Promise<Metadata> {
  const { type, slug } = await params;
  if (!isType(type)) return {};
  const a = await getArticle(type, slug);
  if (!a) return {};
  // Drafts are never indexed.
  return { title: a.title, description: a.teaser, alternates: { canonical: `/ratgeber/${type}/${slug}` }, ...(a.status === "draft" ? { robots: { index: false, follow: false } } : {}) };
}

export default async function Page({ params }: { params: Promise<{ type: string; slug: string }> }) {
  const { type, slug } = await params;
  if (!isType(type)) notFound();
  const a = await getArticle(type, slug);
  if (!a) notFound();
  const related = a.relatedProductIds.length ? await decorate(await getProductsByIds(a.relatedProductIds)) : [];
  const draft = a.status === "draft";
  const ld = draft
    ? null
    : {
        "@context": "https://schema.org",
        "@type": "MedicalWebPage",
        headline: a.title,
        description: a.teaser,
        author: { "@type": "Person", name: a.author },
        reviewedBy: a.reviewer ? { "@type": "Person", name: a.reviewer, jobTitle: a.reviewerRole } : undefined,
        lastReviewed: a.reviewedAt?.toISOString().slice(0, 10),
      };
  return (
    <div className="container-page py-6">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Guides", href: "/ratgeber" }, { label: articleTypeLabel[type], href: `/ratgeber/${type}` }, { label: a.title }]} />
      <article className="prose-page mt-2">
        {draft && (
          <p className="todo" role="note" data-testid="draft-banner">
            Draft – not yet approved. This text is unpublished and is not indexed by search engines.
          </p>
        )}
        <h1>{a.title}</h1>
        <p className="lead">{a.teaser}</p>
        <dl className="card my-4 grid gap-1 p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="inline font-bold">Autor/in: </dt>
            <dd className="inline">{a.author}</dd>
          </div>
          <div>
            <dt className="inline font-bold">Reviewed by: </dt>
            <dd className="inline">{a.reviewer ? `${a.reviewer} (${a.reviewerRole})` : "not yet reviewed"}</dd>
          </div>
          <div>
            <dt className="inline font-bold">Last reviewed: </dt>
            <dd className="inline">{a.reviewedAt ? formatDate(a.reviewedAt) : "–"}</dd>
          </div>
          <div>
            <dt className="inline font-bold">Next review: </dt>
            <dd className="inline">{a.nextReviewAt ? formatDate(a.nextReviewAt) : "–"}</dd>
          </div>
        </dl>
        {a.body.map((b) => (
          <section key={b.heading}>
            <h2>{b.heading}</h2>
            <p>{b.text}</p>
          </section>
        ))}
        {a.sources.length > 0 && (
          <section>
            <h2>Sources</h2>
            <ol>
              {a.sources.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </section>
        )}
      </article>
      {related.length > 0 && (
        <section className="mt-8" aria-labelledby="related">
          <h2 id="related" className="text-xl font-bold">
            Matching products <span className="badge ml-2">Editors’ pick</span>
          </h2>
          <div className="mt-3">
            <ProductGrid items={related} headingLevel={3} />
          </div>
        </section>
      )}
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}
    </div>
  );
}
