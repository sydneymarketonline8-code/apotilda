"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { zoneOf } from "@pharmacy/core/zones";
import { Icon } from "./Icon";

interface Suggestion {
  kind: "product" | "category" | "brand" | "article" | "term";
  label: string;
  href: string;
  meta?: string;
}
const kindLabel: Record<Suggestion["kind"], string> = {
  product: "Product",
  category: "Category",
  brand: "Brand",
  article: "Guide",
  term: "Search",
};

/** ARIA 1.2 combobox with listbox autocomplete. Keystroke suggestions use POST so partial terms never appear in access logs. */
export function SearchBox({ initial = "" }: { initial?: string }) {
  const [q, setQ] = useState(initial);
  const [fetched, setItems] = useState<Suggestion[]>([]);
  // Suggestions only apply to terms of two or more characters.
  const items = q.trim().length < 2 ? [] : fetched;
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const listId = useId();
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = window.setTimeout(async () => {
      abort.current?.abort();
      abort.current = new AbortController();
      try {
        const r = await fetch("/api/search/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q }), signal: abort.current.signal });
        if (r.ok) {
          const data = (await r.json()) as { items: Suggestion[] };
          setItems(data.items);
          setOpen(true);
          setActive(-1);
        }
      } catch {
        /* aborted */
      }
    }, 150);
    return () => window.clearTimeout(t);
  }, [q]);

  function nav(href: string) {
    // Soft navigation inside this app, full navigation across the shop/care boundary.
    if (zoneOf(href) === process.env.NEXT_PUBLIC_ZONE) router.push(href);
    else window.location.assign(href);
  }
  function go(s?: Suggestion) {
    setOpen(false);
    if (s) nav(s.href);
    else if (q.trim()) nav(`/suche?q=${encodeURIComponent(q.trim())}`);
  }

  return (
    <form
      role="search"
      className="relative w-full"
      onSubmit={(e) => {
        e.preventDefault();
        go(active >= 0 ? items[active] : undefined);
      }}
    >
      <label htmlFor="site-search" className="sr-only">
        Search for a product, brand or article number
      </label>
      <div className="flex">
        <input
          id="site-search"
          type="search"
          role="combobox"
          aria-expanded={open && items.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          className="field rounded-r-none border-r-0 text-base"
          placeholder="Product, brand or article number"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => items.length && setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(items.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(-1, a - 1));
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        <button type="submit" className="btn btn-primary rounded-l-none px-4" aria-label="Search">
          <Icon name="search" />
        </button>
      </div>
      {open && items.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Suggestions" className="card absolute inset-x-0 top-full z-50 mt-1 max-h-[70vh] overflow-auto py-1 shadow-lg">
          {items.map((s, i) => (
            <li
              key={`${s.kind}-${s.href}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 ${i === active ? "bg-primary-50" : ""}`}
              onMouseDown={(e) => {
                e.preventDefault();
                go(s);
              }}
            >
              <span>{s.label}</span>
              <span className="shrink-0 text-sm text-ink-muted">{s.meta ?? kindLabel[s.kind]}</span>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
