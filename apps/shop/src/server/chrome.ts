import "server-only";
import { brandName, formatPrice, getConfig, isPlaceholder, isWhatsAppCheckout, mocksAllowed, paymentMethods } from "@pharmacy/core";
import type { ChromeData, NavItem } from "@pharmacy/ui/types";
import { allBrands, allCategories } from "./catalog";
import { footnotes, popularSearches, verifiedSeals } from "./content";

export async function getChromeData(): Promise<ChromeData> {
  const cfg = getConfig();
  const [cats, brands, notes, pop, seals] = await Promise.all([allCategories(), allBrands(), footnotes(), popularSearches(), verifiedSeals()]);
  const subs = (root: string) => cats.filter((c) => c.parentSlug === root).map((c) => ({ label: c.name, href: `/${c.slug}` }));
  const popular = pop.slice(0, 5).map((p) => ({ label: p.term, href: `/suche?q=${encodeURIComponent(p.term)}` }));
  const phone = isPlaceholder(cfg.PHONE) ? "Phone number to follow" : cfg.PHONE;

  const nav: NavItem[] = [
    {
      id: "kategorien",
      label: "Shop",
      href: "/sortiment",
      // One root category only (D34): the columns split its areas, nothing else.
      columns: [
        { title: "Categories", links: subs("sortiment").slice(0, 5) },
        { title: "More areas", links: subs("sortiment").slice(5) },
      ],
      popular,
      promo: { title: "Top offers", text: "Reduced articles from every category.", href: "/angebote" },
    },
    {
      id: "angebote",
      label: "Offers",
      href: "/angebote",
      columns: [
        {
          title: "Save",
          links: [
            { label: "All offers", href: "/angebote" },
            { label: "Heavily reduced", href: "/angebote/stark-reduziert" },
            { label: "Bundles", href: "/sparsets" },
            { label: "Vouchers", href: "/coupons" },
          ],
        },
        { title: "Discover", links: [{ label: "Best sellers", href: "/topseller" }, { label: "Brands A–Z", href: "/marken" }] },
      ],
      popular,
      promo: { title: "Vouchers", text: "Redeem a current voucher in your basket.", href: "/coupons" },
    },
    {
      id: "ratgeber",
      label: "Guides",
      href: "/ratgeber",
      columns: [
        {
          title: "Reading",
          links: [
            { label: "Guides", href: "/ratgeber/ratgeber" },
            { label: "Magazine", href: "/ratgeber/magazin" },
          ],
        },
      ],
      popular: [],
      promo: { title: "Customer service", text: "Questions? Our team is happy to help.", href: "/kontakt" },
    },
    {
      id: "konto",
      label: "Sign in",
      href: "/anmelden",
      columns: [
        { title: "Customer account", links: [{ label: "Sign in", href: "/anmelden" }, { label: "Create account", href: "/registrieren" }] },
        { title: "My area", links: [{ label: "Orders", href: "/konto/bestellungen" }, { label: "Addresses", href: "/konto/adressen" }, { label: "Data & security", href: "/konto/sicherheit" }] },
      ],
      popular: [],
      promo: null,
    },
  ];

  // Disclosed wherever the mocks actually run, test deployments included (D37).
  const mocks = mocksAllowed() ? ["Payment", "Delivery", "E-mail"].map((m) => `${m}: mock`) : [];

  return {
    brand: brandName(cfg),
    hotline: { phone, hours: cfg.HOTLINE_HOURS },
    promoFacts: [
      `Free delivery from ${formatPrice(Math.round(cfg.FREE_SHIPPING_FROM * 100))}`,
      "Free returns within 14 days",
      `Customer service: ${cfg.HOTLINE_HOURS}`,
    ],
    nav,
    topCategories: cats.filter((c) => c.parentSlug).slice(0, 5).map((c) => ({ label: c.name, href: `/${c.slug}` })),
    topBrands: brands.slice(0, 5).map((b) => ({ label: b.name, href: `/marken/${b.slug}` })),
    footnotes: notes,
    seals: seals.map((s) => ({ name: s.name, href: s.href })),
    // WhatsApp mode takes no online payment at all (D32), so the footer must not advertise any.
    paymentMethods: isWhatsAppCheckout(cfg) ? ["whatsapp"] : paymentMethods.filter((m) => m !== "whatsapp"),
    mocks,
  };
}
