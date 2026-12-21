/**
 * Seed data. Every product, brand and manufacturer is fictional. Active
 * ingredients are invented ("Demo…") except where a dispatch rule needs a real
 * substance name (Thalidomid, Lenalidomid, Pomalidomid, Levonorgestrel,
 * Ulipristalacetat). Identifiers are DEMO-xxxxxx, never real PZNs.
 * No reviews, ratings or customer numbers are seeded.
 */
import type { Flags } from "./schema";

/**
 * One root category only (D34): the shop sells pharmaceuticals and the
 * pharmacy goods that belong with them. Beauty/care and nutrition were removed
 * with their routes and menu entries; re-adding a root category means adding a
 * row here, a route folder and a nav entry in src/server/chrome.ts.
 */
export const ROOT_CATEGORY = "sortiment";

export const rootCategories = [{ slug: ROOT_CATEGORY, name: "Shop" }];

/**
 * Placeholder categories. They carry no claim about the assortment and are meant to be
 * renamed (or replaced) once the real category tree is known — see GO-LIVE.md.
 */
export const subCategories: { parent: string; slug: string; name: string }[] = [
  ["haushalt", "Household"],
  ["koerperpflege", "Personal care"],
  ["technik", "Technology & devices"],
  ["freizeit", "Leisure & travel"],
  ["lebensmittel", "Food & drink"],
  ["sonstiges", "Other"],
].map(([slug, name]) => ({ parent: ROOT_CATEGORY, slug: slug!, name: name! }));

export const brandSeed = [
  { slug: "aurelan", name: "Aurelan", ownBrand: true, description: "Our own brand: everyday articles at fair prices." },
  { slug: "nordalis", name: "Nordalis", ownBrand: false, description: "Fictional brand, placeholder." },
  { slug: "calmeo", name: "Calmeo", ownBrand: false, description: "Fictional brand, placeholder." },
  { slug: "dermova", name: "Dermova", ownBrand: false, description: "Fictional brand for personal care articles." },
  { slug: "sylvarin", name: "Sylvarin", ownBrand: false, description: "Fictional brand, placeholder." },
  { slug: "quivra", name: "Quivra", ownBrand: false, description: "Fictional brand for food and drink." },
  { slug: "tessaro", name: "Tessaro", ownBrand: false, description: "Fictional brand for technology and devices." },
];


type Size = { amount: number; unit: "St" | "ml" | "g" | "kg"; label: string; price: number; ref?: number; stock?: number };

export interface FamilySeed {
  key: string;
  name: string;
  brand: string;
  category: string; // sub slug
  flags?: Partial<Flags>;
  sizes: Size[];
  refType?: "UVP";
  description: string;
  application?: string;
  properties?: string[];
  suitableFor?: string[];
  maxQ?: number;
  isNew?: boolean;
  coupon?: boolean;
  isSet?: boolean;
  rank?: number;
}


/**
 * Placeholder articles. Every one is invented: they exist so that the catalogue, the
 * cart and the cold-chain rules can be exercised before the real assortment is loaded.
 */
export const families: FamilySeed[] = [
  { key: "kuehlflora", name: "Quivra Fresh Capsules", brand: "quivra", category: "lebensmittel", flags: { coldChain: true }, sizes: [{ amount: 30, unit: "St", label: "30 items", price: 2490, ref: 2790 }], refType: "UVP", description: "Placeholder article for refrigerated delivery. Store chilled (2–8 °C); sent refrigerated only.", properties: ["needs refrigeration", "vegan"], rank: 15 },
  { key: "augentropfen", name: "Tessaro Care Drops Sensitive", brand: "tessaro", category: "koerperpflege", sizes: [{ amount: 10, unit: "ml", label: "10 ml", price: 899, ref: 1095 }], refType: "UVP", description: "Placeholder article showing how a small bottle of a care product is presented.", properties: ["no preservatives"], rank: 11, isNew: true },
  { key: "reiseset", name: "Aurelan Travel Set Basic", brand: "aurelan", category: "freizeit", sizes: [{ amount: 1, unit: "St", label: "1 item", price: 1999, ref: 2499 }], refType: "UVP", description: "Placeholder set of several small parts in a bag, as an example of a bundle.", isSet: true, rank: 14 },
  { key: "teststreifen", name: "Tessaro Replacement Filters", brand: "tessaro", category: "technik", sizes: [{ amount: 50, unit: "St", label: "50 items", price: 1890 }, { amount: 100, unit: "St", label: "100 items", price: 3290 }], description: "Placeholder accessory in two pack sizes, as an example of a consumable.", rank: 18 },
  { key: "blutdruck", name: "Tessaro Digital Scale", brand: "tessaro", category: "technik", sizes: [{ amount: 1, unit: "St", label: "1 item", price: 3999, ref: 4999 }], refType: "UVP", description: "Placeholder device with a large display, as an example of a higher-priced article.", rank: 10, isNew: true },
  { key: "elektrolyt", name: "Aurelan Drink Powder Lemon", brand: "aurelan", category: "lebensmittel", sizes: [{ amount: 10, unit: "St", label: "10 items", price: 495 }], description: "Placeholder article as an example of an inexpensive multi-pack.", isNew: true, rank: 27 },
];

/** Placeholder search synonyms: everyday words mapped to the placeholder assortment. */
export const synonymSeed: [string, string][] = [
  ["scales", "scale"],
  ["weighing scale", "scale"],
  ["küchenwaage", "scale"],
  ["waage", "scale"],
  ["filters", "filter"],
  ["bag", "travel set"],
  ["holiday", "travel set"],
  ["powder", "drink powder"],
  ["lemon", "drink powder"],
  ["drops", "care drops"],
  ["capsules", "fresh capsules"],
];

/** Placeholder term-to-category shortcuts for the search. */
export const termToCategory: Record<string, string> = {
  scale: "sortiment/technik",
  filter: "sortiment/technik",
  "travel set": "sortiment/freizeit",
  "drink powder": "sortiment/lebensmittel",
  "care drops": "sortiment/koerperpflege",
};

export const popularSearchSeed = ["Digital scale", "Replacement filters", "Travel set", "Drink powder", "Care drops", "Fresh capsules"];

const draftNote = "Draft – not approved by the editors";

export const articleSeed = [
  { type: "ratgeber" as const, slug: "kuehlversand", title: "How refrigerated delivery works", teaser: `${draftNote}. What happens to chilled articles on their way to you.`, body: [{ heading: "Packaging", text: "Placeholder text. Chilled articles are sent with cool packs and a temperature indicator." }, { heading: "Delivery", text: "Placeholder text. We do not dispatch chilled goods before a weekend or a public holiday." }], related: ["kuehlflora"] },
  { type: "ratgeber" as const, slug: "packungsgroessen", title: "Choosing the right pack size", teaser: `${draftNote}. Compare the unit price, not the pack price.`, body: [{ heading: "Unit price", text: "Placeholder text. Every article shows the price per item, litre or kilogram." }], related: ["teststreifen"] },
  { type: "magazin" as const, slug: "reiseset-packen", title: "Packing the travel set", teaser: `${draftNote}. What no travel bag should be without.`, body: [{ heading: "The basics", text: "Placeholder text for an editorial article." }], related: ["reiseset"] },
];

export const heroSeed = [
  { title: "Discover our offers", text: "Reduced articles from every category – while stocks last.", href: "/angebote", cta: "See the offers", sponsored: false, tone: "primary" },
  { title: "Placeholder assortment", text: "Every article is invented and exists only to test how the shop looks and works.", href: "/sortiment", cta: "Browse the range", sponsored: false, tone: "neutral" },
  { title: "Tessaro devices", text: "An example of a paid placement by a (fictional) brand.", href: "/marken/tessaro", cta: "To the brand", sponsored: true, tone: "accent" },
];

export const couponSeed = [
  { code: "WELCOME5", kind: "fixed" as const, value: 500, minOrderCents: 2500, scope: "all" as const, description: "€5 off orders of €25 or more." },
  { code: "CARE10", kind: "percent" as const, value: 10, minOrderCents: null, scope: "all" as const, description: "10% off the whole range." },
];

export const footnoteSeed = [
  { n: 1, text: "RRP: the manufacturer’s recommended retail price." },
  { n: 2, text: "All prices include statutory VAT, plus delivery costs. Where a price is reduced, the lowest price of the last 30 days is shown." },
  { n: 3, text: "Delivery times apply to orders placed on working days." },
];

export const helpSeed = [
  { slug: "versand", section: "Ordering & delivery", title: "Delivery and delivery times", body: [{ heading: "Delivery time", text: "We usually dispatch orders within two working days. If that is not possible we will tell you." }, { heading: "Second attempt", text: "A second delivery attempt is free of charge." }] },
  { slug: "kuehlversand", section: "Ordering & delivery", title: "Refrigerated delivery", body: [{ heading: "When", text: "Chilled articles are sent by refrigerated delivery only, and never before a weekend or a public holiday." }, { heading: "Packaging", text: "The parcel contains cool packs and a temperature indicator." }] },
  { slug: "zahlung", section: "Ordering & delivery", title: "Payment methods", body: [{ heading: "Overview", text: "Credit card, PayPal, Apple Pay, Google Pay, Klarna, invoice and SEPA direct debit." }] },
  { slug: "konto", section: "My account", title: "Customer account and privacy", body: [{ heading: "Data export", text: "Under Account › Privacy you can export your data or request its deletion." }] },
  { slug: "rueckgabe", section: "Ordering & delivery", title: "Withdrawal and returns", body: [{ heading: "Withdrawal", text: "Use the “Withdraw from contract” button in the footer to withdraw without signing in. Sealed articles that are not suitable for return on hygiene grounds are excluded once opened. The withdrawal policy has the details." }] },
];
