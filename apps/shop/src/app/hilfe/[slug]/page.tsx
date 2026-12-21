import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TextPage } from "@/components/TextPage";
import { helpPage } from "@/server/content";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await helpPage((await params).slug);
  return p ? { title: p.title, alternates: { canonical: `/hilfe/${p.slug}` } } : {};
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const p = await helpPage((await params).slug);
  if (!p) notFound();
  const ld = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: p.body.map((b) => ({ "@type": "Question", name: b.heading, acceptedAnswer: { "@type": "Answer", text: b.text } })) };
  return (
    <TextPage title={p.title} crumbs={[{ label: "Help", href: "/hilfe" }]}>
      {p.body.map((b) => (
        <section key={b.heading}>
          <h2>{b.heading}</h2>
          <p>{b.text}</p>
        </section>
      ))}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </TextPage>
  );
}
