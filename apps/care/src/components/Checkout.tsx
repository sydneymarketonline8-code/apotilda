"use client";
import { useCallback, useEffect, useState } from "react";
import { paymentMethodLabel, paymentMethods, type PaymentMethod } from "@pharmacy/core/providers";

interface Quote {
  lines: { id: string; name: string; packLabel: string; quantity: number; total: string; coldChain: boolean }[];
  subtotal: string;
  discount: string | null;
  totalCents: number;
  shipping: { id: string; label: string; description: string; fee: string; feeCents: number; available: boolean; reason: string | null }[];
  /** Offered payment methods; only "whatsapp" while CHECKOUT_MODE=whatsapp (D32). */
  paymentMethods: PaymentMethod[];
  customer: { email: string; firstName: string; lastName: string; phone: string | null } | null;
}

const steps = ["Address", "Delivery", "Payment", "Review"] as const;
const eur = (c: number) => `${(c / 100).toFixed(2).replace(".", ",")} €`;

export function Checkout() {
  const [step, setStep] = useState(0);
  const [q, setQ] = useState<Quote | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ email: "", phone: "", name: "", street: "", zip: "", city: "", packstation: "", postNumber: "", shippingMethod: "standard", paymentMethod: "card" as PaymentMethod, terms: false, health: false });
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));

  const load = useCallback(async (zip: string) => {
    const r = await fetch("/api/care/checkout/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ zip }) });
    if (r.ok) setQ(await r.json());
  }, []);
  useEffect(() => {
    load("");
  }, [load]);
  useEffect(() => {
    if (q?.customer && !f.name) setF((x) => ({ ...x, name: `${q.customer!.firstName} ${q.customer!.lastName}`, phone: q.customer!.phone ?? "" }));
  }, [q, f.name]);
  useEffect(() => {
    const first = q?.shipping.find((s) => s.available);
    if (q && !q.shipping.find((s) => s.id === f.shippingMethod)?.available && first) setF((x) => ({ ...x, shippingMethod: first.id }));
  }, [q, f.shippingMethod]);
  useEffect(() => {
    // Keep the selection inside what the server offers (WhatsApp mode has one method).
    const list = q?.paymentMethods;
    if (list?.length && !list.includes(f.paymentMethod)) setF((x) => ({ ...x, paymentMethod: list[0]! }));
  }, [q, f.paymentMethod]);
  useEffect(() => {
    document.getElementById("step-heading")?.focus();
  }, [step]);

  if (!q) return <p role="status">Loading your basket …</p>;
  if (q.lines.length === 0)
    return (
      <div className="card p-6">
        <p className="mb-3">Your basket is empty.</p>
        <a href="/" className="btn btn-primary">
          Continue shopping
        </a>
      </div>
    );

  const ship = q.shipping.find((s) => s.id === f.shippingMethod);
  const total = q.totalCents + (ship?.feeCents ?? 0);
  // The server decides which methods exist; an older cached quote falls back to all.
  const methods: PaymentMethod[] = q.paymentMethods?.length ? q.paymentMethods : paymentMethods.filter((m) => m !== "whatsapp");
  const whatsappOnly = methods.length === 1 && methods[0] === "whatsapp";

  function validate(): string | null {
    if (step === 0) {
      if (!q!.customer && !/^\S+@\S+\.\S+$/.test(f.email)) return "Please give a valid e-mail address.";
      if (!f.name.trim() || !f.street.trim() || !f.city.trim()) return "Please complete the delivery address.";
      if (!/^\d{5}$/.test(f.zip)) return "Please give a five-digit postcode.";
    }
    if (step === 1 && f.shippingMethod === "packstation" && (!f.packstation || !f.postNumber)) return "Please give the parcel locker number and your post number.";
    return null;
  }

  async function next() {
    const v = validate();
    setErr(v);
    if (v) return;
    if (step === 0) await load(f.zip);
    setStep((s) => Math.min(3, s + 1));
  }

  async function submit() {
    setErr(null);
    if (!f.terms) return setErr("Please accept the terms and conditions.");
    setBusy(true);
    const r = await fetch("/api/care/checkout/order", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: q!.customer ? null : f.email,
        phone: f.phone || null,
        address: { name: f.name, street: f.street, zip: f.zip, city: f.city, country: "DE", ...(f.shippingMethod === "packstation" ? { packstation: f.packstation, postNumber: f.postNumber } : {}) },
        shippingMethod: f.shippingMethod,
        paymentMethod: f.paymentMethod,
        termsAccepted: f.terms,
      }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error ?? "The order could not be completed.");
    window.location.assign(`/kasse/bestaetigung?ref=${encodeURIComponent(d.ref)}${d.guestToken ? `&t=${encodeURIComponent(d.guestToken)}` : ""}`);
  }

  const input = (k: keyof typeof f, label: string, opts: { type?: string; auto?: string; req?: boolean; hint?: string } = {}) => (
    <div>
      <label htmlFor={`co-${k}`} className="label">
        {label}
        {opts.req === false ? <span className="font-normal text-ink-muted"> (optional)</span> : <span aria-hidden="true"> *</span>}
      </label>
      <input id={`co-${k}`} type={opts.type ?? "text"} autoComplete={opts.auto} className="field" value={String(f[k])} onChange={(e) => set(k, e.target.value)} aria-describedby={opts.hint ? `co-${k}-hint` : undefined} />
      {opts.hint && (
        <p id={`co-${k}-hint`} className="hint mt-1">
          {opts.hint}
        </p>
      )}
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="card p-5">
        <ol className="mb-5 flex flex-wrap gap-2" aria-label="Steps">
          {steps.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined} className={`badge ${i === step ? "bg-primary-700 text-white" : i < step ? "badge-neutral" : "text-ink-muted"}`}>
              {i + 1}. {s}
            </li>
          ))}
        </ol>
        <h2 id="step-heading" tabIndex={-1} className="mb-4 text-xl font-bold outline-none">
          {steps[step]}
        </h2>
        {err && (
          <p role="alert" className="mb-4 rounded border border-danger bg-danger-bg p-3 text-danger">
            {err}
          </p>
        )}
        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {!q.customer && (
              <div className="sm:col-span-2">
                {input("email", "E-mail address", { type: "email", auto: "email", hint: "You are ordering as a guest. Create an account to keep your order history." })}
                <p className="mt-1 text-sm">
                  <a className="link" href="/anmelden?next=/kasse">
                    Sign in
                  </a>
                </p>
              </div>
            )}
            <div className="sm:col-span-2">{input("name", "First and last name", { auto: "name" })}</div>
            <div className="sm:col-span-2">{input("street", "Street and house number", { auto: "street-address" })}</div>
            {input("zip", "Postcode", { auto: "postal-code" })}
            {input("city", "Town or city", { auto: "address-level2" })}
            <div className="sm:col-span-2">
              {input("phone", "Phone number", { type: "tel", auto: "tel", req: false, hint: "Only for questions about your order." })}
            </div>
          </div>
        )}

        {step === 1 && (
          <fieldset>
            <legend className="sr-only">Versandart</legend>
            <ul className="space-y-2">
              {q.shipping.map((s) => (
                <li key={s.id}>
                  <label className={`card flex min-h-[56px] items-start gap-3 p-3 ${s.available ? "cursor-pointer" : "opacity-60"}`}>
                    <input type="radio" name="ship" value={s.id} disabled={!s.available} checked={f.shippingMethod === s.id} onChange={() => set("shippingMethod", s.id)} className="mt-1 h-5 w-5" />
                    <span className="flex-1">
                      <span className="block font-bold">
                        {s.label} – {s.fee}
                      </span>
                      <span className="block text-sm">{s.available ? s.description : s.reason}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {f.shippingMethod === "packstation" && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {input("packstation", "Parcel locker number")}
                {input("postNumber", "Post number")}
              </div>
            )}
          </fieldset>
        )}

        {step === 2 && (
          <fieldset>
            <legend className="sr-only">Zahlungsart</legend>
            <ul className="grid gap-2 sm:grid-cols-2">
              {methods.map((m) => (
                <li key={m}>
                  <label className="card flex min-h-[56px] cursor-pointer items-center gap-3 p-3">
                    <input type="radio" name="pay" value={m} checked={f.paymentMethod === m} onChange={() => set("paymentMethod", m)} className="h-5 w-5" />
                    {paymentMethodLabel[m]}
                  </label>
                </li>
              ))}
            </ul>
            {whatsappOnly ? (
              <p className="hint mt-3">
                No online payment is taken. After you submit, you receive an order summary to send us by WhatsApp. We agree payment and the delivery date with you there.
              </p>
            ) : (
              <p className="hint mt-3">Test payment (mock) – no money moves.</p>
            )}
          </fieldset>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <dl className="grid gap-2 sm:grid-cols-[10rem_1fr]">
              <dt className="font-bold">Delivery address</dt>
              <dd>
                {f.name}, {f.street}, {f.zip} {f.city}
                {f.shippingMethod === "packstation" ? ` · Packstation ${f.packstation}` : ""}
              </dd>
              <dt className="font-bold">Delivery</dt>
              <dd>{ship?.label}</dd>
              <dt className="font-bold">Payment</dt>
              <dd>{paymentMethodLabel[f.paymentMethod]}</dd>
            </dl>
            {whatsappOnly && (
              <p role="status" className="rounded border border-primary-600 bg-primary-50 p-3">
                <strong>Confirmation by WhatsApp:</strong> In the next step WhatsApp opens with your order summary already filled in. Your order becomes binding only once you have sent us
                that message.
              </p>
            )}
            <label className="flex items-start gap-3">
              <input type="checkbox" checked={f.terms} onChange={(e) => set("terms", e.target.checked)} className="mt-1 h-5 w-5" />
              <span>
                I have read the{" "}
                <a href="/agb" className="link" target="_blank">
                  terms and conditions
                </a>{" "}
                and the{" "}
                <a href="/widerruf" className="link" target="_blank">
                  withdrawal policy
                </a>{" "}
                .
              </span>
            </label>
          </div>
        )}

        <div className="mt-6 flex flex-wrap justify-between gap-3">
          {step > 0 ? (
            <button type="button" className="btn btn-secondary" onClick={() => setStep(step - 1)}>
              Back
            </button>
          ) : (
            <a href="/warenkorb" className="btn btn-secondary">
              To the basket
            </a>
          )}
          {step < 3 ? (
            <button type="button" className="btn btn-primary" onClick={next}>
              Next
            </button>
          ) : (
            <button type="button" className="btn btn-cta" onClick={submit} disabled={busy}>
              Order with obligation to pay
            </button>
          )}
        </div>
      </div>
      <aside className="card h-fit p-4" aria-label="Order summary">
        <h2 className="mb-2 font-bold">Your order</h2>
        <ul className="mb-3 space-y-1 text-[0.9375rem]">
          {q.lines.map((l) => (
            <li key={l.id} className="flex justify-between gap-2">
              <span>
                {l.quantity} × {l.name}, {l.packLabel}
              </span>
              <span className="shrink-0">{l.total}</span>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t border-line pt-2">
          <dt>Subtotal</dt>
          <dd>{q.subtotal}</dd>
          {q.discount && (
            <>
              <dt>Voucher</dt>
              <dd>−{q.discount}</dd>
            </>
          )}
          <dt>Delivery</dt>
          <dd>{ship?.fee ?? "–"}</dd>
          <dt className="font-bold">Total</dt>
          <dd className="font-bold">{eur(total)}</dd>
        </dl>
        <p className="hint mt-1">inkl. MwSt.</p>
      </aside>
    </div>
  );
}
