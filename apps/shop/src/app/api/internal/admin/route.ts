import { NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { articles, campaigns, coupons, footnotes, heroSlides, priceHistory, products, questions, reviews } from "@/db/schema";
import { parseProductInput } from "@pharmacy/core/product-input";
import { assertPublishable, ReviewRequiredError } from "@/server/content";
import { commitImport, discardImport, getImport, previewImport } from "@/server/product-import";
import { categoryChoices, deleteImpact, deleteProduct, editProduct, existingSkus, getProductForEdit, imageHosts, insertProduct } from "@/server/product-write";
import { assertInternal } from "@/server/security";

export const dynamic = "force-dynamic";

const flagsSchema = z.object({ coldChain: z.boolean() });

const bool = (v: unknown) => v === true || v === "on" || v === "true";

/**
 * One import is applied row by row (not in a transaction, one round trip per row), measured at
 * roughly 100 rows/s. The cap keeps a file inside the 120 s proxy timeout, so an import cannot
 * be cut off half way. Larger price lists need a batched importer, not a bigger number here.
 */
const MAX_CSV_ROWS = 5_000;

async function updateProduct(p: { id: string; priceCents?: number; stock?: number; flags?: z.infer<typeof flagsSchema>; changedBy: string }) {
  const d = await db();
  const [cur] = await d.select().from(products).where(eq(products.id, p.id));
  if (!cur) throw new Error(`Unknown article number ${p.id}`);
  const set: Partial<typeof products.$inferInsert> = {};
  if (p.stock !== undefined && Number.isInteger(p.stock) && p.stock >= 0) set.stock = p.stock;
  if (p.flags) set.flags = p.flags;
  if (p.priceCents !== undefined && Number.isInteger(p.priceCents) && p.priceCents > 0 && p.priceCents !== cur.priceCents) {
    set.priceCents = p.priceCents;
    // A reduction starts now; the 30-day lowest price (PAngV § 11) is computed from price_history.
    set.reductionStartedAt = p.priceCents < cur.priceCents ? new Date() : null;
    await d.insert(priceHistory).values({ productId: p.id, priceCents: p.priceCents, validFrom: new Date(), changedBy: p.changedBy });
  }
  if (Object.keys(set).length) await d.update(products).set(set).where(eq(products.id, p.id));
}

/**
 * Back-office write API for catalogue, CMS and moderation. Only reachable with the
 * internal token (apps/care calls it after its own role check and audit entry).
 */
export async function POST(req: Request) {
  const denied = assertInternal(req);
  if (denied) return denied;
  const parsed = z.object({ action: z.string().max(40), payload: z.record(z.string(), z.unknown()) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { action, payload: p } = parsed.data;
  const d = await db();
  try {
    switch (action) {
      case "product.update": {
        const flags = p.flags ? flagsSchema.parse(p.flags) : undefined;
        await updateProduct({ id: String(p.id), priceCents: Number(p.priceCents), stock: Number(p.stock), flags, changedBy: String(p.changedBy ?? "team") });
        return NextResponse.json({ ok: true });
      }
      /** Options the manual product form needs: the categories it may choose from. */
      case "product.formdata": {
        return NextResponse.json({ categories: await categoryChoices() });
      }
      /**
       * Create or edit one product typed in by hand (D49). Both validate with the
       * same rules as the CSV importer; a rejected form comes back as
       * `{ ok: false, issues }` so the back office can mark each field.
       */
      case "product.create":
      case "product.edit": {
        const mode = action === "product.create" ? "create" : "edit";
        const fields = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v == null ? "" : String(v)]));
        const id = String(p.id ?? "").toUpperCase();
        if (mode === "edit") {
          if (!(await getProductForEdit(id))) return NextResponse.json({ ok: false, issues: [{ field: "sku", message: `Unknown article number ${id}.` }] });
          // The article number is the identity: an edit may never move a product to another id.
          fields.sku = id;
        }
        const parsed = parseProductInput(fields, { categories: await categoryChoices(), existingSkus: mode === "create" ? await existingSkus() : [], imageHosts: imageHosts(), mode });
        // A rejected form is a normal outcome, not a transport failure: 200 with ok:false,
        // so the back office reads the per-field messages instead of a thrown status code.
        if (!parsed.value) return NextResponse.json({ ok: false, issues: parsed.issues });
        const changedBy = String(p.changedBy ?? "team");
        if (mode === "create") await insertProduct(parsed.value, changedBy);
        else await editProduct(id, parsed.value, changedBy);
        return NextResponse.json({ ok: true, id: parsed.value.sku, warnings: parsed.warnings });
      }
      /** What a delete would take with it; shown before the staff member confirms. */
      case "product.delete.impact": {
        const impact = await deleteImpact(String(p.id ?? "").toUpperCase());
        return NextResponse.json({ impact });
      }
      case "product.delete": {
        const impact = await deleteProduct(String(p.id ?? "").toUpperCase());
        return NextResponse.json({ ok: true, impact });
      }
      case "product.get": {
        return NextResponse.json({ product: await getProductForEdit(String(p.id ?? "").toUpperCase()) });
      }
      case "product.history": {
        const rows = await d.select().from(priceHistory).where(eq(priceHistory.productId, String(p.id))).orderBy(desc(priceHistory.validFrom)).limit(20);
        return NextResponse.json(rows);
      }
      case "product.csv": {
        // Format: id;preis;bestand[;kuehlware] – header row required. Semicolon-separated, decimal comma.
        const lines = String(p.csv ?? "").split(/\r?\n/).filter((l) => l.trim());
        const header = (lines.shift() ?? "").toLowerCase().split(";").map((h) => h.trim());
        const errors: string[] = [];
        let updated = 0;
        if (header[0] !== "id" || header[1] !== "preis" || header[2] !== "bestand") return NextResponse.json({ updated: 0, errors: ["The header must read id;preis;bestand."] });
        // Too large: refuse the whole file. Importing a prefix and discarding the rest would
        // leave a half-updated catalogue while still reporting success.
        if (lines.length > MAX_CSV_ROWS) return NextResponse.json({ updated: 0, errors: [`The file has ${lines.length} data rows; at most ${MAX_CSV_ROWS} can be imported at once. Please split the file.`] }, { status: 422 });
        for (const [n, line] of lines.entries()) {
          const [id, price, stock, cold] = line.split(";").map((x) => x.trim());
          const priceCents = Math.round(Number((price ?? "").replace(",", ".")) * 100);
          if (!id || !Number.isFinite(priceCents) || priceCents <= 0 || !/^\d+$/.test(stock ?? "")) {
            errors.push(`Row ${n + 2}: invalid`);
            continue;
          }
          try {
            let flags: z.infer<typeof flagsSchema> | undefined;
            if (cold !== undefined && p.allowFlags) {
              const [cur] = await d.select().from(products).where(eq(products.id, id));
              if (cur) flags = { ...cur.flags, coldChain: cold === "1" || cold.toLowerCase() === "ja" };
            }
            await updateProduct({ id, priceCents, stock: Number(stock), flags, changedBy: String(p.changedBy ?? "csv") });
            updated++;
          } catch (e) {
            errors.push(`Row ${n + 2}: ${(e as Error).message}`);
          }
        }
        return NextResponse.json({ updated, errors });
      }
      // Bulk creation of products, step 1: validate and park (nothing is written to the catalogue).
      case "product.import.preview": {
        const v = z.object({ csv: z.string().max(4_000_000), fileName: z.string().max(200).default("import.csv"), createdBy: z.string().max(200).default("team") }).parse(p);
        return NextResponse.json(await previewImport(v));
      }
      case "product.import.get": {
        const v = z.object({ batchId: z.coerce.number().int().positive() }).parse(p);
        const batch = await getImport(v.batchId);
        if (!batch) return NextResponse.json({ error: "That import does not exist." }, { status: 404 });
        return NextResponse.json(batch);
      }
      // Step 2: write exactly the parked rows.
      case "product.import.commit": {
        const v = z.object({ batchId: z.coerce.number().int().positive(), changedBy: z.string().max(200).default("team") }).parse(p);
        return NextResponse.json(await commitImport(v.batchId, v.changedBy));
      }
      case "product.import.discard": {
        const v = z.object({ batchId: z.coerce.number().int().positive() }).parse(p);
        await discardImport(v.batchId);
        return NextResponse.json({ ok: true });
      }
      case "cms.list": {
        const [slides, camps, cps, notes, arts] = await Promise.all([
          d.select().from(heroSlides).orderBy(asc(heroSlides.sort)),
          d.select().from(campaigns),
          d.select().from(coupons),
          d.select().from(footnotes).orderBy(asc(footnotes.n)),
          d.select({ slug: articles.slug, type: articles.type, title: articles.title, status: articles.status, reviewer: articles.reviewer, sources: articles.sources }).from(articles),
        ]);
        return NextResponse.json({ slides, campaigns: camps, coupons: cps, footnotes: notes, articles: arts });
      }
      case "cms.slide": {
        const v = z.object({ id: z.coerce.number().int().optional(), title: z.string().min(1).max(120), text: z.string().max(300), href: z.string().regex(/^\/[^\s]*$/), cta: z.string().min(1).max(40), sort: z.coerce.number().int().default(0) }).parse(p);
        const row = { title: v.title, text: v.text, href: v.href, cta: v.cta, sort: v.sort, sponsored: bool(p.sponsored), active: bool(p.active) };
        if (v.id) await d.update(heroSlides).set(row).where(eq(heroSlides.id, v.id));
        else await d.insert(heroSlides).values(row);
        return NextResponse.json({ ok: true });
      }
      case "cms.campaign": {
        const v = z.object({ slug: z.string().regex(/^[a-z0-9-]+$/), title: z.string().min(1).max(120), text: z.string().max(300), href: z.string().regex(/^\/[^\s]*$/), endsAt: z.string().optional() }).parse(p);
        const endsAt = v.endsAt ? new Date(v.endsAt) : null;
        if (endsAt && Number.isNaN(endsAt.getTime())) throw new Error("Invalid end date.");
        await d.insert(campaigns).values({ slug: v.slug, title: v.title, text: v.text, href: v.href, endsAt, active: bool(p.active) }).onConflictDoUpdate({ target: campaigns.slug, set: { title: v.title, text: v.text, href: v.href, endsAt, active: bool(p.active) } });
        return NextResponse.json({ ok: true });
      }
      case "cms.coupon": {
        const v = z.object({ code: z.string().regex(/^[A-Z0-9]{3,20}$/), kind: z.enum(["percent", "fixed"]), value: z.coerce.number().int().positive(), scope: z.literal("all").default("all"), description: z.string().min(1).max(200) }).parse(p);
        if (v.kind === "percent" && v.value > 50) throw new Error("At most 50%.");
        await d.insert(coupons).values(v).onConflictDoUpdate({ target: coupons.code, set: v });
        return NextResponse.json({ ok: true });
      }
      case "cms.footnote": {
        const v = z.object({ n: z.coerce.number().int().min(1).max(99), text: z.string().min(1).max(600) }).parse(p);
        await d.insert(footnotes).values(v).onConflictDoUpdate({ target: footnotes.n, set: { text: v.text } });
        return NextResponse.json({ ok: true });
      }
      case "article.publish": {
        const v = z.object({ type: z.enum(["ratgeber", "magazin"]), slug: z.string().max(80), reviewer: z.string(), reviewerRole: z.string(), sources: z.array(z.string()) }).parse(p);
        const now = new Date();
        const next = new Date(now);
        next.setFullYear(next.getFullYear() + 1);
        const [a] = await d.select().from(articles).where(and(eq(articles.type, v.type), eq(articles.slug, v.slug)));
        if (!a) throw new Error("Article not found.");
        const sources = v.sources.length ? v.sources : a.sources;
        assertPublishable({ reviewer: v.reviewer, reviewerRole: v.reviewerRole, reviewedAt: now, nextReviewAt: next, sources });
        await d.update(articles).set({ reviewer: v.reviewer, reviewerRole: v.reviewerRole, reviewedAt: now, nextReviewAt: next, sources, status: "published", updatedAt: now }).where(and(eq(articles.type, v.type), eq(articles.slug, v.slug)));
        return NextResponse.json({ ok: true });
      }
      case "moderation.list": {
        const [rv, qs] = await Promise.all([d.select().from(reviews).where(eq(reviews.status, "pending")), d.select().from(questions).where(eq(questions.status, "pending"))]);
        return NextResponse.json({ reviews: rv, questions: qs });
      }
      case "moderate": {
        const v = z.object({ kind: z.enum(["review", "question"]), id: z.number().int(), decision: z.enum(["approved", "rejected"]), answer: z.string().max(2000).optional(), answeredBy: z.string().max(120).optional() }).parse(p);
        if (v.kind === "review") await d.update(reviews).set({ status: v.decision }).where(eq(reviews.id, v.id));
        else await d.update(questions).set({ status: v.decision, answer: v.answer || null, answeredBy: v.answer ? (v.answeredBy ?? null) : null }).where(eq(questions.id, v.id));
        return NextResponse.json({ ok: true });
      }
      default:
        return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }
  } catch (e) {
    const msg = e instanceof ReviewRequiredError || e instanceof Error ? e.message : "Error";
    return NextResponse.json({ error: msg }, { status: 422 });
  }
}
