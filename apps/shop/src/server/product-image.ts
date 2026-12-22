import "server-only";
import { createHash } from "node:crypto";
import { eq, notInArray } from "drizzle-orm";
import { uploadedImagePath } from "@pharmacy/core/product-csv";
import { db, schema } from "@/db/client";

/**
 * Product photos uploaded in the back office (D53).
 *
 * Every upload is re-encoded here before it is stored, which is the whole point
 * of doing this server-side: it fixes the format, caps the dimensions, and drops
 * the metadata — a photo taken on a phone carries the GPS position of wherever
 * it was taken, and that has no business on a product page.
 *
 * The stored id is the sha-256 of the re-encoded bytes. The same photo uploaded
 * twice is therefore stored once, and the URL is safe to cache forever.
 */

const { productUploads, products } = schema;

/** Raster formats only. SVG can carry script and is refused, as in the proxy (D36). */
const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
export const UPLOAD_MAX_BYTES = 4_000_000;
/** Long edge after re-encoding: plenty for a product page, a fraction of a phone photo. */
const MAX_EDGE = 1600;

export interface StoredImage {
  id: string;
  path: string;
  contentType: string;
  width: number;
  height: number;
  byteSize: number;
}

/** What the magic bytes say the file is, ignoring whatever the client claimed. */
function sniff(buf: Buffer): string | null {
  if (buf.length < 16) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 3).toString("latin1") === "GIF") return "image/gif";
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (buf.subarray(4, 8).toString("latin1") === "ftyp" && /avif|av01/.test(buf.subarray(8, 16).toString("latin1"))) return "image/avif";
  return null;
}

export class ImageRejected extends Error {}

/**
 * Validates, re-encodes and stores one uploaded photo; returns where it is served.
 * Rejections are the staff member's to fix, so they carry a readable message.
 */
export async function storeUploadedImage(buf: Buffer, { originalName = "", uploadedBy = "" } = {}): Promise<StoredImage> {
  if (buf.byteLength === 0) throw new ImageRejected("The file is empty.");
  if (buf.byteLength > UPLOAD_MAX_BYTES) throw new ImageRejected(`The file is ${(buf.byteLength / 1_000_000).toFixed(1)} MB; at most 4 MB is accepted.`);
  const kind = sniff(buf);
  if (!kind || !ACCEPTED.includes(kind)) throw new ImageRejected("That file is not a JPEG, PNG, WebP, AVIF or GIF image.");

  // Imported lazily: the catalogue pages must not pull the image library into
  // their own bundle, and a deployment without it still serves the shop.
  const sharp = (await import("sharp")).default;
  let out: Buffer;
  let width = 0;
  let height = 0;
  try {
    const pipeline = sharp(buf, { animated: false }).rotate().resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true });
    const result = await pipeline.webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    out = result.data;
    width = result.info.width;
    height = result.info.height;
  } catch {
    throw new ImageRejected("The image could not be read. Please try a different file.");
  }

  const id = createHash("sha256").update(out).digest("hex");
  const d = await db();
  await d
    .insert(productUploads)
    .values({ id, contentType: "image/webp", bytes: out, byteSize: out.byteLength, width, height, originalName: originalName.slice(0, 200), uploadedBy })
    .onConflictDoNothing();
  return { id, path: uploadedImagePath(id), contentType: "image/webp", width, height, byteSize: out.byteLength };
}

export async function readUploadedImage(id: string) {
  if (!/^[0-9a-f]{64}$/.test(id)) return null;
  const d = await db();
  const [row] = await d.select().from(productUploads).where(eq(productUploads.id, id)).limit(1);
  return row ?? null;
}

/**
 * Deletes stored photos no product points at any more. Called after a product is
 * deleted, so a removed article does not leave its picture behind. Uploads are
 * shared by content hash, so only genuinely unreferenced rows go.
 */
export async function pruneUnusedUploads(): Promise<number> {
  const d = await db();
  // Every slot counts, the gallery included (D55): a product's second photo keeps
  // the file alive just as its main one does, and two products may share a file.
  const used = await d.select({ url: products.imageUrl, extra: products.extraImageUrls }).from(products);
  const ids = used
    .flatMap((r) => [r.url ?? "", ...(r.extra ?? [])])
    .map((u) => u.split("/").pop() ?? "")
    .filter((x) => /^[0-9a-f]{64}$/.test(x));
  const res = ids.length ? await d.delete(productUploads).where(notInArray(productUploads.id, ids)) : await d.delete(productUploads);
  return (res as { rowCount?: number }).rowCount ?? 0;
}
