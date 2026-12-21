"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CART_EVENT } from "@pharmacy/ui/CartBadge";

async function post(body: unknown) {
  const r = await fetch("/api/cart", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const d = (await r.json().catch(() => ({}))) as { error?: string };
  return r.ok ? null : (d.error ?? "That did not work.");
}

export function CartLineControls({ id, quantity, max, name }: { id: string; quantity: number; max: number; name: string }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  async function set(q: number) {
    const e = await post({ action: "set", id, quantity: q });
    setErr(e);
    window.dispatchEvent(new Event(CART_EVENT));
    router.refresh();
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <label htmlFor={`q-${id}`} className="sr-only">
        Quantity for {name}
      </label>
      <select id={`q-${id}`} className="field w-20" value={quantity} onChange={(e) => set(Number(e.target.value))}>
        {Array.from({ length: Math.max(max, quantity) }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <button type="button" className="btn btn-ghost" onClick={() => set(0)}>
        Entfernen<span className="sr-only">: {name}</span>
      </button>
      {err && (
        <p role="alert" className="w-full text-sm text-danger">
          {err}
        </p>
      )}
    </div>
  );
}

export function CouponForm({ current }: { current: string | null }) {
  const router = useRouter();
  const [code, setCode] = useState(current ?? "");
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const er = await post({ action: "coupon", code: code.trim() || null });
        setErr(er);
        if (!er) {
          window.dispatchEvent(new Event(CART_EVENT));
          router.refresh();
        }
      }}
    >
      <label htmlFor="coupon" className="label">
        Gutscheincode
      </label>
      <div className="flex gap-2">
        <input id="coupon" className="field" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" aria-describedby={err ? "coupon-err" : undefined} />
        <button className="btn btn-secondary">Redeem</button>
      </div>
      {err && (
        <p id="coupon-err" role="alert" className="mt-1 text-sm text-danger">
          {err}
        </p>
      )}
    </form>
  );
}
