"use client";
import { useState, type ReactNode } from "react";

/**
 * Progressive form helper: posts fields as JSON (checkboxes → boolean) to an
 * API route, shows the server's error message, then redirects.
 *
 * The <form> carries method="post" even though the fetch does the real work:
 * without it a submit before hydration falls back to a GET, which would put
 * the password in the URL, the history and every access log.
 */
export function JsonForm({ action, children, redirectTo, submitLabel, className, transform }: { action: string; children: ReactNode; redirectTo?: string; submitLabel: string; className?: string; transform?: (data: Record<string, unknown>) => Record<string, unknown> }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      method="post"
      className={className ?? "space-y-4"}
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const form = e.currentTarget;
        const data: Record<string, unknown> = {};
        for (const el of Array.from(form.elements) as HTMLInputElement[]) {
          if (!el.name) continue;
          if (el.type === "checkbox") data[el.name] = el.name === "terms" ? (el.checked ? "on" : "") : el.checked;
          else if (el.type === "radio") {
            if (el.checked) data[el.name] = el.value;
          } else data[el.name] = el.value;
        }
        const r = await fetch(action, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(transform ? transform(data) : data) });
        const d = (await r.json().catch(() => ({}))) as { error?: string; redirect?: string };
        setBusy(false);
        if (!r.ok) {
          setErr(d.error ?? "That did not work.");
          form.querySelector<HTMLElement>("[data-error]")?.focus();
          return;
        }
        window.location.assign(d.redirect ?? redirectTo ?? "/konto");
      }}
    >
      {err && (
        <p data-error tabIndex={-1} role="alert" className="rounded border border-danger bg-danger-bg p-3 text-danger">
          {err}
        </p>
      )}
      {children}
      <button className="btn btn-primary" disabled={busy}>
        {busy ? "Please wait …" : submitLabel}
      </button>
    </form>
  );
}

export function Field({ label, name, type = "text", autoComplete, required, hint, defaultValue }: { label: string; name: string; type?: string; autoComplete?: string; required?: boolean; hint?: string; defaultValue?: string }) {
  return (
    <div>
      <label htmlFor={name} className="label">
        {label}
        {required ? <span aria-hidden="true"> *</span> : <span className="font-normal text-ink-muted"> (optional)</span>}
      </label>
      <input id={name} name={name} type={type} autoComplete={autoComplete} required={required} defaultValue={defaultValue} className="field" aria-describedby={hint ? `${name}-hint` : undefined} />
      {hint && (
        <p id={`${name}-hint`} className="hint mt-1">
          {hint}
        </p>
      )}
    </div>
  );
}
