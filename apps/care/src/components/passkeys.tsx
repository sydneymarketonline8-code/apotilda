"use client";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { useState } from "react";

async function call(step: string, response?: unknown) {
  const r = await fetch("/api/care/passkey", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step, response }) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error ?? "Error");
  return d;
}

export function PasskeyLogin({ next }: { next: string }) {
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={async () => {
          setErr(null);
          try {
            const opts = await call("login-options");
            await call("login-verify", await startAuthentication({ optionsJSON: opts }));
            window.location.assign(next);
          } catch (e) {
            setErr(e instanceof Error ? e.message : "Signing in with a passkey did not work.");
          }
        }}
      >
        Sign in with a passkey
      </button>
      {err && (
        <p role="alert" className="mt-2 text-danger">
          {err}
        </p>
      )}
    </div>
  );
}

export function PasskeyRegister() {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={async () => {
          try {
            const opts = await call("register-options");
            await call("register-verify", await startRegistration({ optionsJSON: opts }));
            setMsg("Passkey saved.");
          } catch (e) {
            setMsg(e instanceof Error ? e.message : "The passkey could not be created.");
          }
        }}
      >
        Add a passkey
      </button>
      {msg && (
        <p role="status" className="mt-2">
          {msg}
        </p>
      )}
    </div>
  );
}
