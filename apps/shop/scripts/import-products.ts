/**
 * Bulk product import from a wide product CSV (e.g. a partner-API export).
 *
 * The back-office CSV upload (/team/produkte) is for price and stock updates of
 * existing articles: it goes through a Server Action, is capped at 5000 rows and
 * cannot create products. This script is the other half — it streams a file of any
 * size from disk and creates products, so nothing travels through the browser.
 *
 *   npm run products:import -w @app/shop -- --file <path>            (dry run)
 *   npm run products:import -w @app/shop -- --file <path> --write
 *   ... [--limit N] [--stock N] [--inactive]
 *
 * Expected columns (comma-separated, RFC 4180 quoting, header row):
 *   pzn, ean, name, price_eur, package_quantity, package_unit,
 *   main_category_slug, description, specifications, image_url
 * Unknown columns are ignored. Rows that cannot be mapped are counted and reported
 * by reason rather than guessed at.
 */
import { createReadStream, existsSync } from "node:fs";
import { sql } from "drizzle-orm";
import { openDatabase } from "../src/db/open";
import * as schema from "../src/db/schema";

if (process.env.NODE_ENV === "production") {
  console.error("products:import is a maintenance script; run it against a maintenance database, not production.");
  process.exit(1);
}

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const value = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};

const file = value("file");
const write = flag("write");
const activeDefault = !flag("inactive");
const limit = Number(value("limit") ?? 0) || Infinity;
const stock = Number(value("stock") ?? 0) || 0;
const BATCH = 500;

if (!file || !existsSync(file)) {
  console.error(`Give an existing file: --file <path>${file ? ` (not found: ${file})` : ""}`);
  process.exit(1);
}


/**
 * Where a supplier row without a usable category lands (D34). Since D55 that is
 * the shop's own "Other products" rather than a category of its own: a bulk
 * import must not quietly add a category the shop does not sell in.
 */
const PLACEHOLDER = { slug: "sortiment/sonstiges", name: "Other products", brandSlug: "unzugeordnet", brandName: "Unassigned" };
const UNIT_MAP: Record<string, "St" | "ml" | "g" | "l" | "kg"> = { st: "St", stk: "St", stück: "St", ml: "ml", g: "g", l: "l", kg: "kg", p: "St", set: "St", fl: "St", packung: "St" };

const skipped: Record<string, number> = {};
const skip = (reason: string) => {
  skipped[reason] = (skipped[reason] ?? 0) + 1;
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "produkt";

/** "usp_three: … | how_to_use: … | safety_information: …" → the shop's own text fields. */
function parseSpecifications(spec: string) {
  const out: Record<string, string> = {};
  for (const part of spec.split("|")) {
    const i = part.indexOf(":");
    if (i < 1) continue;
    const key = part.slice(0, i).trim().toLowerCase();
    const val = part.slice(i + 1).trim();
    if (key && val) out[key] = val;
  }
  return {
    application: out.how_to_use ?? out.application ?? "",
  };
}

function imageUrlOf(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  // The export contains concatenated values ("…dehttps://…"); only take a single clean URL.
  if (!/^https:\/\/[a-z0-9.-]+\/[^\s]*$/i.test(v) || v.slice(8).includes("https:")) return null;
  try {
    return new URL(v).toString();
  } catch {
    return null;
  }
}

type Row = Record<string, string>;

function mapRow(r: Row): typeof schema.products.$inferInsert | null {
  const pzn = (r.pzn ?? "").trim();
  if (!pzn) return (skip("ohne PZN"), null);

  const name = (r.name ?? "").trim();
  if (!name) return (skip("ohne Namen"), null);

  const priceCents = Math.round(Number(r.price_eur) * 100);
  if (!Number.isFinite(priceCents) || priceCents <= 0) return (skip("ohne verwertbaren Preis"), null);

  const packAmount = Number(r.package_quantity);
  if (!Number.isInteger(packAmount) || packAmount <= 0) return (skip("ohne Packungsmenge"), null);

  const packUnit = UNIT_MAP[(r.package_unit ?? "").trim().toLowerCase()];
  if (!packUnit) return (skip(`Packungseinheit nicht abbildbar (${(r.package_unit ?? "").trim() || "leer"})`), null);
  const spec = parseSpecifications(r.specifications ?? "");

  return {
    id: pzn,
    slug: slugify(name),
    familyId: pzn,
    name,
    brandSlug: PLACEHOLDER.brandSlug,
    manufacturer: PLACEHOLDER.name,
    categorySlug: PLACEHOLDER.slug,
    priceCents,
    packAmount,
    packUnit,
    packLabel: `${packAmount} ${packUnit}`,
    // The export carries no cold-chain marker; it stays false and must be set per article.
    flags: { coldChain: false },
    stock,
    description: (r.description ?? "").trim(),
    application: spec.application,
    imageUrl: imageUrlOf(r.image_url ?? ""),
    active: activeDefault,
  };
}

/** Streaming RFC 4180 reader: fields may contain commas, quotes and newlines. */
async function* records(path: string): AsyncGenerator<Row> {
  const stream = createReadStream(path, { encoding: "utf8" });
  let header: string[] | null = null;
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  let quoteSeen = false;

  const pushField = () => {
    row.push(field);
    field = "";
  };

  for await (const chunk of stream as AsyncIterable<string>) {
    for (const ch of chunk) {
      if (inQuotes) {
        if (quoteSeen) {
          quoteSeen = false;
          if (ch === '"') {
            field += '"';
            continue;
          }
          inQuotes = false;
        } else if (ch === '"') {
          quoteSeen = true;
          continue;
        } else {
          field += ch;
          continue;
        }
      }
      if (ch === '"' && field === "") {
        inQuotes = true;
      } else if (ch === ",") {
        pushField();
      } else if (ch === "\n") {
        pushField();
        if (!header) header = row.map((h) => h.replace(/^﻿/, "").trim());
        else if (row.some((v) => v !== "")) yield Object.fromEntries(header.map((h, i) => [h, row[i] ?? ""]));
        row = [];
      } else if (ch !== "\r") {
        field += ch;
      }
    }
  }
  if (field !== "" || row.length) {
    pushField();
    if (header && row.some((v) => v !== "")) yield Object.fromEntries(header.map((h, i) => [h, row[i] ?? ""]));
  }
}

async function main() {
  const d = await openDatabase(schema, process.env.SHOP_DATABASE_URL, ".data/shop-db");

  if (write) {
    await d.insert(schema.categories).values({ slug: PLACEHOLDER.slug, parentSlug: "sortiment", name: PLACEHOLDER.name }).onConflictDoNothing();
    await d.insert(schema.brands).values({ slug: PLACEHOLDER.brandSlug, name: PLACEHOLDER.brandName }).onConflictDoNothing();
  }

  const started = Date.now();
  let read = 0;
  let written = 0;
  let batch: (typeof schema.products.$inferInsert)[] = [];

  const flush = async () => {
    if (!batch.length) return;
    if (write) {
      const rows = batch;
      await d.transaction(async (tx) => {
        await tx
          .insert(schema.products)
          .values(rows)
          .onConflictDoUpdate({
            target: schema.products.id,
            // Keep curated fields; refresh what the export owns.
            set: {
              name: sql`excluded.name`,
              priceCents: sql`excluded.price_cents`,
              packAmount: sql`excluded.pack_amount`,
              packUnit: sql`excluded.pack_unit`,
              packLabel: sql`excluded.pack_label`,
              description: sql`excluded.description`,
              application: sql`excluded.application`,
              imageUrl: sql`excluded.image_url`,
            },
          });
        await tx
          .insert(schema.priceHistory)
          .values(rows.map((r) => ({ productId: r.id!, priceCents: r.priceCents!, validFrom: new Date(), changedBy: "import" })));
      });
    }
    written += batch.length;
    batch = [];
    process.stderr.write(`  ${written} importiert (${read} gelesen)\r`);
  };

  for await (const r of records(file!)) {
    if (read >= limit) break;
    read++;
    const mapped = mapRow(r);
    if (!mapped) continue;
    batch.push(mapped);
    if (batch.length >= BATCH) await flush();
  }
  await flush();

  const secs = ((Date.now() - started) / 1000).toFixed(1);
  const [{ n }] = (await d.$raw("select count(*)::int as n from products")) as [{ n: number }];
  console.log(`\n${write ? "Importiert" : "Probelauf (nichts geschrieben)"}: ${written} von ${read} Zeilen in ${secs}s`);
  const reasons = Object.entries(skipped).sort((a, b) => b[1] - a[1]);
  if (reasons.length) {
    console.log("Skipped:");
    for (const [reason, n2] of reasons) console.log(`  ${n2.toString().padStart(7)}  ${reason}`);
  }
  console.log(`Produkte in der Datenbank: ${n}`);
  if (!write) console.log("Pass --write to actually write.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
