"use client";
import Link from "./ZoneLink";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import type { NavItem } from "./types";

/**
 * Desktop: disclosure-pattern mega-menus (button + region, Escape closes,
 * focus returns to the trigger). Mobile: drill-down drawer in a modal <dialog>.
 */
export function MegaNav({ items, hotline }: { items: NavItem[]; hotline: { phone: string; hours: string } }) {
  const [open, setOpen] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const triggers = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && open) {
        triggers.current[open]?.focus();
        setOpen(null);
      }
    }
    function onClick(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpen(null);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [open]);

  return (
    <nav ref={navRef} aria-label="Main navigation" className="relative hidden border-b border-line bg-white lg:block">
      <div className="container-page flex items-stretch justify-between">
        <ul className="flex flex-wrap items-stretch">
          {items.map((item) => (
            <li key={item.id} className="flex">
              <button
                ref={(el) => {
                  triggers.current[item.id] = el;
                }}
                type="button"
                aria-expanded={open === item.id}
                aria-controls={`mega-${item.id}`}
                onClick={() => setOpen(open === item.id ? null : item.id)}
                className={`inline-flex min-h-[48px] items-center gap-1 px-3 font-bold ${item.id === "rezept" ? "text-accent-700" : "text-ink"} hover:text-primary-700 ${open === item.id ? "text-primary-700 shadow-[inset_0_-3px_0_var(--color-primary-700)]" : ""}`}
              >
                {item.label}
                <Icon name="chevronDown" size={16} />
              </button>
            </li>
          ))}
        </ul>
        <div className="hidden items-center gap-2 text-[0.9375rem] xl:flex">
          <Icon name="phone" size={18} />
          <span>
            <a className="font-bold" href={`tel:${hotline.phone.replace(/[^+\d]/g, "")}`}>
              {hotline.phone}
            </a>{" "}
            <span className="text-ink-muted">{hotline.hours}</span>
          </span>
        </div>
      </div>
      {items.map((item) => (
        <div
          key={item.id}
          id={`mega-${item.id}`}
          hidden={open !== item.id}
          className="absolute inset-x-0 top-full z-40 border-b border-line bg-white shadow-[0_8px_16px_-12px_rgba(0,0,0,0.25)]"
        >
          <div className="container-page grid grid-cols-12 gap-6 py-6">
            <div className="col-span-7 grid grid-cols-2 gap-6">
              {item.columns.map((col) => (
                <div key={col.title}>
                  <p className="mb-2 font-bold">{col.title}</p>
                  <ul className="space-y-1">
                    {col.links.map((l) => (
                      <li key={l.href}>
                        <Link href={l.href} className="inline-block py-1 hover:underline" onClick={() => setOpen(null)}>
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <p className="col-span-2">
                <Link href={item.href} className="link font-bold" onClick={() => setOpen(null)}>
                  See everything in {item.label}
                </Link>
              </p>
            </div>
            <div className="col-span-2">
              {item.popular.length > 0 && (
                <>
                  <p className="mb-2 font-bold">Popular</p>
                  <ul className="space-y-1">
                    {item.popular.map((l) => (
                      <li key={l.href}>
                        <Link href={l.href} className="inline-block py-1 hover:underline" onClick={() => setOpen(null)}>
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            <div className="col-span-3">
              {item.promo && (
                <Link href={item.promo.href} className="card block bg-primary-50 p-4 hover:border-primary-600" onClick={() => setOpen(null)}>
                  <p className="font-bold text-primary-800">{item.promo.title}</p>
                  <p className="mt-1 text-[0.9375rem]">{item.promo.text}</p>
                </Link>
              )}
            </div>
          </div>
        </div>
      ))}
    </nav>
  );
}

export function MobileNav({ items, hotline }: { items: NavItem[]; hotline: { phone: string; hours: string } }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [level, setLevel] = useState<NavItem | null>(null);
  const close = () => {
    ref.current?.close();
    setLevel(null);
  };
  return (
    <>
      <button type="button" className="btn btn-ghost px-2 lg:hidden" onClick={() => ref.current?.showModal()} aria-label="Open menu">
        <Icon name="menu" />
      </button>
      <dialog ref={ref} aria-label="Menu" className="m-0 h-full max-h-none w-[min(26rem,100%)] max-w-none bg-white p-0" onClose={() => setLevel(null)}>
        <div className="flex items-center justify-between border-b border-line p-2">
          {level ? (
            <button type="button" className="btn btn-ghost" onClick={() => setLevel(null)}>
              <Icon name="back" size={20} /> Back
            </button>
          ) : (
            <span className="px-3 font-bold">Menu</span>
          )}
          <button type="button" className="btn btn-ghost" onClick={close} aria-label="Close menu">
            <Icon name="close" />
          </button>
        </div>
        {!level ? (
          <ul>
            {items.map((item) => (
              <li key={item.id} className="border-b border-line">
                <button type="button" className="flex min-h-[52px] w-full items-center justify-between px-4 text-left font-bold" onClick={() => setLevel(item)}>
                  {item.label}
                  <Icon name="chevron" size={20} />
                </button>
              </li>
            ))}
            <li className="p-4 text-[0.9375rem]">
              <p className="font-bold">Advice & hotline</p>
              <a className="link" href={`tel:${hotline.phone.replace(/[^+\d]/g, "")}`}>
                {hotline.phone}
              </a>
              <p className="text-ink-muted">{hotline.hours}</p>
              <Link href="/kontakt" className="link" onClick={close}>
                Contact
              </Link>
            </li>
          </ul>
        ) : (
          <div className="p-4">
            <p className="mb-2 text-lg font-bold">{level.label}</p>
            <Link href={level.href} className="link mb-3 inline-block font-bold" onClick={close}>
              Alles anzeigen
            </Link>
            {level.columns.map((c) => (
              <div key={c.title} className="mb-4">
                <p className="mb-1 font-bold text-ink-muted">{c.title}</p>
                <ul>
                  {c.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="flex min-h-[44px] items-center border-b border-line" onClick={close}>
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </dialog>
    </>
  );
}
