import Link from "@pharmacy/ui/ZoneLink";
import { brandName, formatPrice, formatDate, getConfig, isPlaceholder } from "@pharmacy/core";
import { Icon, type IconName } from "@pharmacy/ui/Icon";
import { HeroCarousel, Tabs, Countdown } from "@/components/home-client";
import { ProductGrid } from "@/components/product-bits";
import { listProducts } from "@/server/catalog";
import { activeCampaign, heroSlides, listArticles, popularSearches } from "@/server/content";

export default async function HomePage() {
  const cfg = getConfig();
  const [slides, coupon, reduced, sets, own, top, neu, campaign, articles, pop] = await Promise.all([
    heroSlides(),
    listProducts({ scope: { kind: "special", special: "coupons" }, pageSize: 4 }),
    listProducts({ scope: { kind: "special", special: "stark-reduziert" }, pageSize: 4 }),
    listProducts({ scope: { kind: "special", special: "sparsets" }, pageSize: 4 }),
    listProducts({ scope: { kind: "special", special: "eigenmarken" }, pageSize: 4 }),
    listProducts({ scope: { kind: "special", special: "topseller" }, sort: "topseller", pageSize: 4 }),
    listProducts({ scope: { kind: "special", special: "neuheiten" }, pageSize: 4 }),
    activeCampaign(),
    listArticles(),
    popularSearches(),
  ]);

  const services: { icon: IconName; label: string; href: string }[] = [
    { icon: "gift", label: "Offers", href: "/angebote" },
    { icon: "truck", label: "Delivery", href: "/versand-zahlung" },
    { icon: "star", label: "Points", href: "/konto/punkte" },
    { icon: "mail", label: "Newsletter", href: "/newsletter" },
    { icon: "chat", label: "Customer service", href: "/kontakt" },
    { icon: "repeat", label: "Returns", href: "/widerruf" },
    { icon: "sparkle", label: "Assistant", href: "/assistent" },
    { icon: "shield", label: "Privacy", href: "/datenschutz" },
    { icon: "search", label: "Brands", href: "/marken" },
  ];
  const tab = (items: Awaited<ReturnType<typeof listProducts>>, more: string) =>
    items.items.length ? (
      <>
        <ProductGrid items={items.items} />
        <p className="mt-3">
          <Link href={more} className="link font-bold">
            See all
          </Link>
        </p>
      </>
    ) : (
      <p>No products in this selection at the moment.</p>
    );

  return (
    <div className="container-page space-y-10 py-6">
      <h1 className="sr-only">{brandName(cfg)} – Online Shop</h1>
      {/* Store structured data: only fields the owner has actually provided (no invented details). */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            Object.fromEntries(
              Object.entries({ "@context": "https://schema.org", "@type": "OnlineStore", name: brandName(cfg), url: cfg.SHOP_URL, legalName: cfg.COMPANY_NAME, address: cfg.ADDRESS, telephone: cfg.PHONE, email: cfg.EMAIL }).filter(([k, v]) => k.startsWith("@") || !isPlaceholder(v)),
            ),
          ).replace(/</g, "\\u003c"),
        }}
      />

      {/* 1 + 2: hero and quick links */}
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <HeroCarousel slides={slides} />
        <section aria-labelledby="quick-entry" className="card p-5">
          <h2 id="quick-entry" className="mb-3 text-xl font-bold">
            Straight to an offer
          </h2>
          <ul className="space-y-2">
            <li>
              <Link href="/angebote" className="card flex min-h-[56px] items-center gap-3 p-3 hover:border-primary-600">
                <Icon name="gift" /> <span className="font-bold">Current offers</span>
              </Link>
            </li>
            <li>
              <Link href="/topseller" className="card flex min-h-[56px] items-center gap-3 p-3 hover:border-primary-600">
                <Icon name="star" /> <span className="font-bold">Best sellers</span>
              </Link>
            </li>
            <li>
              <Link href="/neuheiten" className="card flex min-h-[56px] items-center gap-3 p-3 hover:border-primary-600">
                <Icon name="sparkle" /> <span className="font-bold">New arrivals</span>
              </Link>
            </li>
          </ul>
          <p className="hint mt-3">Free delivery above the stated order value. 14-day right of return.</p>
        </section>
      </div>

      {/* 3: service tiles */}
      <section aria-labelledby="services">
        <h2 id="services" className="mb-3 text-xl font-bold">
          Our services
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {services.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="card flex min-h-[72px] items-center gap-3 p-3 font-bold hover:border-primary-600">
                <span className="text-primary-700">
                  <Icon name={s.icon} />
                </span>
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* 4: product tabs (no prescription medicines in any marketing list) */}
      <section aria-labelledby="tabs-h">
        <h2 id="tabs-h" className="mb-3 text-xl font-bold">
          Selected for you
        </h2>
        <Tabs
          tabs={[
            { id: "gutschein", label: "With a voucher", content: tab(coupon, "/coupons") },
            { id: "reduziert", label: "Heavily reduced", content: tab(reduced, "/angebote/stark-reduziert") },
            { id: "sparsets", label: "Bundles", content: tab(sets, "/sparsets") },
            { id: "eigenmarken", label: "Own brands", content: tab(own, "/marken/aurelan") },
            { id: "topseller", label: "Best sellers", content: tab(top, "/topseller") },
          ]}
        />
      </section>

      {/* 5: seasonal topics */}
      <section aria-labelledby="season">
        <h2 id="season" className="mb-3 text-xl font-bold">
          Seasonal topics
        </h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {[
            { t: "Technology & devices", d: "Devices and accessories for everyday use.", h: "/sortiment/technik" },
            { t: "Leisure & travel", d: "Everything for the journey.", h: "/sortiment/freizeit" },
            { t: "Food & drink", d: "Supplies for the household.", h: "/sortiment/lebensmittel" },
          ].map((x) => (
            <li key={x.h}>
              <Link href={x.h} className="card block h-full p-5 hover:border-primary-600">
                <p className="text-lg font-bold text-primary-800">{x.t}</p>
                <p>{x.d}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* 6: offer with countdown, only with a real end date */}
      {campaign?.endsAt && (
        <section aria-labelledby="campaign" className="card flex flex-wrap items-center justify-between gap-4 border-accent-600 bg-accent-50 p-5">
          <div>
            <h2 id="campaign" className="text-xl font-bold">
              {campaign.title}
            </h2>
            <p>{campaign.text}</p>
            <p className="hint">Valid until {formatDate(campaign.endsAt)}</p>
          </div>
          <div className="text-right">
            <p className="text-sm">Ends in</p>
            <Countdown endsAt={campaign.endsAt.toISOString()} />
            <p className="mt-2">
              <Link href={campaign.href} className="btn btn-cta">
                See the offer
              </Link>
            </p>
          </div>
        </section>
      )}

      {/* 7: new */}
      {neu.items.length > 0 && (
        <section aria-labelledby="new">
          <h2 id="new" className="mb-3 text-xl font-bold">
            New arrivals
          </h2>
          <ProductGrid items={neu.items} />
        </section>
      )}

      {/* 8: guide teasers */}
      {articles.length > 0 && (
        <section aria-labelledby="guide">
          <h2 id="guide" className="mb-3 text-xl font-bold">
            From our guides
          </h2>
          <ul className="grid gap-3 md:grid-cols-3">
            {articles.slice(0, 3).map((a) => (
              <li key={a.slug}>
                <Link href={`/ratgeber/${a.type}/${a.slug}`} className="card block h-full p-5 hover:border-primary-600">
                  {a.status === "draft" && <span className="badge badge-mock mb-2">Draft – not yet approved</span>}
                  <p className="text-lg font-bold">{a.title}</p>
                  <p className="text-ink-muted">{a.teaser}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 9: popular searches */}
      <section aria-labelledby="pop">
        <h2 id="pop" className="mb-3 text-xl font-bold">
          Popular searches
        </h2>
        <ul className="flex flex-wrap gap-2">
          {pop.map((p) => (
            <li key={p.term}>
              <Link href={`/suche?q=${encodeURIComponent(p.term)}`} className="btn btn-secondary">
                {p.term}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* 10: delivery, payment, trust */}
      <section aria-labelledby="trust" className="grid gap-3 md:grid-cols-3">
        <h2 id="trust" className="sr-only">
          Delivery, payment and security
        </h2>
        <div className="card p-5">
          <p className="flex items-center gap-2 font-bold">
            <Icon name="truck" /> Delivery
          </p>
          <p>Free delivery from {formatPrice(Math.round(cfg.FREE_SHIPPING_FROM * 100))}, otherwise {formatPrice(Math.round(cfg.SHIPPING_FEE * 100))}. Refrigerated and same-day delivery in selected areas.</p>
        </div>
        <div className="card p-5">
          <p className="flex items-center gap-2 font-bold">
            <Icon name="card" /> Payment
          </p>
          <p>Credit card, PayPal, Apple Pay, Google Pay, Klarna, invoice and SEPA direct debit.</p>
        </div>
        <div className="card p-5">
          <p className="flex items-center gap-2 font-bold">
            <Icon name="shield" /> Security
          </p>
          <p>Account and order data are processed separately from the catalogue, encrypted and only for your order.</p>
        </div>
      </section>
    </div>
  );
}
