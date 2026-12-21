/**
 * Bulk product import from CSV (D33).
 *
 * Pure parsing and validation: no database, no file system, so every rule is
 * unit-testable and the same result feeds both the preview and the commit step
 * of the back office upload. The importer that writes to the catalogue lives in
 * apps/shop (api/internal/admin); it never re-interprets the file.
 *
 * Accepted format: UTF-8 (BOM tolerated), header row, comma or semicolon as the
 * delimiter (sniffed from the header), RFC 4180 quoting ("" escapes a quote).
 * Header names are matched case-insensitively against German and English
 * aliases, so a supplier export does not have to be renamed by hand.
 */

export interface ProductCsvColumn {
  key: string;
  label: string;
  required: boolean;
  aliases: string[];
  format: string;
}

/**
 * The documented column set (README). Unknown columns are ignored, not an error.
 * The labels and the format hints read in English (D46); **the German aliases stay**, so a
 * supplier export with German headers keeps working without being renamed by hand.
 */
export const PRODUCT_CSV_COLUMNS: ProductCsvColumn[] = [
  { key: "name", label: "Product name", required: true, aliases: ["name", "produktname", "produkt", "bezeichnung", "product name", "product_name", "title"], format: "3–200 characters" },
  { key: "description", label: "Description", required: true, aliases: ["description", "beschreibung", "produktbeschreibung", "text"], format: "10–2000 characters" },
  { key: "price", label: "Price", required: true, aliases: ["price", "preis", "price_eur", "preis_eur", "vk", "vk_preis"], format: "euro amount, comma or dot, e.g. 4.99 or 4,99 – above 0.00 and at most 10,000.00" },
  { key: "sku", label: "Article number (SKU)", required: true, aliases: ["sku", "artikelnummer", "artikel_nr", "artnr", "id", "pzn"], format: "3–40 characters: A–Z, 0–9, dot, hyphen, underscore; unique in the file and in the catalogue" },
  { key: "stock", label: "Stock", required: true, aliases: ["stock", "bestand", "stock_quantity", "lagerbestand", "menge", "quantity"], format: "whole number from 0, at most 100,000" },
  { key: "category", label: "Category", required: true, aliases: ["category", "kategorie", "category_slug", "kategorie_slug", "main_category_slug"], format: "slug or name of an existing category, e.g. haushalt" },
  { key: "image_url", label: "Image URL", required: false, aliases: ["image_url", "image", "bild", "bild_url", "bildurl", "product image url", "image link"], format: "https address of an image; leave empty for the drawn placeholder" },
  { key: "pack_label", label: "Pack size", required: false, aliases: ["pack_label", "packungsgroesse", "packungsgröße", "packung", "groesse", "größe", "package", "pack size", "pack_size"], format: "text, e.g. “20 items” or “500 ml” (default: 1 item)" },
  { key: "brand", label: "Brand", required: false, aliases: ["brand", "marke", "hersteller", "manufacturer"], format: "text; an unknown brand is created" },
  { key: "max_order_quantity", label: "Maximum per order", required: false, aliases: ["max_order_quantity", "hoechstmenge", "höchstmenge", "max_menge", "max per order"], format: "whole number 1–99 (default: 5)" },
];

export interface ProductCsvRow {
  /** 1-based line in the file, header included, for error messages. */
  line: number;
  sku: string;
  name: string;
  description: string;
  priceCents: number;
  stock: number;
  categorySlug: string;
  categoryName: string;
  imageUrl: string | null;
  packLabel: string;
  brandName: string;
  maxOrderQuantity: number;
}

export interface ProductCsvIssue {
  line: number | null;
  column: string | null;
  message: string;
}

export interface ProductCsvResult {
  rows: ProductCsvRow[];
  errors: ProductCsvIssue[];
  warnings: ProductCsvIssue[];
  /** Data rows found in the file (header excluded), valid or not. */
  dataRows: number;
  delimiter: "," | ";" | null;
  /** Columns of the header that no documented column matched. */
  ignoredColumns: string[];
}

export interface ProductCsvOptions {
  /** Categories products may be filed under (slug = full path, name = display). */
  categories: { slug: string; name: string }[];
  /** Article numbers already in the catalogue; a repeat is an error, not an update. */
  existingSkus?: string[];
  maxRows?: number;
  /** Hosts allowed by the image CSP; a photo on another host is a warning. */
  imageHosts?: string[];
}

export const PRODUCT_CSV_MAX_ROWS = 1000;

/** RFC 4180 reader: quoted fields may contain the delimiter, newlines and "" quotes. */
export function parseCsvText(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let i = 0;
  const s = text.replace(/^﻿/, "");
  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };
  while (i < s.length) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"' && field === "") {
      quoted = true;
      i++;
      continue;
    }
    if (c === delimiter) {
      pushField();
      i++;
      continue;
    }
    if (c === "\r") {
      i++;
      continue;
    }
    if (c === "\n") {
      pushRow();
      i++;
      continue;
    }
    field += c;
    i++;
  }
  if (field !== "" || row.length > 0) pushRow();
  return rows;
}

function sniffDelimiter(firstLine: string): "," | ";" {
  const semi = (firstLine.match(/;/g) ?? []).length;
  const comma = (firstLine.match(/,/g) ?? []).length;
  return semi > comma ? ";" : ",";
}

const normHeader = (h: string) =>
  h
    .trim()
    .toLowerCase()
    .replace(/^﻿/, "")
    .replace(/[\s.]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** "4,99", "4.99", "€ 4,99", "1.234,50" → cents. null when it is not a price. */
export function parsePriceToCents(raw: string): number | null {
  let v = raw.trim().replace(/[€\s]/g, "");
  if (!v) return null;
  if (v.includes(",") && v.includes(".")) v = v.replace(/\./g, ""); // 1.234,50
  v = v.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
  const cents = Math.round(Number(v) * 100);
  return Number.isFinite(cents) ? cents : null;
}

export interface CategoryRef {
  slug: string;
  name: string;
}

/**
 * Category lookup shared by the CSV importer and the single-product form:
 * accepts the full slug ("sortiment/haushalt"), the leaf slug ("haushalt") or
 * the display name, each case-insensitively.
 */
export function categoryIndex(categories: CategoryRef[]): (raw: string) => CategoryRef | undefined {
  const bySlug = new Map(categories.map((c) => [c.slug.toLowerCase(), c]));
  const byLeaf = new Map<string, CategoryRef>();
  const byName = new Map<string, CategoryRef>();
  for (const c of categories) {
    const leaf = c.slug.split("/").pop()!.toLowerCase();
    if (!byLeaf.has(leaf)) byLeaf.set(leaf, c);
    byName.set(c.name.toLowerCase(), c);
    byName.set(slugify(c.name), c);
  }
  return (raw: string) => {
    const key = raw.trim().toLowerCase();
    return bySlug.get(key) ?? byLeaf.get(key) ?? byName.get(key) ?? byName.get(slugify(raw));
  };
}

/**
 * One image rule for the importer and the form. An address that is not https is
 * refused; one the proxy will not fetch (unknown host, or a path that does not
 * look like an image) is only a warning, because the shop then draws its
 * placeholder instead of showing a broken picture.
 */
export function checkImageUrl(raw: string, hosts: string[]): { url: string | null; error: string | null; warning: string | null } {
  if (!raw.trim()) return { url: null, error: null, warning: null };
  // A photo uploaded in the back office (D53) is already stored under our own
  // origin, so there is no host to allow and nothing to fetch.
  if (isUploadedImagePath(raw.trim())) return { url: raw.trim(), error: null, warning: null };
  let u: URL | null = null;
  try {
    u = new URL(raw.trim());
  } catch {
    u = null;
  }
  if (!u || u.protocol !== "https:") return { url: null, error: `“${raw.slice(0, 80)}” is not a valid image address. Expected a full https address, or leave it empty.`, warning: null };
  if (!/\.(jpe?g|png|webp|avif|gif|svg)$/i.test(u.pathname))
    return { url: u.toString(), error: null, warning: `the address does not end in an image file extension (.jpg, .png, .webp …), so it may not load.` };
  if (hosts.length === 0 || !hosts.includes(u.hostname.toLowerCase()))
    return { url: u.toString(), error: null, warning: `the host ${u.hostname} is not listed in IMAGE_CDN_HOSTS, so the image proxy will not load it and the drawn placeholder is shown instead.` };
  return { url: u.toString(), error: null, warning: null };
}

export function parseProductCsv(text: string, opts: ProductCsvOptions): ProductCsvResult {
  const maxRows = opts.maxRows ?? PRODUCT_CSV_MAX_ROWS;
  const errors: ProductCsvIssue[] = [];
  const warnings: ProductCsvIssue[] = [];
  const empty: ProductCsvResult = { rows: [], errors, warnings, dataRows: 0, delimiter: null, ignoredColumns: [] };

  if (!text.trim()) {
    errors.push({ line: null, column: null, message: "The file is empty." });
    return empty;
  }
  const delimiter = sniffDelimiter(text.split(/\r?\n/, 1)[0] ?? "");
  const table = parseCsvText(text, delimiter).filter((r) => r.some((c) => c.trim() !== ""));
  empty.delimiter = delimiter;
  if (table.length === 0) {
    errors.push({ line: null, column: null, message: "The file has no rows." });
    return empty;
  }

  const header = table[0]!.map(normHeader);
  const index: Record<string, number> = {};
  for (const col of PRODUCT_CSV_COLUMNS) {
    const at = header.findIndex((h) => col.aliases.includes(h));
    if (at >= 0) index[col.key] = at;
  }
  const used = new Set(Object.values(index));
  const ignoredColumns = header.filter((h, i) => h !== "" && !used.has(i));
  empty.ignoredColumns = ignoredColumns;

  const missing = PRODUCT_CSV_COLUMNS.filter((c) => c.required && index[c.key] === undefined);
  if (missing.length) {
    errors.push({
      line: 1,
      column: null,
      message: `The header is missing required columns: ${missing.map((m) => `${m.label} (“${m.aliases[0]}”)`).join(", ")}. Found: ${header.filter(Boolean).join(", ") || "none"}.`,
    });
    return { ...empty, dataRows: Math.max(0, table.length - 1) };
  }
  if (ignoredColumns.length) {
    warnings.push({ line: 1, column: null, message: `Unused columns are ignored: ${ignoredColumns.join(", ")}.` });
  }

  const dataRows = table.length - 1;
  if (dataRows === 0) {
    errors.push({ line: null, column: null, message: "The file has a header but no products." });
    return { ...empty, dataRows };
  }
  if (dataRows > maxRows) {
    // Refuse the whole file: importing a prefix would leave a half-filled catalogue.
    errors.push({ line: null, column: null, message: `The file has ${dataRows.toLocaleString("en-GB")} product rows; at most ${maxRows.toLocaleString("en-GB")} can be uploaded at once. Please split the file – nothing was changed.` });
    return { ...empty, dataRows };
  }

  const findCategory = categoryIndex(opts.categories);
  const existing = new Set((opts.existingSkus ?? []).map((s) => s.toUpperCase()));
  const hosts = parseImageHosts((opts.imageHosts ?? []).join(" "));
  const seen = new Map<string, number>();
  const rows: ProductCsvRow[] = [];

  for (let r = 1; r < table.length; r++) {
    const line = r + 1;
    const raw = table[r]!;
    const cell = (key: string) => (index[key] === undefined ? "" : (raw[index[key]!] ?? "").trim());
    const bad = (column: string, message: string) => errors.push({ line, column, message });
    const before = errors.length;

    const name = cell("name");
    if (name.length < 3 || name.length > 200) bad("Product name", `Row ${line}: the product name must be 3 to 200 characters long${name ? "" : " and must not be empty"}.`);

    const description = cell("description");
    if (description.length < 10 || description.length > 2000) bad("Description", `Row ${line}: the description must be 10 to 2000 characters long${description ? "" : " and must not be empty"}.`);

    const priceRaw = cell("price");
    const priceCents = parsePriceToCents(priceRaw);
    if (priceCents === null) bad("Price", `Row ${line}: “${priceRaw || "empty"}” is not a valid price. Expected an amount in euros, e.g. 4.99.`);
    else if (priceCents <= 0) bad("Price", `Row ${line}: the price must be above €0.00.`);
    else if (priceCents > 1_000_000) bad("Price", `Row ${line}: the price is implausibly high (at most €10,000.00).`);

    const sku = cell("sku").toUpperCase();
    if (!/^[A-Z0-9._-]{3,40}$/.test(sku)) bad("Article number (SKU)", `Row ${line}: “${cell("sku") || "empty"}” is not a valid article number. Allowed are 3 to 40 characters from A–Z, 0–9, dot, hyphen and underscore.`);
    else if (seen.has(sku)) bad("Article number (SKU)", `Row ${line}: the article number ${sku} appears more than once in this file (first in row ${seen.get(sku)}).`);
    else if (existing.has(sku)) bad("Article number (SKU)", `Row ${line}: the article number ${sku} is already used in the catalogue. The import only creates new articles.`);

    const stockRaw = cell("stock");
    const stock = Number(stockRaw);
    if (!/^\d+$/.test(stockRaw) || !Number.isInteger(stock) || stock > 100_000) bad("Stock", `Row ${line}: “${stockRaw || "empty"}” is not a valid stock figure. Expected a whole number from 0 to 100,000.`);

    const categoryRaw = cell("category");
    const cat = findCategory(categoryRaw);
    if (!cat) bad("Category", `Row ${line}: the category “${categoryRaw || "empty"}” does not exist. Allowed are: ${opts.categories.map((c) => c.slug.split("/").pop()).join(", ")}.`);

    const imageRaw = cell("image_url");
    const img = checkImageUrl(imageRaw, hosts);
    const imageUrl = img.url;
    if (img.error) bad("Image URL", `Row ${line}: ${img.error}`);
    if (img.warning) warnings.push({ line, column: "Image URL", message: `Row ${line}: ${img.warning}` });

    const maxRaw = cell("max_order_quantity");
    let maxOrderQuantity = 5;
    if (maxRaw) {
      const m = Number(maxRaw);
      if (!/^\d+$/.test(maxRaw) || m < 1 || m > 99) bad("Maximum per order", `Row ${line}: “${maxRaw}” is not a valid maximum (whole number 1 to 99).`);
      else maxOrderQuantity = m;
    }

    if (errors.length !== before) continue; // row rejected; keep collecting the rest
    seen.set(sku, line);
    rows.push({
      line,
      sku,
      name,
      description,
      priceCents: priceCents!,
      stock,
      categorySlug: cat!.slug,
      categoryName: cat!.name,
      imageUrl,
      packLabel: cell("pack_label") || "1 item",
      brandName: cell("brand"),
      maxOrderQuantity,
    });
  }

  return { rows, errors, warnings, dataRows, delimiter, ignoredColumns };
}

/** Template offered for download in the back office. */
export function productCsvTemplate(categorySlug = "haushalt"): string {
  const head = ["name", "description", "price", "sku", "stock", "category", "image_url", "pack_label", "brand"];
  const rows = [
    ["Placeholder article, small", "Placeholder product for checking how a listing looks.", "4.99", "PLACE-0001", "25", categorySlug, "", "20 St", "Placeholder"],
    ["Placeholder article, large", "Placeholder product for checking how a listing looks.", "7.50", "PLACE-0002", "10", categorySlug, "https://example.org/image.jpg", "500 ml", "Placeholder"],
  ];
  const esc = (v: string) => (/[",;\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [head.join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n") + "\r\n";
}

/**
 * "20 St", "100 ml", "4,8 g" → quantity and unit for the Grundpreis (PAngV).
 * Anything unrecognised becomes a single piece, which is always safe to show.
 */
export function parsePackLabel(label: string): { amount: number; unit: "St" | "ml" | "g" | "l" | "kg" } {
  const m = label.trim().toLowerCase().match(/^(\d+(?:[.,]\d+)?)\s*(st|stk|stück|pc|pcs|item|items|ml|g|l|kg)\b/);
  if (!m) return { amount: 1, unit: "St" };
  const amount = Math.max(1, Math.round(Number(m[1]!.replace(",", "."))));
  const pieces = ["st", "stk", "stück", "pc", "pcs", "item", "items"];
  const unit = pieces.includes(m[2]!) ? "St" : (m[2] as "ml" | "g" | "l" | "kg");
  return { amount, unit };
}

/** Hosts allowed for catalogue photos (IMAGE_CDN_HOSTS), as bare host names. */
export function parseImageHosts(value: string | undefined | null): string[] {
  return (value ?? "")
    .split(/[\s,]+/)
    .map((h) => h.trim().replace(/^https:\/\//i, "").replace(/\/+$/, "").toLowerCase())
    .filter((h) => /^[a-z0-9.-]+$/.test(h) && h.includes("."));
}

/**
 * May this catalogue photo be fetched? Only https and only from an allowed host.
 * Checked in the browser-facing image proxy, so no visitor ever contacts a
 * foreign host from a health page (D36).
 */
export function isAllowedImageUrl(url: string, hosts: string[]): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  return u.protocol === "https:" && hosts.includes(u.hostname.toLowerCase());
}

/** Where an uploaded catalogue photo is served from (D53). */
export const UPLOADED_IMAGE_PREFIX = "/api/catalog/bild/";

/** True for a photo stored by us, as opposed to a URL on someone else’s server. */
export function isUploadedImagePath(value: string): boolean {
  return value.startsWith(UPLOADED_IMAGE_PREFIX) && /^[0-9a-f]{64}$/.test(value.slice(UPLOADED_IMAGE_PREFIX.length));
}

/** Path that serves an uploaded photo by its content hash. */
export function uploadedImagePath(id: string): string {
  return `${UPLOADED_IMAGE_PREFIX}${id}`;
}

/**
 * URL under our own origin for a catalogue photo (D36). A remote address goes
 * through the proxy; an uploaded photo is already ours and is served directly.
 */
export function catalogImagePath(url: string): string {
  return isUploadedImagePath(url) ? url : `/api/catalog/bild?u=${encodeURIComponent(url)}`;
}
