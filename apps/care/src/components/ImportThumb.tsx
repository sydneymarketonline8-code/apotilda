"use client";
import { useState } from "react";

/**
 * Thumbnail of a product photo in the import preview (D33). A URL that does not
 * load — wrong address, gone, or blocked by the image CSP — falls back to the
 * same placeholder the shop shows, so the preview tells the truth about what
 * customers will see.
 */
export function ImportThumb({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className="flex h-12 w-12 items-center justify-center rounded border border-line bg-canvas text-[0.625rem] text-ink-muted" role="img" aria-label="Placeholder illustration">
        Placeholder
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- remote preview image, not optimised through next/image
    <img src={src} alt={alt} width={48} height={48} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="h-12 w-12 rounded border border-line object-contain" />
  );
}
