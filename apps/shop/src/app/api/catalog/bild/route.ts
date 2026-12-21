import { NextResponse } from "next/server";
import { isAllowedImageUrl, parseImageHosts } from "@pharmacy/core/product-csv";

/**
 * First-party proxy for catalogue photos (D36).
 *
 * Imported products carry a photo URL on a supplier CDN (CSV column `image_url`).
 * Loading it directly in the browser would make the visitor's device contact a
 * foreign host from a product page — and product pages of medicines are health
 * pages, where no third-party request may ever happen (section 11.5, D25). The
 * host would learn the IP address and, from the image path, which medicine was
 * being looked at.
 *
 * So the server fetches the photo instead and serves it from our own origin.
 * Only https hosts listed in IMAGE_CDN_HOSTS are fetched; anything else, any
 * non-image response and anything too large is refused, and the page then shows
 * the drawn placeholder package.
 */
export const dynamic = "force-dynamic";

const MAX_BYTES = 5_000_000;
// No SVG: it can carry script, and serving it from our own origin would run that
// script in our origin. Raster formats only.
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("u") ?? "";
  if (!isAllowedImageUrl(raw, parseImageHosts(process.env.IMAGE_CDN_HOSTS))) {
    return NextResponse.json({ error: "That image source is not allowed." }, { status: 400 });
  }
  let upstream: Response;
  try {
    upstream = await fetch(raw, {
      // No cookies, no referrer: the supplier learns nothing about the visitor.
      redirect: "follow",
      referrerPolicy: "no-referrer",
      headers: { accept: ALLOWED_TYPES.join(", ") },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "Image could not be reached." }, { status: 502 });
  }
  const type = (upstream.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const length = Number(upstream.headers.get("content-length") ?? 0);
  if (!upstream.ok || !ALLOWED_TYPES.includes(type) || length > MAX_BYTES) {
    return NextResponse.json({ error: "Image not available." }, { status: 502 });
  }
  const buf = Buffer.from(await upstream.arrayBuffer());
  if (buf.byteLength > MAX_BYTES) return NextResponse.json({ error: "Image too large." }, { status: 502 });
  return new NextResponse(buf, {
    headers: {
      "content-type": type,
      "content-length": String(buf.byteLength),
      // Catalogue photos rarely change; caching keeps the supplier out of the request path.
      "cache-control": "public, max-age=86400, stale-while-revalidate=604800",
      "x-content-type-options": "nosniff",
      // Hardening: the bytes come from outside, so they get no powers of their own.
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
