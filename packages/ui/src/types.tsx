export interface NavLink {
  label: string;
  href: string;
}
export interface NavItem {
  id: string;
  label: string;
  href: string;
  columns: { title: string; links: NavLink[] }[];
  popular: NavLink[];
  promo: { title: string; text: string; href: string } | null;
}
export interface ChromeData {
  brand: string;
  hotline: { phone: string; hours: string };
  promoFacts: string[];
  nav: NavItem[];
  topCategories: NavLink[];
  topBrands: NavLink[];
  footnotes: { n: number; text: string }[];
  seals: { name: string; href: string }[];
  /** Payment methods offered at checkout; just WhatsApp while CHECKOUT_MODE=whatsapp (D32). */
  paymentMethods: string[];
  /** Labels of mock providers in use, shown in the footer in development. */
  mocks: string[];
}
