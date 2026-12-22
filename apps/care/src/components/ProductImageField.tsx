"use client";
import { useEffect, useRef, useState } from "react";
import { catalogImagePath } from "@pharmacy/core/product-csv";

/**
 * The product photos: up to three per product (D49, D53, D55). Each slot takes
 * either a file from this computer or a link to one.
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

/** Field names per slot, main photo first. Must match PRODUCT_IMAGE_FIELDS in core. */
const SLOTS = [
  { url: "image_url", file: "image_file", label: "Main photo" },
  { url: "image_url_2", file: "image_file_2", label: "Photo 2" },
  { url: "image_url_3", file: "image_file_3", label: "Photo 3" },
] as const;

function mb(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

function ImageSlot({
  id,
  urlName,
  fileName,
  label,
  defaultValue = "",
  urlError,
  fileError,
}: {
  id: string;
  urlName: string;
  fileName: string;
  label: string;
  defaultValue?: string;
  urlError?: string;
  fileError?: string;
}) {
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
    <div className="card p-3">
      <p className="label">{label}</p>
      <figure className="m-0 mb-2">
        {showFile ? (
          // eslint-disable-next-line @next/next/no-img-element -- the browser's own copy of the chosen file, nothing to optimise
          <img src={picked.src} alt="" width={96} height={96} className="mx-auto h-24 w-24 rounded border border-line bg-white object-contain" />
        ) : usableUrl && !failed ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote preview through our own proxy, not optimised through next/image
          <img
            src={catalogImagePath(trimmed)}
            alt=""
            width={96}
            height={96}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="mx-auto h-24 w-24 rounded border border-line bg-white object-contain"
          />
        ) : (
          <span className="mx-auto flex h-24 w-24 items-center justify-center rounded border border-line bg-canvas px-2 text-center text-xs text-ink-muted" role="img" aria-label={`No preview for ${label}`}>
            {trimmed && !usableUrl ? "Not an https address" : failed ? "Image did not load" : "Empty"}
          </span>
        )}
      </figure>

      <label htmlFor={`${id}-file`} className="sr-only">
        {label}: upload a file
      </label>
      <input
        ref={fileRef}
        id={`${id}-file`}
        name={fileName}
        type="file"
        accept={ACCEPT}
        className="field"
        aria-invalid={fileError ? true : undefined}
        aria-describedby={fileError ? `${id}-file-error` : undefined}
        onChange={(e) => choose(e.target.files?.[0])}
      />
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
          {picked.name} ({mb(picked.size)}).{" "}
          <button type="button" className="underline" onClick={clearFile}>
            Remove
          </button>
        </p>
      )}

      <label htmlFor={id} className="sr-only">
        {label}: or paste an image link
      </label>
      <input
        id={id}
        name={urlName}
        type="text"
        inputMode="url"
        className="field mt-2"
        placeholder="…or paste an image link"
        value={url}
        aria-invalid={urlError ? true : undefined}
        aria-describedby={urlError ? `${id}-error` : undefined}
        onChange={(e) => {
          setUrl(e.target.value);
          setFailed(false);
        }}
      />
      {urlError && (
        <span id={`${id}-error`} className="mt-1 block text-sm text-danger">
          {urlError}
        </span>
      )}
      {showFile && <p className="hint">The uploaded file is used instead of this link.</p>}
    </div>
  );
}

/** All three photo slots. `defaults` holds the photos the product already has, main first. */
export function ProductImageFields({ idPrefix, defaults = [], issues = [] }: { idPrefix: string; defaults?: string[]; issues?: { field: string; message: string }[] }) {
  const msg = (field: string) => issues.find((i) => i.field === field)?.message;
  return (
    <fieldset className="border-0 p-0">
      <legend className="label">
        Product photos <span className="font-normal text-ink-muted">(optional)</span>
      </legend>
      <p className="hint mb-2">
        Up to three per product. The first photo is the one shown in listings and search results; the others appear beside it on the product page. JPEG, PNG, WebP, AVIF or GIF from this computer, up to 4 MB each — big photos are scaled down and converted for the web. Leave a slot empty to skip it.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {SLOTS.map((s, i) => (
          <ImageSlot key={s.url} id={`${idPrefix}-${s.url}`} urlName={s.url} fileName={s.file} label={s.label} defaultValue={defaults[i] ?? ""} urlError={msg(s.url)} fileError={msg(s.file)} />
        ))}
      </div>
    </fieldset>
  );
}
