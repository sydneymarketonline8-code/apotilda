"use client";
import { useState } from "react";
import { CART_EVENT } from "@pharmacy/ui/CartBadge";
import { Icon } from "@pharmacy/ui/Icon";

export function AddToCartButton({ id, disabled, compact, label, max }: { id: string; disabled?: boolean; compact?: boolean; label?: string; max?: number }) {
  const [qty, setQty] = useState(1);
  const [state, setState] = useState<{ kind: "idle" | "busy" | "ok" | "error"; msg?: string }>({ kind: "idle" });

  async function add() {
    setState({ kind: "busy" });
    const r = await fetch("/api/cart", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "add", id, quantity: qty }) });
    if (r.ok) {
      setState({ kind: "ok", msg: "Added to your basket." });
      window.dispatchEvent(new Event(CART_EVENT));
    } else {
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      setState({ kind: "error", msg: d.error ?? "That did not work." });
    }
  }

  return (
    <div>
      <div className="flex gap-2">
        {!compact && max ? (
          <>
            <label htmlFor={`qty-${id}`} className="sr-only">
              Quantity
            </label>
            <select id={`qty-${id}`} className="field w-20" value={qty} onChange={(e) => setQty(Number(e.target.value))}>
              {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </>
        ) : null}
        <button type="button" className="btn btn-cta flex-1" onClick={add} disabled={disabled || state.kind === "busy"} aria-label={compact ? label : undefined}>
          <Icon name="cart" size={20} />
          {compact ? <span aria-hidden="true">Add to basket</span> : "Add to basket"}
        </button>
      </div>
      <p role="status" aria-live="polite" className={`mt-1 min-h-[1.5em] text-sm ${state.kind === "error" ? "text-danger" : "text-ok"}`}>
        {state.msg ?? ""}
      </p>
    </div>
  );
}
