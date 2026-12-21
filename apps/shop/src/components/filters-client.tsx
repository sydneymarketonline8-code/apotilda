"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@pharmacy/ui/Icon";

/** Desktop: apply filters immediately when a checkbox changes. */
export function AutoSubmit({ formId }: { formId: string }) {
  useEffect(() => {
    const f = document.getElementById(formId) as HTMLFormElement | null;
    if (!f) return;
    const on = () => f.requestSubmit();
    f.addEventListener("change", on);
    return () => f.removeEventListener("change", on);
  }, [formId]);
  return null;
}

/** Mobile: full-screen sheet with a live result count. */
export function FilterSheet({ children, scopeParam, initialTotal }: { children: ReactNode; scopeParam: string; initialTotal: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [total, setTotal] = useState(initialTotal);

  useEffect(() => {
    const form = body.current?.querySelector("form");
    if (!form) return;
    const on = async () => {
      const fd = new FormData(form);
      const qs = new URLSearchParams();
      for (const [k, v] of fd.entries()) qs.append(k, String(v));
      qs.set("scope", scopeParam);
      const r = await fetch(`/api/catalog/count?${qs.toString()}`);
      if (r.ok) setTotal(((await r.json()) as { total: number }).total);
    };
    form.addEventListener("change", on);
    return () => form.removeEventListener("change", on);
  }, [scopeParam]);

  return (
    <div className="lg:hidden">
      <button type="button" className="btn btn-secondary" onClick={() => ref.current?.showModal()}>
        Filter
      </button>
      <dialog ref={ref} aria-label="Filters" className="m-0 h-full max-h-none w-full max-w-none bg-white p-0">
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-line p-2">
            <span className="px-2 text-lg font-bold">Filters</span>
            <button type="button" className="btn btn-ghost" onClick={() => ref.current?.close()} aria-label="Close filters">
              <Icon name="close" />
            </button>
          </div>
          <div ref={body} className="flex-1 overflow-auto p-4">
            {children}
          </div>
          <div className="border-t border-line p-3">
            <button
              type="button"
              className="btn btn-primary w-full"
              onClick={() => body.current?.querySelector("form")?.requestSubmit()}
              aria-live="polite"
            >
              Show {total} {total === 1 ? "product" : "products"}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
