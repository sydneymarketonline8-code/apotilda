import { NextResponse } from "next/server";
import { ImageRejected, storeUploadedImage, UPLOAD_MAX_BYTES } from "@/server/product-image";
import { assertInternal } from "@/server/security";

/**
 * Receives one product photo from the back office (D53).
 *
 * The bytes arrive raw rather than as JSON: base64 would inflate a 4 MB photo to
 * nearly 7 MB on a service-to-service hop for no gain. The caller is apps/care,
 * authenticated with the internal token like every other internal route; the
 * staff permission check happens there, before the file is sent.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const denied = assertInternal(req);
  if (denied) return denied;

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > UPLOAD_MAX_BYTES) return NextResponse.json({ error: "The file is larger than 4 MB." }, { status: 413 });

  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.byteLength > UPLOAD_MAX_BYTES) return NextResponse.json({ error: "The file is larger than 4 MB." }, { status: 413 });

  try {
    const stored = await storeUploadedImage(buf, {
      originalName: req.headers.get("x-file-name") ?? "",
      uploadedBy: req.headers.get("x-changed-by") ?? "",
    });
    return NextResponse.json(stored, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    // A rejected file is a normal outcome of someone picking the wrong thing, so
    // it comes back as a message for the form rather than as a server error.
    if (e instanceof ImageRejected) return NextResponse.json({ error: e.message }, { status: 422 });
    throw e;
  }
}
