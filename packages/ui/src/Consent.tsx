"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isSensitiveRoute } from "@pharmacy/core/sensitive-routes";

/**
 * Cookie consent (section 11.6). "Ablehnen" and "Akzeptieren" have equal
 * weight. Nothing optional loads before consent. Optional third-party scripts
 * never load on health pages, even after consent. Cookieless first-party
 * page counting runs on non-health pages only and sends no identifiers.
 */
export const CONSENT_COOKIE = "consent";
export const OPEN_CONSENT_EVENT = "consent:open";

type Consent = { v: 1; statistics: boolean; marketing: boolean; ts: string };

function readConsent(): Consent | null {
  const m = document.cookie.match(/(?:^|; )consent=([^;]+)/);
  if (!m) return null;
  try {
    return JSON.parse(decodeURIComponent(m[1]!)) as Consent;
  } catch {
    return null;
  }
}
function writeConsent(c: Consent) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(c))}; Path=/; Max-Age=${60 * 60 * 24 * 180}; SameSite=Lax${secure}`;
}

export function ConsentManager({ thirdPartyScripts = [], forceSensitive = false }: { thirdPartyScripts?: string[]; forceSensitive?: boolean }) {
  const [consent, setConsent] = useState<Consent | null>(null);
  const [show, setShow] = useState(false);
  const [details, setDetails] = useState(false);
  const [stat, setStat] = useState(false);
  const [mkt, setMkt] = useState(false);
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  // A page may also mark itself with <span data-sensitive-page hidden /> when its URL alone does not say so.
  // Evaluated inside each effect (after the new page is in the DOM), never during server rendering.
  const isSensitivePage = () => forceSensitive || isSensitiveRoute(pathname) || !!document.querySelector("[data-sensitive-page]");

  useEffect(() => {
    const c = readConsent();
    // The consent cookie is client-only state; reading it after hydration avoids a server/client mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConsent(c);
    setShow(!c);
    const open = () => {
      const cur = readConsent();
      setStat(cur?.statistics ?? false);
      setMkt(cur?.marketing ?? false);
      setDetails(true);
      setShow(true);
    };
    window.addEventListener(OPEN_CONSENT_EVENT, open);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, open);
  }, []);

  useEffect(() => {
    if (show) ref.current?.querySelector<HTMLElement>("h2")?.focus();
  }, [show]);

  // Cookieless first-party page count (no cookies, no IP stored, no query string).
  useEffect(() => {
    if (isSensitivePage()) return;
    const body = JSON.stringify({ path: pathname });
    navigator.sendBeacon?.("/api/metrics", new Blob([body], { type: "application/json" }));
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Optional third-party scripts: only after explicit marketing consent and never on health pages.
  useEffect(() => {
    if (!consent?.marketing || isSensitivePage()) return;
    const added: HTMLScriptElement[] = [];
    for (const src of thirdPartyScripts) {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      document.head.appendChild(s);
      added.push(s);
    }
    return () => added.forEach((s) => s.remove());
  }, [consent, pathname, thirdPartyScripts]); // eslint-disable-line react-hooks/exhaustive-deps

  function save(c: Omit<Consent, "v" | "ts">) {
    const full: Consent = { v: 1, ts: new Date().toISOString(), ...c };
    writeConsent(full);
    setConsent(full);
    setShow(false);
    setDetails(false);
  }

  if (!show) return null;
  return (
    <div ref={ref} role="region" aria-labelledby="consent-title" className="fixed inset-x-0 bottom-16 z-[60] max-h-[70vh] overflow-y-auto border-t border-line-strong bg-white p-4 shadow-[0_-4px_16px_rgba(0,0,0,0.12)] lg:bottom-0">
      <div className="container-page">
        <h2 id="consent-title" tabIndex={-1} className="text-lg font-bold outline-none">
          Your privacy
        </h2>
        <p className="mt-1 max-w-3xl">
          We use only cookies that are technically necessary. With your consent we also use statistics and marketing services. We never load those on pages that carry personal data (account, checkout), nor anywhere in the catalogue. You can change your choice at any time under “Cookie settings” in the footer.{" "}
          <a href="/datenschutz" className="link">
            Privacy policy
          </a>
        </p>
        {details && (
          <fieldset className="mt-3 space-y-2">
            <legend className="font-bold">Settings</legend>
            <label className="flex min-h-[44px] items-center gap-3">
              <input type="checkbox" checked disabled className="h-5 w-5" /> Necessary (always on)
            </label>
            <label className="flex min-h-[44px] items-center gap-3">
              <input type="checkbox" checked={stat} onChange={(e) => setStat(e.target.checked)} className="h-5 w-5" /> Statistics
            </label>
            <label className="flex min-h-[44px] items-center gap-3">
              <input type="checkbox" checked={mkt} onChange={(e) => setMkt(e.target.checked)} className="h-5 w-5" /> Marketing
            </label>
          </fieldset>
        )}
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary min-w-[10rem]" onClick={() => save({ statistics: false, marketing: false })}>
            Decline
          </button>
          <button type="button" className="btn btn-primary min-w-[10rem]" onClick={() => save({ statistics: true, marketing: true })}>
            Accept
          </button>
          {details ? (
            <button type="button" className="btn btn-secondary" onClick={() => save({ statistics: stat, marketing: mkt })}>
              Save choice
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={() => setDetails(true)}>
              Settings
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ConsentSettingsLink() {
  return (
    <button type="button" className="min-h-[44px] text-left hover:underline" onClick={() => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))}>
      Cookie settings
    </button>
  );
}
