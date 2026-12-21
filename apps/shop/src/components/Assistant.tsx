"use client";
import { useState } from "react";

interface Msg {
  role: "user" | "bot";
  text: string;
  kind?: string;
  sources?: { title: string; href: string }[];
}

export function Assistant() {
  const [q, setQ] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  return (
    <div className="card mt-6 max-w-2xl p-4">
      <ol className="space-y-3" aria-live="polite" data-testid="assistant-log">
        {msgs.map((m, i) => (
          <li key={i} className={m.role === "user" ? "text-right" : ""}>
            <p className={`inline-block rounded-lg p-3 text-left ${m.role === "user" ? "bg-primary-50" : m.kind === "emergency" ? "border border-danger bg-danger-bg" : "bg-canvas"}`}>
              <span className="sr-only">{m.role === "user" ? "Your question: " : "Assistant’s answer: "}</span>
              {m.text}
            </p>
            {m.sources && m.sources.length > 0 && (
              <ul className="mt-1 text-sm">
                {m.sources.map((s) => (
                  <li key={s.href}>
                    Quelle: <a className="link" href={s.href}>{s.title}</a>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          const question = q.trim();
          if (question.length < 2) return;
          setBusy(true);
          setMsgs((m) => [...m, { role: "user", text: question }]);
          setQ("");
          const r = await fetch("/api/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: question }) });
          const d = await r.json();
          setBusy(false);
          setMsgs((m) => [...m, r.ok ? { role: "bot", text: d.text, kind: d.kind, sources: d.sources } : { role: "bot", text: d.error ?? "That did not work." }]);
        }}
      >
        <label className="label grow">
          Your question
          <input className="field" value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} data-testid="assistant-input" />
        </label>
        <button className="btn btn-primary" disabled={busy}>
          Ask
        </button>
      </form>
    </div>
  );
}
