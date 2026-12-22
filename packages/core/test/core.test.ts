import { describe, expect, it } from "vitest";
import {
  addWorkingDays,
  applyPromotions,
  availableShipping,
  canTransition,
  evaluateDispatch,
  formatPrice,
  formatUnitPrice,
  hasPermission,
  isColdChainDispatchDay,
  assertMockAllowed,
  mocksAllowed,
  loadConfig,
  lowestPriceLast30Days,
  MockPaymentProvider,
  buildWhatsAppOrderMessage,
  catalogImagePath,
  isAllowedImageUrl,
  isUploadedImagePath,
  uploadedImagePath,
  normalizeWhatsAppNumber,
  parseImageHosts,
  parsePackLabel,
  parseProductCsv,
  productCsvTemplate,
  orderStates,
  staffRoles,
  statusLabel,
  whatsAppLink,
  type DispatchContext,
  type ProductCore,
} from "../src/index";
import { readCart, signCart } from "../src/cart-cookie";
import { parseProductInput } from "../src/product-input";

const base: ProductCore = {
  id: "DEMO-100001",
  name: "Testprodukt",
  priceCents: 1000,
  packAmount: 20,
  packUnit: "St",
  flags: { coldChain: false },
  maxOrderQuantity: 5,
};
const p = (over: Partial<Omit<ProductCore, "flags">> & { flags?: Partial<ProductCore["flags"]> }): ProductCore => ({ ...base, ...over, flags: { ...base.flags, ...(over.flags ?? {}) } });


describe("formatting", () => {
  it("formats prices and unit prices in English with euro amounts", () => {
    expect(formatPrice(899)).toBe("€8.99");
    expect(formatUnitPrice(899, 20, "St")).toBe("€0.45/item");
    expect(formatUnitPrice(1200, 200, "ml")).toBe("€6.00/100\u00a0ml");
  });
});

describe("promotion engine", () => {
  const a = p({ id: "DEMO-200001", priceCents: 2500 });
  const b = p({ id: "DEMO-200002", priceCents: 1000 });
  const c = p({ id: "DEMO-200003", priceCents: 2000 });

  it("a percent coupon applies to every line", () => {
    const r = applyPromotions({ lines: [{ product: a, quantity: 1 }, { product: c, quantity: 1 }], coupon: { code: "X", kind: "percent", value: 50, scope: "all" } });
    expect(r.lines[0]!.netCents).toBe(1250);
    expect(r.lines[1]!.netCents).toBe(1000);
  });
  it("a fixed coupon is spread over the cart", () => {
    const r = applyPromotions({ lines: [{ product: a, quantity: 2 }], coupon: { code: "X", kind: "fixed", value: 500, scope: "all" } });
    expect(r.couponDiscountCents).toBe(500);
    expect(r.totalCents).toBe(4500);
  });
  it("points are redeemed and earned on every line", () => {
    const r = applyPromotions({ lines: [{ product: a, quantity: 1 }, { product: b, quantity: 1 }], pointsToRedeem: 500 });
    expect(r.pointsRedeemed).toBe(500);
    expect(r.totalCents).toBe(3000);
    expect(r.pointsEarned).toBeGreaterThan(0);
  });
  it("property: a discount never exceeds the cart and never turns negative", () => {
    for (let i = 0; i < 200; i++) {
      const q = 1 + (i % 4);
      const r = applyPromotions({
        lines: [{ product: a, quantity: q }, { product: c, quantity: 1 + (i % 3) }, { product: b, quantity: 1 }],
        coupon: { code: "C", kind: i % 2 ? "percent" : "fixed", value: (i * 37) % 10_000, scope: "all" },
        pointsToRedeem: (i * 101) % 5000,
      });
      expect(r.totalCents).toBeGreaterThanOrEqual(0);
      expect(r.couponDiscountCents + r.pointsDiscountCents).toBeLessThanOrEqual(r.subtotalCents);
      for (const l of r.lines) expect(l.netCents).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("30-day lowest price", () => {
  it("finds the minimum within the window", () => {
    const at = new Date("2026-06-30T00:00:00Z");
    const h = [
      { priceCents: 900, validFrom: "2026-04-01" },
      { priceCents: 1100, validFrom: "2026-06-10" },
      { priceCents: 1000, validFrom: "2026-06-20" },
    ];
    // 900 was valid until 10 June, which is inside the 30-day window
    expect(lowestPriceLast30Days(h, at)).toBe(900);
    expect(lowestPriceLast30Days(h, new Date("2026-08-01"))).toBe(1000);
  });
});

describe("dispatch rules", () => {
  const monday = new Date("2026-06-15T09:00:00Z");
  const ctx = (product: ProductCore, extra: Partial<DispatchContext> = {}): DispatchContext => ({
    items: [{ product, quantity: 1 }],
    shippingMethod: "standard",
    dispatchDate: monday,
    ...extra,
  });

  it("ordinary goods ship by any method", () => {
    const d = evaluateDispatch(ctx(p({})));
    expect(d.allowed).toBe(true);
    expect(d.blockers).toHaveLength(0);
    expect(evaluateDispatch(ctx(p({}), { shippingMethod: "packstation" })).allowed).toBe(true);
  });
  it("cold chain: refrigerated carrier only and no dispatch before weekends", () => {
    const cold = p({ flags: { coldChain: true } });
    expect(evaluateDispatch(ctx(cold)).allowed).toBe(false);
    expect(evaluateDispatch(ctx(cold, { shippingMethod: "cold" })).allowed).toBe(true);
    expect(evaluateDispatch(ctx(cold, { shippingMethod: "cold", dispatchDate: new Date("2026-06-19T09:00:00Z") })).allowed).toBe(false); // Friday
    expect(evaluateDispatch(ctx(cold, { shippingMethod: "packstation" })).allowed).toBe(false);
  });
  it("a fraud hold blocks dispatch", () => {
    const d = evaluateDispatch(ctx(p({}), { misuseSuspected: true }));
    expect(d.allowed).toBe(false);
    expect(d.blockers.map((x) => x.code)).toContain("misuse");
  });
});

describe("calendar", () => {
  it("skips weekends and holidays", () => {
    expect(addWorkingDays(new Date("2026-12-23T10:00:00Z"), 2).toISOString().slice(0, 10)).toBe("2026-12-28");
    expect(isColdChainDispatchDay(new Date("2026-12-24T10:00:00Z"))).toBe(false); // next day is Christmas
  });
});

describe("shipping availability", () => {
  const cfg = loadConfig({});
  it("cold chain excludes Packstation and non-refrigerated methods", () => {
    const r = availableShipping(cfg, [{ product: p({ flags: { coldChain: true } }), quantity: 1 }], "10115", 1000);
    expect(r.find((x) => x.method.id === "packstation")!.available).toBe(false);
    expect(r.find((x) => x.method.id === "standard")!.available).toBe(false);
    expect(r.find((x) => x.method.id === "cold")!.available).toBe(true);
  });
  it("free shipping threshold applies", () => {
    const r = availableShipping(cfg, [{ product: base, quantity: 1 }], "80331", 1990);
    expect(r.find((x) => x.method.id === "standard")!.feeCents).toBe(0);
    expect(r.find((x) => x.method.id === "same_day")!.available).toBe(false);
  });
});

describe("workflow", () => {
  it("release needs the right role and, for a pharmacist, re-authentication", () => {
    for (const role of staffRoles.filter((r) => r !== "PHARMACIST" && r !== "PTA")) {
      expect(canTransition("eingereicht", "freigegeben", role, { recentlyReauthenticated: true }).ok).toBe(false);
    }
    expect(canTransition("eingereicht", "freigegeben", "PHARMACIST", {}).ok).toBe(false);
    expect(canTransition("eingereicht", "freigegeben", "PHARMACIST", { recentlyReauthenticated: true }).ok).toBe(true);
    expect(canTransition("eingereicht", "freigegeben", "PTA", {}).ok).toBe(true);
  });
  it("the review states are gone and their history still reads", () => {
    expect(canTransition("eingereicht", "freigegeben", "SYSTEM", {}).ok).toBe(true);
    expect(orderStates).not.toContain("in_pruefung" as never);
    expect(statusLabel("in_pruefung")).toMatch(/historic/);
    expect(statusLabel("bezahlt")).toBe("Paid");
  });
  it("an order cannot jump straight to dispatch", () => {
    expect(canTransition("eingereicht", "versendet", "LOGISTICS", {}).ok).toBe(false);
    expect(canTransition("bezahlt", "verpackt", "LOGISTICS", {}).ok).toBe(true);
    expect(canTransition("verpackt", "versendet", "LOGISTICS", {}).ok).toBe(true);
  });
  it("permissions are least privilege", () => {
    expect(hasPermission(["ADMIN"], "orders.refuse")).toBe(false);
    expect(hasPermission(["PTA"], "orders.refuse")).toBe(false);
    expect(hasPermission(["PHARMACIST"], "orders.refuse")).toBe(true);
    expect(hasPermission(["CONTENT"], "orders.view")).toBe(false);
    expect(hasPermission(["LOGISTICS"], "orders.ship")).toBe(true);
  });
});

describe("providers", () => {
  it("mocks refuse production", () => {
    const old = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      expect(() => new MockPaymentProvider()).toThrow(/must not run/);
    } finally {
      process.env.NODE_ENV = old;
    }
  });
});

describe("cart cookie", () => {
  it("round-trips and rejects tampering", () => {
    const s = signCart({ v: 1, items: [{ id: "DEMO-100001", q: 2 }] });
    expect(readCart(s).items).toHaveLength(1);
    expect(readCart(s.replace(/^./, "x")).items).toHaveLength(0);
  });
});

// ---------------------------------------------------------------- WhatsApp confirmation (D32)

describe("whatsapp order message", () => {
  const order = {
    brand: "Demo-Shop",
    ref: "B-7K2X9",
    customerName: "Erika Muster",
    items: [
      { name: "Platzhalter Tabletten", packLabel: "20 St", quantity: 2, unitPriceCents: 499 },
      { name: "Platzhalter Salbe", packLabel: "50 g", quantity: 1, unitPriceCents: 750 },
    ],
    subtotalCents: 1748,
    shippingCents: 399,
    totalCents: 2147,
    delivery: { name: "Erika Muster", street: "5 Test Street", zip: "10115", city: "Berlin", country: "DE" },
    shippingMethodLabel: "Standard delivery",
    phone: "030 1234567",
  };

  it("normalises numbers to the international form wa.me needs", () => {
    expect(normalizeWhatsAppNumber("+49 170 1234567")).toBe("491701234567");
    expect(normalizeWhatsAppNumber("0049 (170) 123-4567")).toBe("491701234567");
    expect(normalizeWhatsAppNumber("0170 1234567")).toBe("491701234567");
    expect(normalizeWhatsAppNumber("")).toBeNull();
    expect(normalizeWhatsAppNumber("keine Nummer")).toBeNull();
    expect(normalizeWhatsAppNumber("12345")).toBeNull();
  });

  it("contains name, order number, every line with quantity and price, total and delivery", () => {
    const m = buildWhatsAppOrderMessage(order);
    expect(m).toContain("Erika Muster");
    expect(m).toContain("B-7K2X9");
    expect(m).toContain("2 × Platzhalter Tabletten, 20 St");
    expect(m).toContain(formatPrice(998));
    expect(m).toContain(`Total: ${formatPrice(2147)}`);
    expect(m).toContain("5 Test Street");
    expect(m).toContain("10115 Berlin");
    expect(m).toContain("Standard delivery");
  });

  it("builds a wa.me link only with a usable number", () => {
    const link = whatsAppLink("+49 170 1234567", buildWhatsAppOrderMessage(order));
    expect(link).toMatch(/^https:\/\/wa\.me\/491701234567\?text=/);
    expect(decodeURIComponent(link!.split("?text=")[1]!)).toContain("B-7K2X9");
    expect(whatsAppLink("", "x")).toBeNull();
  });

  it("names the Packstation instead of a street when one is used", () => {
    const m = buildWhatsAppOrderMessage({ ...order, delivery: { ...order.delivery, packstation: "123", postNumber: "12345678" } });
    expect(m).toContain("Parcel locker 123");
    expect(m).toContain("Post number 12345678");
    expect(m).not.toContain("5 Test Street");
  });
});

// ---------------------------------------------------------------- product CSV import (D33)

describe("product csv", () => {
  const categories = [
    { slug: "sortiment/haushalt", name: "Haushalt" },
    { slug: "sortiment/technik", name: "Technology & devices" },
  ];
  const head = "name,description,price,sku,stock,category,image_url";
  const row = (over: Partial<Record<string, string>> = {}) => {
    const v = { name: "Platzhalter Tabletten", description: "Placeholder product for checking how a listing looks.", price: "4,99", sku: "PLATZ-1", stock: "12", category: "haushalt", image_url: "", ...over };
    return [v.name, v.description, v.price, v.sku, v.stock, v.category, v.image_url].map((c) => (/[",;]/.test(c!) ? `"${c!.replace(/"/g, '""')}"` : c)).join(",");
  };

  it("accepts a valid file and maps every column", () => {
    const r = parseProductCsv(`${head}\n${row()}`, { categories });
    expect(r.errors).toHaveLength(0);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ sku: "PLATZ-1", priceCents: 499, stock: 12, categorySlug: "sortiment/haushalt", packLabel: "1 item" });
  });

  it("reads semicolons, German headers and quoted fields with the delimiter inside", () => {
    const csv = 'produktname;beschreibung;preis;artikelnummer;bestand;kategorie\n"Large article";"Beschreibung; mit Zeichen";"1.234,50";PLATZ-2;0;Technology & devices';
    const r = parseProductCsv(csv, { categories });
    expect(r.delimiter).toBe(";");
    expect(r.errors).toHaveLength(0);
    expect(r.rows[0]).toMatchObject({ name: "Large article", priceCents: 123450, stock: 0, categorySlug: "sortiment/technik" });
  });

  it("names the missing columns instead of failing silently", () => {
    const r = parseProductCsv("name,price\nX,1", { categories });
    expect(r.rows).toHaveLength(0);
    expect(r.errors[0]!.message).toMatch(/missing required columns/);
    expect(r.errors[0]!.message).toMatch(/Article number/);
  });

  it("reports every invalid field with its line and keeps the valid rows", () => {
    const csv = [head, row({ price: "gratis", sku: "PLATZ-2" }), row({ stock: "viele", sku: "PLATZ-3" }), row({ category: "kosmetik", sku: "PLATZ-4" }), row({ sku: "x" }), row({ sku: "PLATZ-5" })].join("\n");
    const r = parseProductCsv(csv, { categories });
    expect(r.rows.map((x) => x.sku)).toEqual(["PLATZ-5"]);
    expect(r.errors).toHaveLength(4);
    expect(r.errors.find((e) => e.line === 2)!.message).toMatch(/not a valid price/);
    expect(r.errors.find((e) => e.line === 3)!.message).toMatch(/not a valid stock figure/);
    expect(r.errors.find((e) => e.line === 4)!.message).toMatch(/the category “kosmetik” does not exist/);
    expect(r.errors.find((e) => e.line === 5)!.message).toMatch(/not a valid article number/);
  });

  it("refuses article numbers that repeat in the file or exist in the catalogue", () => {
    const r = parseProductCsv([head, row(), row()].join("\n"), { categories });
    expect(r.errors[0]!.message).toMatch(/appears more than once/);
    const r2 = parseProductCsv(`${head}\n${row()}`, { categories, existingSkus: ["PLATZ-1"] });
    expect(r2.errors[0]!.message).toMatch(/already used in the catalogue/);
  });

  it("takes https image URLs, refuses others and warns about hosts the proxy will not fetch", () => {
    const ok = parseProductCsv(`${head}\n${row({ image_url: "https://bilder.example/a.jpg" })}`, { categories, imageHosts: ["https://bilder.example"] });
    expect(ok.errors).toHaveLength(0);
    expect(ok.rows[0]!.imageUrl).toBe("https://bilder.example/a.jpg");
    expect(ok.warnings).toHaveLength(0);

    const blocked = parseProductCsv(`${head}\n${row({ image_url: "https://andere.example/a.jpg" })}`, { categories, imageHosts: ["https://bilder.example"] });
    expect(blocked.errors).toHaveLength(0);
    expect(blocked.warnings[0]!.message).toMatch(/IMAGE_CDN_HOSTS/);

    const bad = parseProductCsv(`${head}\n${row({ image_url: "http://unsicher.example/a.jpg" })}`, { categories });
    expect(bad.errors[0]!.message).toMatch(/not a valid image address/);
  });

  it("refuses a file larger than the cap without importing a prefix", () => {
    const rows = Array.from({ length: 4 }, (_, i) => row({ sku: `PLATZ-${i + 10}` }));
    const r = parseProductCsv([head, ...rows].join("\n"), { categories, maxRows: 3 });
    expect(r.rows).toHaveLength(0);
    expect(r.errors[0]!.message).toMatch(/at most 3/);
  });

  it("derives the base quantity from the pack label", () => {
    expect(parsePackLabel("20 St")).toEqual({ amount: 20, unit: "St" });
    expect(parsePackLabel("100 ml")).toEqual({ amount: 100, unit: "ml" });
    expect(parsePackLabel("Beutel")).toEqual({ amount: 1, unit: "St" });
  });

  it("round-trips its own template", () => {
    const r = parseProductCsv(productCsvTemplate("haushalt"), { categories });
    expect(r.errors).toHaveLength(0);
    expect(r.rows).toHaveLength(2);
  });
});

describe("catalogue image proxy", () => {
  it("reads the host allowlist in either notation and ignores nonsense", () => {
    expect(parseImageHosts("https://bilder.example, cdn.example.org")).toEqual(["bilder.example", "cdn.example.org"]);
    expect(parseImageHosts("")).toEqual([]);
    expect(parseImageHosts("localhost javascript:")).toEqual([]);
  });

  it("fetches only https URLs on an allowed host", () => {
    const hosts = parseImageHosts("https://bilder.example");
    expect(isAllowedImageUrl("https://bilder.example/a.jpg", hosts)).toBe(true);
    expect(isAllowedImageUrl("https://BILDER.example/a.jpg", hosts)).toBe(true);
    expect(isAllowedImageUrl("http://bilder.example/a.jpg", hosts)).toBe(false);
    expect(isAllowedImageUrl("https://andere.example/a.jpg", hosts)).toBe(false);
    // No scheme games, no internal targets.
    expect(isAllowedImageUrl("file:///etc/passwd", hosts)).toBe(false);
    expect(isAllowedImageUrl("https://bilder.example.attacker.test/a.jpg", hosts)).toBe(false);
    expect(isAllowedImageUrl("nonsense", hosts)).toBe(false);
  });

  it("renders remote photos through our own origin, never the supplier's", () => {
    expect(catalogImagePath("https://bilder.example/a b.jpg")).toBe("/api/catalog/bild?u=https%3A%2F%2Fbilder.example%2Fa%20b.jpg");
    expect(catalogImagePath("https://bilder.example/a.jpg").startsWith("/")).toBe(true);
  });
});

describe("mock providers in a test deployment (D37, D38)", () => {
  it("allows mocks in development", () => {
    expect(mocksAllowed({ NODE_ENV: "development" })).toBe(true);
    expect(() => assertMockAllowed("Zahlung", { NODE_ENV: "development" })).not.toThrow();
  });

  it("refuses mocks in production without the explicit flag", () => {
    expect(mocksAllowed({ NODE_ENV: "production" })).toBe(false);
    expect(() => assertMockAllowed("Zahlung", { NODE_ENV: "production" })).toThrow(/must not run/);
  });

  it("allows mocks in a flagged deployment", () => {
    const env = { NODE_ENV: "production", ALLOW_MOCK_PROVIDERS: "true" };
    expect(mocksAllowed(env)).toBe(true);
    expect(() => assertMockAllowed("Zahlung", env)).not.toThrow();
  });

  it("treats any value but the exact string true as off", () => {
    expect(mocksAllowed({ NODE_ENV: "production", ALLOW_MOCK_PROVIDERS: "1" })).toBe(false);
    expect(mocksAllowed({ NODE_ENV: "production", ALLOW_MOCK_PROVIDERS: "TRUE" })).toBe(false);
  });
});

describe("single-product input from the back office (D49)", () => {
  const categories = [
    { slug: "sortiment/pharma", name: "Pharma" },
    { slug: "sortiment/sonstiges", name: "Other products" },
  ];
  const good = {
    name: "Travel kettle",
    description: "A small kettle for hotel rooms, 0.5 litres, with a folding handle.",
    price: "24.90",
    sku: "KETTLE-1",
    category: "sortiment/sonstiges",
    brand: "Aurelan",
  };
  const parse = (over: Record<string, string> = {}, opts: Partial<Parameters<typeof parseProductInput>[1]> = {}) =>
    parseProductInput({ ...good, ...over }, { categories, mode: "create", imageHosts: ["bilder.example"], ...opts });
  const fields = (r: ReturnType<typeof parseProductInput>) => r.issues.map((i) => i.field);

  it("accepts a complete product and normalises its values", () => {
    const r = parse();
    expect(r.issues).toEqual([]);
    expect(r.value).toMatchObject({ sku: "KETTLE-1", priceCents: 2490, categorySlug: "sortiment/sonstiges", categoryName: "Other products", imageUrl: null, extraImageUrls: [] });
  });

  it("leaves out what the form does not send, so an edit cannot reset it (D55)", () => {
    // The form dropped the stock, pack-size and order-limit boxes: absent must mean
    // "not managed here", never "set it to zero".
    const r = parse();
    expect(r.value).not.toHaveProperty("stock");
    expect(r.value).not.toHaveProperty("packLabel");
    expect(r.value).not.toHaveProperty("maxOrderQuantity");
    // A caller that does send them — the CSV importer — is still validated.
    expect(parse({ stock: "12", pack_label: "2 items", max_order_quantity: "3" }).value).toMatchObject({ stock: 12, packLabel: "2 items", maxOrderQuantity: 3 });
    expect(fields(parse({ stock: "-1" }))).toEqual(["stock"]);
  });

  it("takes the category by name as well as by slug, as the CSV importer does", () => {
    expect(parse({ category: "Pharma" }).value?.categorySlug).toBe("sortiment/pharma");
    expect(fields(parse({ category: "Garden furniture" }))).toEqual(["category"]);
  });

  it("accepts both decimal separators and rejects nonsense prices", () => {
    expect(parse({ price: "24,90" }).value?.priceCents).toBe(2490);
    expect(fields(parse({ price: "" }))).toEqual(["price"]);
    expect(fields(parse({ price: "24.901" }))).toEqual(["price"]);
    expect(fields(parse({ price: "0" }))).toEqual(["price"]);
    expect(fields(parse({ price: "10000.01" }))).toEqual(["price"]);
  });

  it("reports every problem at once instead of one per round trip", () => {
    expect(fields(parse({ name: "x", description: "too short", price: "free", category: "" })).sort()).toEqual(["category", "description", "name", "price"]);
  });

  it("refuses an article number that is already in the catalogue when creating", () => {
    expect(fields(parse({}, { existingSkus: ["kettle-1"] }))).toEqual(["sku"]);
    // On edit the product keeps its own number: that is what makes it an update.
    expect(parse({}, { mode: "edit", existingSkus: ["KETTLE-1"] }).issues).toEqual([]);
  });

  it("warns about an image the proxy will not load, but still saves the product", () => {
    const off = parse({ image_url: "https://anderswo.example/bild.jpg" });
    expect(off.issues).toEqual([]);
    expect(off.value?.imageUrl).toBe("https://anderswo.example/bild.jpg");
    expect(off.warnings[0]?.message).toMatch(/not listed in IMAGE_CDN_HOSTS/);
    expect(parse({ image_url: "https://bilder.example/bild.jpg" }).warnings).toEqual([]);
    expect(fields(parse({ image_url: "ftp://bilder.example/bild.jpg" }))).toEqual(["image_url"]);
  });

  it("defaults the pack size when the caller sends the field but leaves it empty", () => {
    expect(parse({ pack_label: "" }).value).toMatchObject({ packLabel: "1 item" });
    expect(fields(parse({ max_order_quantity: "100" }))).toEqual(["max_order_quantity"]);
  });

  it("takes up to three photos and closes the gaps between the slots (D55)", () => {
    const a = "https://bilder.example/a.jpg";
    const b = "https://bilder.example/b.jpg";
    expect(parse({ image_url: a, image_url_3: b }).value).toMatchObject({ imageUrl: a, extraImageUrls: [b] });
    expect(parse({ image_url_2: b }).value).toMatchObject({ imageUrl: b, extraImageUrls: [] });
    expect(parse({}).value).toMatchObject({ imageUrl: null, extraImageUrls: [] });
    // Each slot reports its own problem, so the form can mark the right one.
    expect(fields(parse({ image_url_2: "ftp://bilder.example/b.jpg" }))).toEqual(["image_url_2"]);
  });
});

describe("uploaded product images (D53)", () => {
  const id = "a".repeat(64);
  const path = uploadedImagePath(id);

  it("recognises a stored upload by its path, not by anything a user can type", () => {
    expect(path).toBe(`/api/catalog/bild/${id}`);
    expect(isUploadedImagePath(path)).toBe(true);
    expect(isUploadedImagePath("/api/catalog/bild/not-a-hash")).toBe(false);
    expect(isUploadedImagePath(`/api/catalog/bild/${"a".repeat(63)}`)).toBe(false);
    expect(isUploadedImagePath(`/api/catalog/bild/${id}/../../etc/passwd`)).toBe(false);
    expect(isUploadedImagePath("https://bilder.example/bild.jpg")).toBe(false);
  });

  it("serves an upload straight from the catalogue instead of through the remote-image proxy", () => {
    expect(catalogImagePath(path)).toBe(path);
    expect(catalogImagePath("https://bilder.example/bild.jpg")).toBe("/api/catalog/bild?u=https%3A%2F%2Fbilder.example%2Fbild.jpg");
  });

  it("accepts an upload as a product image with no host warning: we stored those bytes ourselves", () => {
    const r = parseProductInput(
      { name: "Kettle", description: "A kettle for the kitchen, 1.7 litres.", price: "24,90", category: "sortiment/sonstiges", sku: "KETTLE-9", image_url: path },
      { categories: [{ slug: "sortiment/sonstiges", name: "Other products" }], existingSkus: [], imageHosts: ["https://bilder.example"], mode: "create" },
    );
    expect(r.issues).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.value?.imageUrl).toBe(path);
  });
});
