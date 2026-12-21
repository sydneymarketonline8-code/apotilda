"use client";
import { useState, type ReactNode } from "react";

/**
 * Catalogue photo from a remote URL (D33: imported through the CSV upload).
 *
 * A URL in a supplier file can be wrong, gone, or blocked by the image CSP
 * (IMAGE_CDN_HOSTS). In every one of those cases the browser fires `error` and
 * we show the drawn placeholder package instead of a broken image icon.
 */
export function RemoteProductImage({ src, alt, size, fallback }: { src: string; alt: string; size: number; fallback: ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed) return fallback;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- remote catalogue images, not optimised through next/image
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="mx-auto h-auto w-full max-w-[var(--s)] object-contain"
      style={{ ["--s" as string]: `${size}px` }}
    />
  );
}
