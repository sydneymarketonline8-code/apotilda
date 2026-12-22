import type { Metadata } from "next";
import Link from "@pharmacy/ui/ZoneLink";
import { notFound, permanentRedirect } from "next/navigation";
import { addWorkingDays, brandName, formatDate, formatPrice, formatUnitPrice, getConfig, PRODUCT_ID_PATTERN } from "@pharmacy/core";
import { AddToCartButton } from "@/components/AddToCart";
import { Availability, Breadcrumbs, PackIllustration, PriceLines, ProductGrid, Stars } from "@/components/product-bits";
import { catalogImagePath } from "@pharmacy/core/product-csv";
import { ProductGallery } from "@/components/ProductGallery";
import { getBoughtTogether, getProduct, productHref } from "@/server/catalog";

type Props = { params: Promise<{ slug: string; pzn: string }> };

async function load(pzn: string) {
  if (!PRODUCT_ID_PATTERN.test(pzn)) return null;
  const r = await getProduct(pzn);
  if (!r) return null;
  return r;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { pzn } = await params;
  const r = await load(pzn);
  if (!r) return {};
  const p = r.product;
  const primary = r.family[0]!;
  return {
    title: `${p.name}, ${p.packLabel}`,
    description: p.description.slice(0, 155),
    // Pack sizes are canonicalised to the family's first size.
    alternates: { canonical: productHref(primary) },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug, pzn } = await params;
  const r = await load(pzn);
  if (!r) notFound();
  const p = r.product;
  if (slug !== p.slug) permanentRedirect(productHref(p));
  const cfg = getConfig();
  const together = await getBoughtTogether(p);
  const deliveryBy = addWorkingDays(new Date(), p.flags.coldChain ? 1 : 2);

  const crumbs = [{ label: "Home", href: `${cfg.SHOP_URL}/` }];
  if (r.parentCategory) crumbs.push({ label: r.parentCategory.name, href: `/${r.parentCategory.slug}` });
  if (r.category) crumbs.push({ label: r.category.name, href: `/${r.category.slug}` });
  crumbs.push({ label: p.name, href: productHref(p) });

  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${p.name}, ${p.packLabel}`,
    sku: p.id,
    brand: { "@type": "Brand", name: p.brandName },
    manufacturer: { "@type": "Organization", name: p.manufacturer },
    description: p.description,
    offers: { "@type": "Offer", price: (p.priceCents / 100).toFixed(2), priceCurrency: "EUR", availability: p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", url: productHref(p) },
    ...(p.rating && p.rating.count > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating.avg.toFixed(1), reviewCount: p.rating.count } } : {}),
  };

  const photos = [p.imageUrl, ...(p.extraImageUrls ?? [])].filter((u): u is string => !!u);

  const sections = [
    ["uebersicht", "Product overview"],
    ["anwendung", "Use"],
    ["informationen", "Product information"],
    ["fragen", "Questions & answers"],
    ["bewertungen", "Reviews"],
  ] as const;

  return (
    <div className="container-page pb-10">
      <Breadcrumbs items={crumbs} />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr_22rem]">
        <figure className="card p-4">
          {/* One photo keeps the plain image it always had; a second one turns it into a gallery (D55). */}
          {photos.length > 1 ? (
            <ProductGallery images={photos.map(catalogImagePath)} alt={`${p.name} – product image`} size={360} fallback={<PackIllustration p={{ ...p, imageUrl: null }} size={360} />} />
          ) : (
            <PackIllustration p={p} size={360} />
          )}
          <figcaption className="mt-2 text-center text-sm text-ink-muted">Illustration may differ</figcaption>
        </figure>

        <div>
          <h1 className="text-2xl font-bold leading-tight md:text-3xl">
            {p.name}, {p.packLabel}
          </h1>
          <p className="mt-1">
            Brand:{" "}
            <Link href={`/marken/${p.brandSlug}`} className="link">
              {p.brandName}
            </Link>{" "}
            · Manufacturer: {p.manufacturer}
          </p>
          <p className="text-ink-muted">
            Article number: {p.id} <span className="badge badge-mock ml-1">demo id</span>
          </p>
          {p.rating && p.rating.count > 0 ? <Stars avg={p.rating.avg} count={p.rating.count} /> : <p className="text-sm text-ink-muted">No reviews yet</p>}

          {r.family.length > 1 && (
            <fieldset className="mt-4">
              <legend className="mb-2 font-bold">Pack size</legend>
              <ul className="grid gap-2 sm:grid-cols-2">
                {r.family.map((f) => (
                  <li key={f.id}>
                    <Link href={productHref(f)} aria-current={f.id === p.id ? "true" : undefined} className={`card flex min-h-[56px] items-center justify-between gap-2 p-3 ${f.id === p.id ? "border-2 border-primary-700" : "hover:border-primary-600"}`}>
                      <span className="font-bold">{f.packLabel}</span>
                      <span className="text-right">
                        <span className="block font-bold">{formatPrice(f.priceCents)}</span>
                        <span className="block text-sm text-ink-muted">{formatUnitPrice(f.priceCents, f.packAmount, f.packUnit)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}

          <nav aria-label="Sections" className="mt-6 border-y border-line">
            <ul className="flex flex-wrap">
              {sections.map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`} className="inline-flex min-h-[44px] items-center px-3 hover:underline">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <aside aria-label="Buy" className="card h-fit p-4 lg:sticky lg:top-4">
          <PriceLines p={p} large />
          <p className="text-sm text-ink-muted">
            incl. VAT, plus{" "}
            <Link href="/versand-zahlung" className="link">
              Delivery
            </Link>
          </p>
          <div className="mt-3">
            <Availability p={p} />
            {p.stock > 0 && <p className="text-sm">Estimated delivery by {formatDate(deliveryBy)}</p>}
          </div>
          <div className="mt-3">
            <AddToCartButton id={p.id} max={p.maxOrderQuantity} disabled={p.stock <= 0} />
            <p className="hint">At most {p.maxOrderQuantity} packs per order.</p>
          </div>
        </aside>
      </div>

      <div className="mt-8 max-w-4xl space-y-8">
        <section id="uebersicht" aria-labelledby="h-uebersicht" className="scroll-mt-4">
          <h2 id="h-uebersicht" className="mb-2 text-xl font-bold">
            Product overview
          </h2>
          <p>{p.description}</p>
          {p.properties.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2">
              {p.properties.map((x) => (
                <li key={x} className="badge badge-neutral">
                  {x}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section id="anwendung" aria-labelledby="h-anwendung" className="scroll-mt-4">
          <h2 id="h-anwendung" className="mb-2 text-xl font-bold">
            Use
          </h2>
          <p>{p.application || "Please follow the information on the packaging."}</p>
        </section>
        <section id="informationen" aria-labelledby="h-info" className="scroll-mt-4">
          <h2 id="h-info" className="mb-2 text-xl font-bold">
            Product information
          </h2>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[12rem_1fr]">
            <dt className="font-bold">Pack size</dt>
            <dd>{p.packLabel}</dd>
            <dt className="font-bold">Article number</dt>
            <dd>{p.id}</dd>
          </dl>
        </section>

        {together.length > 0 && (
          <section aria-labelledby="h-together">
            <h2 id="h-together" className="mb-3 text-xl font-bold">
              Frequently bought together
            </h2>
            <ProductGrid items={together} />
          </section>
        )}

        <section id="fragen" aria-labelledby="h-fragen" className="scroll-mt-4">
          <h2 id="h-fragen" className="mb-2 text-xl font-bold">
            Questions & answers
          </h2>
          {r.questions.length === 0 ? (
            <p>No questions have been asked about this product yet. Our customer service answers them, and each answer is checked before it is published.</p>
          ) : (
            <ul className="space-y-3">
              {r.questions.map((q) => (
                <li key={q.id} className="card p-4">
                  <p className="font-bold">{q.question}</p>
                  <p>{q.answer}</p>
                </li>
              ))}
            </ul>
          )}
          <Link href="/kontakt" className="btn btn-secondary mt-3">
            Ask a question about this article
          </Link>
        </section>

        <section id="bewertungen" aria-labelledby="h-bew" className="scroll-mt-4">
          <h2 id="h-bew" className="mb-2 text-xl font-bold">
            Reviews
          </h2>
          {r.reviews.length === 0 ? (
            <p>There are no reviews for this product yet. Reviews come only from customers, are moderated before publication and are marked “verified purchase” when an order exists.</p>
          ) : (
            <ul className="space-y-3">
              {r.reviews.map((rv) => (
                <li key={rv.id} className="card p-4">
                  <Stars avg={rv.rating} count={1} />
                  <p className="font-bold">{rv.title}</p>
                  <p>{rv.text}</p>
                  <p className="text-sm text-ink-muted">
                    {rv.authorDisplay} · {formatDate(rv.createdAt)} · {rv.verifiedPurchase ? "Verified purchase" : "Purchase not verified"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <p className="sr-only">{brandName(cfg)}</p>
    </div>
  );
}
