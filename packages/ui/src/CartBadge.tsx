"use client";
import Link from "./ZoneLink";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";

export const CART_EVENT = "cart:changed";

/** Cart link with count and total, refreshed on the `cart:changed` event. */
export function CartBadge({ variant = "header" }: { variant?: "header" | "bar" }) {
  const [s, setS] = useState<{ count: number; total: string } | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/cart", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { count: number; totalFormatted: string } | null) => alive && d && setS({ count: d.count, total: d.totalFormatted }))
        .catch(() => undefined);
    load();
    window.addEventListener(CART_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(CART_EVENT, load);
    };
  }, []);
  const count = s?.count ?? 0;
  // Accessible name is real text (no aria-label), so it always matches what is visible.
  const details = `, ${count} ${count === 1 ? "item" : "items"}${s ? `, ${s.total}` : ""}`;
  if (variant === "bar")
    return (
      <Link href="/warenkorb" className="relative flex flex-col items-center justify-center text-xs">
        <Icon name="cart" />
        <span>Basket</span>
        <span className="sr-only">{details}</span>
        {count > 0 && <span aria-hidden="true" className="absolute right-1 top-0 min-w-5 rounded-full bg-accent-600 px-1 text-center text-xs font-bold text-white">{count}</span>}
      </Link>
    );
  return (
    <Link href="/warenkorb" className="relative inline-flex min-h-[44px] items-center gap-2 rounded px-2 hover:bg-canvas">
      <span className="sr-only">Basket{details}</span>
      <span className="relative" aria-hidden="true">
        <Icon name="cart" />
        {count > 0 && <span className="absolute -right-2 -top-2 min-w-5 rounded-full bg-accent-600 px-1 text-center text-xs font-bold text-white">{count}</span>}
      </span>
      <span aria-hidden="true" className="hidden min-w-[4.5rem] text-left leading-tight xl:inline">
        <span className="block text-sm text-ink-muted">Basket</span>
        <span className="block font-bold">{s?.total ?? " "}</span>
      </span>
    </Link>
  );
}
