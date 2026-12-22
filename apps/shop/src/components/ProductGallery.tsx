"use client";
import { useState, type ReactNode } from "react";

/**
 * The product photos when there is more than one (D55): one large image with a
 * row of thumbnails under it.
 *
 * Each photo can fail independently — a link can rot, a host can drop out of
 * IMAGE_CDN_HOSTS — so a failed one leaves the row instead of showing a broken
 * icon, and the drawn package appears only once every photo is gone. The
 * thumbnails are real buttons, so the gallery works from the keyboard and reads
 * correctly to a screen reader.
 */
export function ProductGallery({ images, alt, size, fallback }: { images: string[]; alt: string; size: number; fallback: ReactNode }) {
  const [chosen, setChosen] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const usable = images.filter((src) => !failed.includes(src));
  if (!usable.length) return fallback;
  const main = usable[Math.min(chosen, usable.length - 1)]!;

  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element -- catalogue images, served or proxied by us, not optimised through next/image */}
      <img
        src={main}
        alt={alt}
        width={size}
        height={size}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed((f) => [...f, main])}
        className="mx-auto h-auto w-full max-w-[var(--s)] object-contain"
        style={{ ["--s" as string]: `${size}px` }}
      />
      {usable.length > 1 && (
        <ul className="mt-3 flex flex-wrap justify-center gap-2">
          {usable.map((src, i) => (
            <li key={src}>
              <button
                type="button"
                onClick={() => setChosen(i)}
                aria-label={`Show photo ${i + 1} of ${usable.length}`}
                aria-current={src === main ? "true" : undefined}
                className={`block rounded border p-1 ${src === main ? "border-2 border-primary-700" : "border-line hover:border-primary-600"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
                <img src={src} alt="" width={56} height={56} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed((f) => [...f, src])} className="h-14 w-14 object-contain" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
