import Link from "./ZoneLink";
import type { ReactNode } from "react";
import { PLACEHOLDER_CATALOGUE_NOTICE } from "@pharmacy/core/config";
import { paymentMethodLabel } from "@pharmacy/core/providers";
import { CartBadge } from "./CartBadge";
import { ConsentManager, ConsentSettingsLink } from "./Consent";
import { Icon } from "./Icon";
import { MegaNav, MobileNav } from "./MegaNav";
import { PromoStrip } from "./PromoStrip";
import { SearchBox } from "./SearchBox";
import type { ChromeData } from "./types";
import { Wordmark } from "./Wordmark";

/** Shown while the store runs on simulated providers with a placeholder assortment (D38). */
export function PlaceholderBanner() {
  return (
    <div role="status" className="border-b border-warn bg-warn-bg text-warn">
      <p className="container-page py-2 text-center text-sm">{PLACEHOLDER_CATALOGUE_NOTICE}</p>
    </div>
  );
}

function Header({ data }: { data: ChromeData }) {
  return (
    <header className="border-b border-line bg-white">
      <div className="container-page flex flex-wrap items-center gap-x-4 gap-y-2 py-3 lg:flex-nowrap">
        <MobileNav items={data.nav} hotline={data.hotline} />
        <Link href="/" className="mr-auto shrink-0 rounded lg:mr-2" aria-label={`${data.brand} – to the home page`}>
          <Wordmark brand={data.brand} />
        </Link>
        <div className="order-last w-full lg:order-none lg:flex-1">
          <SearchBox />
        </div>
        <div className="flex items-center gap-1">
          <Link href="/assistent" className="hidden min-h-[44px] items-center gap-1 rounded px-2 hover:bg-canvas md:inline-flex">
            <Icon name="chat" /> <span>Assistant</span>
          </Link>
          <Link href="/angebote" className="btn btn-cta hidden px-3 sm:inline-flex">
            <Icon name="gift" size={20} /> Offers
          </Link>
          <Link href="/konto" className="inline-flex min-h-[44px] items-center gap-1 rounded px-2 hover:bg-canvas" aria-label="My account">
            <Icon name="user" /> <span className="hidden xl:inline">Account</span>
          </Link>
          <CartBadge />
        </div>
      </div>
    </header>
  );
}

function BottomBar() {
  const item = "flex flex-1 flex-col items-center justify-center text-xs min-h-[56px]";
  return (
    <nav aria-label="Quick access" className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-white lg:hidden">
      <ul className="flex">
        <li className="flex flex-1">
          <Link href="/" className={item}>
            <Icon name="home" /> Home
          </Link>
        </li>
        <li className="flex flex-1">
          <Link href="/suche" className={item}>
            <Icon name="search" /> Search
          </Link>
        </li>
        <li className="flex flex-1">
          <Link href="/angebote" className={`${item} font-bold text-accent-700`}>
            <Icon name="gift" /> Offers
          </Link>
        </li>
        <li className="flex flex-1">
          <CartBadge variant="bar" />
        </li>
        <li className="flex flex-1">
          <Link href="/konto" className={item}>
            <Icon name="user" /> Account
          </Link>
        </li>
      </ul>
    </nav>
  );
}

function FooterColumn({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  return (
    <div>
      <h2 className="mb-2 font-bold">{title}</h2>
      <ul>
        {links.map((l) => (
          <li key={l.href + l.label}>
            <Link href={l.href} className="inline-flex min-h-[36px] items-center hover:underline">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Footer({ data }: { data: ChromeData }) {
  return (
    <footer className="mt-12 border-t border-line bg-white pb-20 lg:pb-0">
      <div className="container-page grid gap-8 py-8 md:grid-cols-3">
        <section aria-labelledby="f-support" className="card p-4">
          <h2 id="f-support" className="mb-2 font-bold">
            Advice & service
          </h2>
          <p>
            <a href={`tel:${data.hotline.phone.replace(/[^+\d]/g, "")}`} className="link font-bold">
              {data.hotline.phone}
            </a>
          </p>
          <p className="text-ink-muted">{data.hotline.hours}</p>
          <p className="mt-2">
            <Link href="/kontakt" className="link">
              Customer service
            </Link>{" "}
            ·{" "}
            <Link href="/kontakt" className="link">
              Contact
            </Link>
          </p>
        </section>
        <section aria-labelledby="f-news" className="card p-4">
          <h2 id="f-news" className="mb-2 font-bold">
            Newsletter
          </h2>
          <form action="/api/newsletter" method="post" className="space-y-2">
            <label htmlFor="nl-email" className="label">
              Email address
            </label>
            <input id="nl-email" name="email" type="email" required autoComplete="email" className="field" />
            <p className="hint">You will receive a confirmation e-mail first (double opt-in). You can unsubscribe at any time. We use your address only for the newsletter.</p>
            <button className="btn btn-primary" type="submit">
              Subscribe
            </button>
          </form>
        </section>
        <section aria-labelledby="f-delivery" className="card p-4">
          <h2 id="f-delivery" className="mb-2 font-bold">
            Delivery & payment
          </h2>
          <p className="font-bold">Delivery options</p>
          <p className="hint mb-2">Standard, express, next day, same day (selected postcodes), refrigerated delivery, parcel locker/parcel shop</p>
          <p className="font-bold">Payment methods</p>
          <ul className="mb-2 flex flex-wrap gap-1">
            {data.paymentMethods.map((m) => (
              <li key={m} className="badge badge-neutral">
                {paymentMethodLabel[m as keyof typeof paymentMethodLabel] ?? m}
              </li>
            ))}
          </ul>
          <p className="font-bold">Delivery partners</p>
          <p className="hint">Agreed with the delivery provider.</p>
        </section>
      </div>

      <div className="border-t border-line">
        <div className="container-page grid gap-6 py-6 md:grid-cols-[2fr_3fr]">
          <section aria-labelledby="f-trust">
            <h2 id="f-trust" className="mb-2 font-bold">
              Security & trust
            </h2>
            <div className="flex flex-wrap items-center gap-4">
              {data.seals.map((s) => (
                <a key={s.href} href={s.href} className="link text-sm" rel="noopener noreferrer" target="_blank">
                  {s.name}
                </a>
              ))}
            </div>
          </section>
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
            <FooterColumn
              title="Service"
              links={[
                { label: "Help & FAQ", href: "/hilfe" },
                { label: "Delivery & payment", href: "/versand-zahlung" },
                { label: "Contact", href: "/kontakt" },
                { label: "Accessibility", href: "/barrierefreiheit" },
              ]}
            />
            <FooterColumn title="Top categories" links={data.topCategories} />
            <FooterColumn title="Top brands" links={data.topBrands} />
            <FooterColumn
              title="Company"
              links={[
                { label: "Legal notice", href: "/impressum" },
                { label: "Guides", href: "/ratgeber" },
                { label: "Battery disposal", href: "/batterie-entsorgung" },
              ]}
            />
            <div>
              <FooterColumn
                title="Legal"
                links={[
                  { label: "Terms", href: "/agb" },
                  { label: "Privacy", href: "/datenschutz" },
                  { label: "Right of withdrawal", href: "/widerruf" },
                ]}
              />
              <ConsentSettingsLink />
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-line bg-canvas">
        <div className="container-page py-6 text-[0.9375rem]">
          <p className="mb-3">
            <Link href="/vertrag-widerrufen" className="btn btn-secondary">
              Withdraw from contract
            </Link>
          </p>
          <ol className="list-none space-y-1 text-ink-muted">
            {data.footnotes.map((f) => (
              <li key={f.n} id={`fn-${f.n}`}>
                <sup>{f.n}</sup> {f.text}
              </li>
            ))}
          </ol>
          {data.mocks.length > 0 && (
            <div className="mt-4">
              <p className="font-bold">Development environment – active mocks:</p>
              <ul className="mt-1 flex flex-wrap gap-2">
                {data.mocks.map((m) => (
                  <li key={m} className="badge badge-mock">
                    {m}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-4">© {new Date().getFullYear()} {data.brand}</p>
        </div>
      </div>
    </footer>
  );
}

export function SiteChrome({ data, children, sensitivePage = false }: { data: ChromeData; children: ReactNode; sensitivePage?: boolean }) {
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      {data.mocks.length > 0 && <PlaceholderBanner />}
      <PromoStrip facts={data.promoFacts} />
      <Header data={data} />
      <MegaNav items={data.nav} hotline={data.hotline} />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <Footer data={data} />
      <BottomBar />
      <ConsentManager forceSensitive={sensitivePage} />
    </>
  );
}
