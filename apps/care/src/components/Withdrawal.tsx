"use client";
import { useState } from "react";

type Data = { name: string; email: string; orderRef: string; statement: string };

/** Two steps as required by § 356a BGB: enter details → confirm. */
export function Withdrawal() {
  const [data, setData] = useState<Data>({ name: "", email: "", orderRef: "", statement: "" });
  const [preview, setPreview] = useState<Data | null>(null);
  const [done, setDone] = useState<{ ref: string; at: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function send(step: "review" | "confirm") {
    setErr(null);
    const r = await fetch("/api/care/withdrawal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step, ...data }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(d.error ?? "Please check your entries.");
    if (step === "review") setPreview(d.preview);
    else setDone({ ref: d.ref, at: d.confirmedAtText });
  }

  if (done)
    return (
      <div role="status" className="card border-ok p-5">
        <h2 className="mb-2 text-xl font-bold">Withdrawal received</h2>
        <p>
          We received your withdrawal on <strong data-testid="withdrawal-time">{done.at}</strong> (reference <strong>{done.ref}</strong>).
        </p>
        <p>We have sent an acknowledgement to {data.email} gesendet.</p>
      </div>
    );

  if (preview)
    return (
      <div className="card space-y-3 p-5">
        <h2 className="text-xl font-bold">Step 2 of 2: check your entries</h2>
        <dl className="grid gap-2 sm:grid-cols-[10rem_1fr]">
          <dt className="font-bold">Name</dt>
          <dd>{preview.name}</dd>
          <dt className="font-bold">E-mail</dt>
          <dd>{preview.email}</dd>
          <dt className="font-bold">Order</dt>
          <dd>{preview.orderRef || "–"}</dd>
          <dt className="font-bold">Statement</dt>
          <dd>{preview.statement}</dd>
        </dl>
        {err && (
          <p role="alert" className="text-danger">
            {err}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-secondary" onClick={() => setPreview(null)}>
            Change
          </button>
          <button type="button" className="btn btn-cta" onClick={() => send("confirm")}>
            Confirm withdrawal
          </button>
        </div>
      </div>
    );

  const field = (k: keyof Data, label: string, type = "text", auto?: string, optional = false) => (
    <div>
      <label htmlFor={`w-${k}`} className="label">
        {label}
        {optional ? <span className="font-normal text-ink-muted"> (optional)</span> : <span aria-hidden="true"> *</span>}
      </label>
      {k === "statement" ? (
        <textarea id={`w-${k}`} className="field" rows={3} value={data[k]} onChange={(e) => setData({ ...data, [k]: e.target.value })} />
      ) : (
        <input id={`w-${k}`} type={type} autoComplete={auto} className="field" value={data[k]} onChange={(e) => setData({ ...data, [k]: e.target.value })} />
      )}
    </div>
  );
  return (
    <form
      className="card space-y-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        send("review");
      }}
    >
      <h2 className="text-xl font-bold">Step 1 of 2: your details</h2>
      {field("name", "Name", "text", "name")}
      {field("email", "E-mail address for the acknowledgement", "email", "email")}
      {field("orderRef", "Order number", "text", "off", true)}
      {field("statement", "Statement / articles concerned", "text", undefined, true)}
      <p className="hint">Note: sealed articles that are not suitable for return on hygiene grounds are excluded from withdrawal once opened. We will still accept your withdrawal and review it.</p>
      {err && (
        <p role="alert" className="text-danger">
          {err}
        </p>
      )}
      <button className="btn btn-primary">Continue to confirmation</button>
    </form>
  );
}
