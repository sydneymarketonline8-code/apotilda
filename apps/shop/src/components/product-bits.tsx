import Link from "@pharmacy/ui/ZoneLink";
import { formatPrice, formatUnitPrice, percentOff } from "@pharmacy/core";
import { catalogImagePath } from "@pharmacy/core/product-csv";
import { Icon } from "@pharmacy/ui/Icon";
import { productHref, type ProductRow, type ProductView } from "@/server/catalog";
import { AddToCartButton } from "./AddToCart";
import { RemoteProductImage } from "./ProductImage";

/**
 * Product photo when the catalogue has one, otherwise a neutral drawn package.
 * Imported photos live on a supplier CDN, but the browser never contacts it: the
 * src points at our own image proxy (D36), which refuses hosts outside
 * IMAGE_CDN_HOSTS. Anything that does not load falls back to the drawn package.
 */
export function PackIllustration({ p, size = 160 }: { p: Pick<ProductRow, "categorySlug" | "name"> & { imageUrl?: string | null }; size?: number }) {
  if (p.imageUrl) {
    return <RemoteProductImage src={catalogImagePath(p.imageUrl)} alt={`${p.name} – product image`} size={size} fallback={<DrawnPack p={p} size={size} />} />;
  }
  return <DrawnPack p={p} size={size} />;
}

/** Neutral package illustration, also the placeholder for a missing photo. */
function DrawnPack({ p, size }: { p: Pick<ProductRow, "categorySlug" | "name">; size: number }) {
  const tint = "#e8ecf7";
  const band = "#3a4aa8";
  // Shape is a hint only: the dosage form went with the medicine attributes (D40), so the
  // placeholder now varies by category and name instead.
  const f = `${p.categorySlug} ${p.name}`.toLowerCase();
  const tube = /creme|cream|salbe|ointment|lotion|serum|fluid|shampoo|pflege|care|gel/.test(f);
  const bottle = /spray|tropfen|drops|flasche|bottle|lösung|solution|pulver|powder|getränk|drink|liquid/.test(f);
  return (
    <svg viewBox="0 0 160 160" width={size} height={size} role="img" aria-label="Illustration may differ" className="h-auto w-full max-w-[var(--s)]" style={{ ["--s" as string]: `${size}px` }}>
      <rect width="160" height="160" fill="#fff" />
      {tube ? (
        <g>
          <path d="M45 30h70l-8 100H53z" fill={tint} stroke="#9aa3b2" />
          <rect x="62" y="130" width="36" height="14" rx="2" fill="#9aa3b2" />
          <rect x="49" y="60" width="62" height="12" fill={band} />
        </g>
      ) : bottle ? (
        <g>
          <rect x="68" y="18" width="24" height="18" rx="3" fill="#9aa3b2" />
          <rect x="52" y="36" width="56" height="106" rx="10" fill={tint} stroke="#9aa3b2" />
          <rect x="52" y="72" width="56" height="14" fill={band} />
        </g>
      ) : (
        <g>
          <rect x="26" y="40" width="108" height="80" rx="4" fill={tint} stroke="#9aa3b2" />
          <path d="M26 40l14-12h108l-14 12M134 40l14-12v80l-14 12" fill="#f5f6f8" stroke="#9aa3b2" />
          <rect x="26" y="64" width="108" height="12" fill={band} />
        </g>
      )}
    </svg>
  );
}

export function Stars({ avg, count }: { avg: number; count: number }) {
  const full = Math.round(avg);
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <span aria-hidden="true" className="text-accent-600">
        {"★".repeat(full)}
        <span className="text-line-strong">{"★".repeat(5 - full)}</span>
      </span>
      <span>
        {avg.toLocaleString("en-GB", { maximumFractionDigits: 1 })} of 5 ({count} {count === 1 ? "review" : "reviews"})
      </span>
    </span>
  );
}

export function PriceLines({ p, large = false }: { p: ProductView | ProductRow; large?: boolean }) {
  const hasRef = p.referencePriceCents && p.referencePriceCents > p.priceCents;
  const pct = hasRef ? percentOff(p.priceCents, p.referencePriceCents!) : 0;
  const lowest = "lowest30DaysCents" in p ? p.lowest30DaysCents : null;
  return (
    <div>
      {hasRef && (
        <p className="text-sm text-ink-muted">
          <span className="sr-only">Instead of </span>
          <s>{formatPrice(p.referencePriceCents!)}</s>{" "}
          <abbr title="Manufacturer’s recommended retail price">RRP</abbr>
          <sup>
            <a href="#fn-1">
              <span className="sr-only">Footnote </span>1
            </a>
          </sup>
        </p>
      )}
      <p className={`${large ? "text-3xl" : "text-xl"} font-bold ${hasRef ? "text-accent-700" : ""}`}>
        {formatPrice(p.priceCents)}
        {pct > 0 && <span className="badge badge-discount ml-2 align-middle text-sm">−{pct}&nbsp;%</span>}
      </p>
      <p className="text-sm text-ink-muted">{formatUnitPrice(p.priceCents, p.packAmount, p.packUnit)}</p>
      {lowest !== null && lowest !== undefined && <p className="text-sm text-ink-muted">Lowest price in the last 30 days: {formatPrice(lowest)}</p>}
    </div>
  );
}

export function Availability({ p }: { p: Pick<ProductRow, "stock" | "flags"> }) {
  if (p.stock <= 0) return <p className="text-sm text-danger">Currently out of stock</p>;
  return (
    <p className="inline-flex items-center gap-1 text-sm text-ok">
      <Icon name="check" size={16} /> In stock{p.flags.coldChain ? " · refrigerated delivery" : ""}
    </p>
  );
}

export function ProductCard({ p }: { p: ProductView }) {
  const href = productHref(p);
  const hasRef = p.referencePriceCents && p.referencePriceCents > p.priceCents;
  return (
    <article className="card flex h-full flex-col p-3">
      <div className="relative mb-2">
        {hasRef ? <span className="badge badge-discount absolute left-0 top-0">−{percentOff(p.priceCents, p.referencePriceCents!)}&nbsp;%</span> : null}
        <Link href={href} tabIndex={-1} aria-hidden="true" className="block">
          <PackIllustration p={p} />
        </Link>
      </div>
      <h3 className="font-bold leading-snug">
        <Link href={href} className="hover:underline">
          {p.name}, {p.packLabel}
        </Link>
      </h3>
      <p className="text-sm text-ink-muted">{p.manufacturer}</p>
      {p.rating && p.rating.count > 0 ? <Stars avg={p.rating.avg} count={p.rating.count} /> : null}
      <div className="mt-auto pt-2">
        <PriceLines p={p} />
        {p.familySizes > 1 && (
          <Link href={href} className="link text-sm">
            Other pack sizes
          </Link>
        )}
        <Availability p={p} />
        <div className="mt-2">
          <AddToCartButton id={p.id} disabled={p.stock <= 0} compact label={`Add to basket: ${p.name}`} />
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ items, headingLevel = 2 }: { items: ProductView[]; headingLevel?: 2 | 3 }) {
  void headingLevel;
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {items.map((p) => (
        <li key={p.id}>
          <ProductCard p={p} />
        </li>
      ))}
    </ul>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  const ld = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.label, ...(it.href ? { item: it.href } : {}) })),
  };
  return (
    <nav aria-label="Breadcrumb" className="py-3 text-sm">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((it, i) => (
          <li key={i} className="inline-flex items-center gap-1">
            {i > 0 && <Icon name="chevron" size={14} />}
            {it.href && i < items.length - 1 ? (
              <Link href={it.href} className="link">
                {it.label}
              </Link>
            ) : (
              <span aria-current={i === items.length - 1 ? "page" : undefined}>{it.label}</span>
            )}
          </li>
        ))}
      </ol>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </nav>
  );
}
