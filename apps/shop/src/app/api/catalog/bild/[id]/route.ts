import { NextResponse } from "next/server";
import { readUploadedImage } from "@/server/product-image";

/**
 * Serves a product photo uploaded in the back office (D53).
 *
 * The sibling route without an id proxies photos that live on someone else's
 * server (D36); this one serves bytes we stored ourselves. The id is the
 * sha-256 of those bytes, so the answer for a given URL can never change: the
 * visitor's own browser may keep it for a year. Shared caches keep it for a
 * day only, so a photo deleted with its product stops being served from the
 * edge within a day instead of outliving it. The response carries the same
 * hardening as the proxy: the bytes were uploaded by a person and get no powers
 * of their own.
 */
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await readUploadedImage(id);
  if (!row) return NextResponse.json({ error: "Image not found." }, { status: 404 });
  return new NextResponse(new Uint8Array(row.bytes), {
    headers: {
      "content-type": row.contentType,
      "content-length": String(row.byteSize),
      "cache-control": "public, max-age=31536000, s-maxage=86400, immutable",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
