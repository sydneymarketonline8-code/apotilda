"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import type { StaffRole } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { audit } from "./audit";
import { requireStaff, staffCan } from "./auth";
import { encrypt } from "./crypto";
import { OrderError, transition } from "./orders";
import { email } from "./providers";
import { commitProductImport, createProductInShop, deleteProductInShop, discardProductImport, editProductInShop, previewProductImport, shopAdmin, uploadProductImage } from "./shop-client";

const str = (v: FormDataEntryValue | null, max = 500) => String(v ?? "").trim().slice(0, max);

function back(id: string, msg?: string) {
  revalidatePath(`/team/vorgang/${id}`);
  redirect(`/team/vorgang/${id}${msg ? `?meldung=${encodeURIComponent(msg)}` : ""}`);
}

/** Customer query: a message to the customer that puts the order on hold. */
export async function sendQuery(fd: FormData) {
  const s = await requireStaff("orders.query");
  const id = str(fd.get("orderId"), 40);
  const body = str(fd.get("body"), 2000);
  const d = await db();
  const [o] = await d.select().from(schema.orders).where(eq(schema.orders.id, id));
  if (!o?.customerId) back(id, "A query can only be sent to a customer account.");
  await d.insert(schema.messages).values({ customerId: o!.customerId!, orderId: id, direction: "from_pharmacy", staffId: s.id, bodyEnc: encrypt(body) });
  try {
    await transition(id, "rueckfrage", (s.roles as StaffRole[]).includes("PHARMACIST") ? "PHARMACIST" : "PTA", s.id, { note: "Query sent" });
  } catch (e) {
    if (e instanceof OrderError) back(id, e.message);
    throw e;
  }
  back(id, "Query sent.");
}

export async function teamTransition(fd: FormData) {
  const s = await requireStaff();
  const id = str(fd.get("orderId"), 40);
  const to = str(fd.get("to"), 40);
  const role = str(fd.get("role"), 20) as StaffRole;
  if (!(s.roles as StaffRole[]).includes(role)) back(id, "That role is not assigned to you.");
  try {
    await transition(id, to as never, role, s.id, { note: str(fd.get("note"), 1000) || undefined, reauthAt: s.session.reauthAt });
  } catch (e) {
    if (e instanceof OrderError) back(id, e.message);
    throw e;
  }
  back(id, "Status changed.");
}

export async function flagMisuse(fd: FormData) {
  const s = await requireStaff("orders.refuse");
  const id = str(fd.get("orderId"), 40);
  await (await db()).update(schema.orders).set({ misuseSuspected: true, refusalReason: str(fd.get("reason")) || "Suspected misuse" }).where(eq(schema.orders.id, id));
  await audit("STAFF", s.id, "order.misuse_flag", `order:${id}`);
  back(id, "Order held: misuse suspected.");
}

export async function notifyDelay(fd: FormData) {
  const s = await requireStaff("orders.view");
  const id = str(fd.get("orderId"), 40);
  const d = await db();
  const [o] = await d.select().from(schema.orders).where(eq(schema.orders.id, id));
  const to = o?.customerId ? (await d.select().from(schema.customers).where(eq(schema.customers.id, o.customerId)))[0]?.email : o?.guestEmail;
  if (o && to) {
    await email().send({ to, category: "transactional", subject: `A delay with your order ${o.ref}`, text: `Your order ${o.ref} cannot be dispatched within two working days. We will be in touch with a new date, and you can cancel at any time.` });
    await d.update(schema.orders).set({ delayNotifiedAt: new Date() }).where(eq(schema.orders.id, id));
    await audit("STAFF", s.id, "order.delay_notified", `order:${id}`);
  }
  back(id, "Customer informed.");
}

export async function secondDeliveryAttempt(fd: FormData) {
  const s = await requireStaff("orders.ship");
  const id = str(fd.get("orderId"), 40);
  const [o] = await (await db()).select().from(schema.orders).where(eq(schema.orders.id, id));
  await (await db()).update(schema.orders).set({ deliveryAttempts: (o?.deliveryAttempts ?? 0) + 1 }).where(eq(schema.orders.id, id));
  await audit("STAFF", s.id, "order.second_delivery", `order:${id}`, { feeCents: 0 });
  back(id, "A free second delivery attempt has been requested.");
}

export async function answerMessage(fd: FormData) {
  const s = await requireStaff("messages.answer");
  const customerId = str(fd.get("customerId"), 40);
  await (await db()).insert(schema.messages).values({ customerId, direction: "from_pharmacy", staffId: s.id, bodyEnc: encrypt(str(fd.get("body"), 2000)) });
  await audit("STAFF", s.id, "message.answer", `customer:${customerId}`);
  revalidatePath("/team/nachrichten");
}

// ---------------- safety: adverse events and recalls
export async function reportAdverseEvent(fd: FormData) {
  const s = await requireStaff("safety.reports");
  await (await db()).insert(schema.adverseEvents).values({ productId: str(fd.get("productId"), 40), batch: str(fd.get("batch"), 40) || null, reporterType: "staff", descriptionEnc: encrypt(str(fd.get("description"), 4000)) });
  await audit("STAFF", s.id, "safety.adverse_event", `product:${str(fd.get("productId"), 40)}`);
  revalidatePath("/team/sicherheit");
}

/** Recall: finds every customer who received the product (and batch, if given) and notifies them. */
export async function startRecall(fd: FormData) {
  const s = await requireStaff("safety.recall");
  const productId = str(fd.get("productId"), 40);
  const batch = str(fd.get("batch"), 40) || null;
  const d = await db();
  const items = await d.select().from(schema.orderItems).where(batch ? and(eq(schema.orderItems.productId, productId), eq(schema.orderItems.batch, batch)) : eq(schema.orderItems.productId, productId));
  const orderIds = [...new Set(items.map((i) => i.orderId))];
  const orders = orderIds.length ? await d.select().from(schema.orders).where(inArray(schema.orders.id, orderIds)) : [];
  const recipients = new Set<string>();
  for (const o of orders) {
    if (o.customerId) {
      const [c] = await d.select().from(schema.customers).where(eq(schema.customers.id, o.customerId));
      if (c) recipients.add(c.email);
    } else if (o.guestEmail) recipients.add(o.guestEmail);
  }
  for (const to of recipients) await email().send({ to, category: "transactional", subject: "Important safety notice about one of your orders", text: "A product from one of your orders has been recalled. Please sign in to your customer account or give us a call." });
  await d.insert(schema.recalls).values({ productId, batch, reason: str(fd.get("reason"), 1000), createdBy: s.id, notifiedCount: recipients.size });
  await audit("STAFF", s.id, "safety.recall", `product:${productId}`, { orders: orders.length, notified: recipients.size });
  revalidatePath("/team/sicherheit");
}

// ---------------- catalogue, CMS, moderation (stored in apps/shop)
export async function updateProduct(fd: FormData) {
  const s = await requireStaff("products.edit");
  const payload: Record<string, unknown> = { id: str(fd.get("id"), 40), priceCents: Math.round(Number(str(fd.get("price")).replace(",", ".")) * 100), stock: Number(fd.get("stock")), changedBy: s.email };
  if (staffCan(s, "products.flags")) payload.flags = { coldChain: fd.get("coldChain") === "on" };
  await shopAdmin("product.update", payload);
  await audit("STAFF", s.id, "product.update", `product:${payload.id}`);
  revalidatePath("/team/produkte");
}

/** Field names the manual product form sends through to the catalogue. */
/**
 * What the product form sends. Stock, pack size and the per-order limit are not
 * in the list (D55): the catalogue leaves a field it is not sent alone, so an
 * edit through this form cannot reset the stock figure kept on the product row.
 */
const PRODUCT_FIELDS = ["name", "description", "price", "sku", "category", "brand", "image_url", "image_url_2", "image_url_3"] as const;

/** The photo slots, main first: form field for the file, and for the link beside it. */
const PRODUCT_IMAGE_SLOTS = [
  { file: "image_file", url: "image_url" },
  { file: "image_file_2", url: "image_url_2" },
  { file: "image_file_3", url: "image_url_3" },
] as const;

const productFields = (fd: FormData) => Object.fromEntries(PRODUCT_FIELDS.map((k) => [k, str(fd.get(k), 2000)]));

/**
 * Hands the form's messages back through the URL (D49). The page re-renders
 * server-side, so a rejected form keeps its messages without client state;
 * `form` says which form to reopen and re-fill.
 */
function productFormError(form: string, issues: { field: string; message: string }[], fields: Record<string, string>): never {
  const qs = new URLSearchParams({ form, issues: JSON.stringify(issues).slice(0, 1500), keep: JSON.stringify(fields).slice(0, 4000) });
  redirect(`/team/produkte?${qs}`);
}

/**
 * Takes the chosen files, if there are any, and puts the paths they are stored
 * at into the matching link field (D53, D55). An upload wins over a pasted link
 * in its own slot, because picking a file is the more deliberate of the two
 * actions; a rejected file stops the save, so nobody ends up with a product that
 * quietly has no picture. Files already stored stay stored — an upload that
 * succeeded before a later slot failed is reused, not uploaded twice, because
 * uploads are addressed by the hash of their content.
 */
async function withUploadedImages(fd: FormData, fields: Record<string, string>, form: string, changedBy: string) {
  const out = { ...fields };
  for (const slot of PRODUCT_IMAGE_SLOTS) {
    const file = fd.get(slot.file);
    if (!(file instanceof File) || file.size === 0) continue;
    const up = await uploadProductImage(file, changedBy);
    if (!up.ok) productFormError(form, [{ field: slot.file, message: up.message }], out);
    out[slot.url] = up.image.path;
  }
  return out;
}

/** Creates one product typed in by hand. The catalogue validates; this only authorises and audits. */
export async function createProduct(fd: FormData) {
  const s = await requireStaff("products.edit");
  const fields = await withUploadedImages(fd, productFields(fd), "new", s.email);
  const res = await createProductInShop(fields, s.email);
  if (!res.ok) productFormError("new", res.issues, fields);
  await audit("STAFF", s.id, "product.create", `product:${res.id}`, { name: fields.name, category: fields.category });
  revalidatePath("/team/produkte");
  redirect(`/team/produkte?angelegt=${encodeURIComponent(res.id)}${res.warnings.length ? `&warnung=${encodeURIComponent(res.warnings.map((w) => w.message).join(" · ").slice(0, 300))}` : ""}`);
}

/** Updates an existing product. The article number is fixed, so this can never duplicate it. */
export async function editProductDetails(fd: FormData) {
  const s = await requireStaff("products.edit");
  const id = str(fd.get("id"), 40);
  const fields = await withUploadedImages(fd, productFields(fd), `edit:${id}`, s.email);
  const res = await editProductInShop(id, fields, s.email);
  if (!res.ok) productFormError(`edit:${id}`, res.issues, fields);
  await audit("STAFF", s.id, "product.edit", `product:${res.id}`, { name: fields.name, category: fields.category });
  revalidatePath("/team/produkte");
  redirect(`/team/produkte?geaendert=${encodeURIComponent(res.id)}${res.warnings.length ? `&warnung=${encodeURIComponent(res.warnings.map((w) => w.message).join(" · ").slice(0, 300))}` : ""}`);
}

/** Second step of a delete: the confirmation panel has already named what goes with it. */
export async function deleteProductConfirmed(fd: FormData) {
  const s = await requireStaff("products.edit");
  const id = str(fd.get("id"), 40);
  let impact;
  try {
    impact = await deleteProductInShop(id);
  } catch (e) {
    redirect(`/team/produkte?fehler=loeschen&meldung=${encodeURIComponent((e as Error).message)}`);
  }
  await audit("STAFF", s.id, "product.delete", `product:${id}`, { name: impact.name, reviews: impact.reviews, questions: impact.questions, priceHistory: impact.priceHistory });
  revalidatePath("/team/produkte");
  redirect(`/team/produkte?geloescht=${encodeURIComponent(id)}`);
}

export async function importCsv(fd: FormData) {
  const s = await requireStaff("products.edit");
  const file = fd.get("csv");
  if (!(file instanceof File)) return;
  const res = await shopAdmin<{ updated: number; errors: string[] }>("product.csv", { csv: await file.text(), changedBy: s.email, allowFlags: staffCan(s, "products.flags") });
  await audit("STAFF", s.id, "product.csv_import", "catalogue", { updated: res.updated, errors: res.errors.length });
  // The first few messages travel back to the page: a bare error count says nothing about which rows failed.
  const details = res.errors.slice(0, 5).join(" · ").slice(0, 400);
  redirect(`/team/produkte?import=${res.updated}&fehler=${res.errors.length}${details ? `&details=${encodeURIComponent(details)}` : ""}`);
}

/**
 * Bulk creation, step 1 (D33): the file is validated in the catalogue app and
 * parked there. Nothing is written yet — the staff member sees a preview first.
 */
export async function previewProductCsv(fd: FormData) {
  const s = await requireStaff("products.edit");
  const file = fd.get("csv");
  if (!(file instanceof File) || file.size === 0) redirect("/team/produkte?neu=fehler&meldung=" + encodeURIComponent("Please choose a CSV file."));
  if (file.size > 8_000_000) redirect("/team/produkte?neu=fehler&meldung=" + encodeURIComponent("The file is larger than 8 MB. Please split it."));
  let batchId: number;
  try {
    const res = await previewProductImport({ csv: await file.text(), fileName: file.name || "import.csv", createdBy: s.email });
    batchId = res.batchId;
  } catch (e) {
    redirect("/team/produkte?neu=fehler&meldung=" + encodeURIComponent((e as Error).message));
  }
  await audit("STAFF", s.id, "product.import_preview", "catalogue", { batchId });
  redirect(`/team/produkte/import/${batchId}`);
}

/** Step 2: write exactly the rows of the parked batch. */
export async function commitProductCsv(fd: FormData) {
  const s = await requireStaff("products.edit");
  const batchId = Number(fd.get("batchId"));
  if (!Number.isInteger(batchId) || batchId <= 0) redirect("/team/produkte?neu=fehler&meldung=" + encodeURIComponent("Unknown import."));
  let created = 0;
  let errors: string[] = [];
  try {
    const res = await commitProductImport(batchId, s.email);
    created = res.created;
    errors = res.errors;
  } catch (e) {
    redirect(`/team/produkte/import/${batchId}?meldung=` + encodeURIComponent((e as Error).message));
  }
  await audit("STAFF", s.id, "product.import_commit", "catalogue", { batchId, created, errors: errors.length });
  const details = errors.slice(0, 5).join(" · ").slice(0, 400);
  revalidatePath("/team/produkte");
  redirect(`/team/produkte?neu=${created}&fehler=${errors.length}${details ? `&details=${encodeURIComponent(details)}` : ""}`);
}

export async function discardProductCsv(fd: FormData) {
  const s = await requireStaff("products.edit");
  const batchId = Number(fd.get("batchId"));
  if (Number.isInteger(batchId) && batchId > 0) {
    await discardProductImport(batchId);
    await audit("STAFF", s.id, "product.import_discard", "catalogue", { batchId });
  }
  redirect("/team/produkte?neu=verworfen");
}

export async function cmsSave(fd: FormData) {
  const s = await requireStaff("cms.edit");
  const kind = str(fd.get("$kind"), 20);
  const payload = Object.fromEntries([...fd.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
  try {
    await shopAdmin(`cms.${kind}`, { ...payload, editor: s.email });
  } catch {
    redirect("/team/cms?fehler=1");
  }
  await audit("STAFF", s.id, `cms.${kind}`, `cms:${payload.id ?? payload.slug ?? "neu"}`);
  revalidatePath("/team/cms");
}

/** Article review: only a named reviewer can mark an article as reviewed and publish it. */
export async function reviewArticle(fd: FormData) {
  const s = await requireStaff("articles.review");
  try {
    await shopAdmin("article.publish", { type: str(fd.get("type"), 20), slug: str(fd.get("slug"), 80), reviewer: s.name, reviewerRole: "Redaktion", sources: str(fd.get("sources"), 2000).split("\n").filter(Boolean) });
  } catch {
    redirect("/team/cms?fehler=artikel");
  }
  await audit("STAFF", s.id, "article.publish", `article:${str(fd.get("slug"), 80)}`);
  revalidatePath("/team/cms");
}

export async function moderate(fd: FormData) {
  const s = await requireStaff("moderation");
  await shopAdmin("moderate", { kind: str(fd.get("kind"), 10), id: Number(fd.get("id")), decision: str(fd.get("decision"), 10), answer: str(fd.get("answer"), 2000), answeredBy: s.name });
  await audit("STAFF", s.id, "moderation", `${str(fd.get("kind"), 10)}:${fd.get("id")}`, { decision: str(fd.get("decision"), 10) });
  revalidatePath("/team/moderation");
}
