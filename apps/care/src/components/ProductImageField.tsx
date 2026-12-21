"use client";
import { useEffect, useRef, useState } from "react";
import { catalogImagePath } from "@pharmacy/core/product-csv";

/**
 * The product photo field: upload a file from this computer, or paste a link
 * to one (D49, D53).
 *
 * A chosen file is previewed from the browser's own copy of it, so nothing
 * leaves the computer until the form is saved. A pasted link is previewed
 * through the catalogue's image proxy (D36), the same path the storefront
 * uses, so what is shown here is exactly what a customer will get: an address
 * the proxy refuses — wrong host, not an image, gone — falls back to the
 * placeholder instead of pretending the picture works.
 */

const MAX_BYTES = 4_000_000;
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/gif";

function mb(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export function ProductImageField({ id, defaultValue = "", describedBy, fileError }: { id: string; defaultValue?: string; describedBy?: string; fileError?: string }) {
  const [url, setUrl] = useState(defaultValue);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<{ name: string; size: number; src: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // The object URL is this page's handle on the chosen file; without the
  // release the file stays in memory for as long as the page is open.
  useEffect(() => {
    if (!picked) return;
    const { src } = picked;
    return () => URL.revokeObjectURL(src);
  }, [picked]);

  const trimmed = url.trim();
  const usableUrl = /^https:\/\/\S+$/i.test(trimmed) || trimmed.startsWith("/api/catalog/bild/");
  const tooBig = !!picked && picked.size > MAX_BYTES;
  const showFile = !!picked && !tooBig;

  function choose(file: File | undefined) {
    setPicked(file ? { name: file.name, size: file.size, src: URL.createObjectURL(file) } : null);
  }

  function clearFile() {
    if (fileRef.current) fileRef.current.value = "";
    choose(undefined);
  }

  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="min-w-[16rem] grow space-y-3">
        <div>
          <label htmlFor={`${id}-file`} className="label">
            Product image <span className="font-normal text-ink-muted">(optional)</span>
          </label>
          <input
            ref={fileRef}
            id={`${id}-file`}
            name="image_file"
            type="file"
            accept={ACCEPT}
            className="field"
            aria-invalid={fileError ? true : undefined}
            aria-describedby={fileError ? `${id}-file-error ${id}-file-hint` : `${id}-file-hint`}
            onChange={(e) => choose(e.target.files?.[0])}
          />
          <p id={`${id}-file-hint`} className="hint">
            Upload a JPEG, PNG, WebP, AVIF or GIF from this computer, up to 4 MB. Big photos are scaled down and converted for the web.
          </p>
          {fileError && (
            <span id={`${id}-file-error`} className="mt-1 block text-sm text-danger">
              {fileError}
            </span>
          )}
          {tooBig && picked && (
            <p role="alert" className="hint text-danger">
              {picked.name} is {mb(picked.size)} — larger than the 4 MB limit. Please choose a smaller file.
            </p>
          )}
          {showFile && (
            <p className="hint">
              Selected: {picked.name} ({mb(picked.size)}).{" "}
              <button type="button" className="underline" onClick={clearFile}>
                Remove
              </button>
            </p>
          )}
        </div>
        <div>
          <label htmlFor={id} className="label">
            …or paste an image link
          </label>
          <input
            id={id}
            name="image_url"
            type="text"
            inputMode="url"
            className="field"
            placeholder="https://example.org/photo.jpg"
            value={url}
            aria-describedby={describedBy}
            onChange={(e) => {
              setUrl(e.target.value);
              setFailed(false);
            }}
          />
          <p className="hint">{showFile ? "An uploaded file is used instead of this link." : "Paste a direct link to an image. Leave both empty to use the drawn placeholder."}</p>
        </div>
      </div>
      <figure className="m-0 w-28 shrink-0">
        {showFile ? (
          // eslint-disable-next-line @next/next/no-img-element -- the browser's own copy of the chosen file, nothing to optimise
          <img src={picked.src} alt="" width={112} height={112} decoding="async" className="h-28 w-28 rounded border border-line bg-white object-contain" />
        ) : usableUrl && !failed ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote preview through our own proxy, not optimised through next/image
          <img
            src={catalogImagePath(trimmed)}
            alt=""
            width={112}
            height={112}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-28 w-28 rounded border border-line bg-white object-contain"
          />
        ) : (
          <span className="flex h-28 w-28 items-center justify-center rounded border border-line bg-canvas px-2 text-center text-xs text-ink-muted" role="img" aria-label="No image preview">
            {trimmed && !usableUrl ? "Not an https address" : failed ? "Image did not load" : "No image"}
          </span>
        )}
        <figcaption className="mt-1 text-center text-xs text-ink-muted">Preview</figcaption>
      </figure>
    </div>
  );
}
