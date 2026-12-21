"use client";
import Link from "@pharmacy/ui/ZoneLink";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@pharmacy/ui/Icon";

export interface Slide {
  id: number;
  title: string;
  text: string;
  href: string;
  cta: string;
  sponsored: boolean;
  tone: string;
}

/** Carousel with manual controls and a pause button (WCAG 2.2.2). Max 10 slides. */
export function HeroCarousel({ slides }: { slides: Slide[] }) {
  const list = slides.slice(0, 10);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const hover = useRef(false);
  useEffect(() => {
    if (!playing || list.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => !hover.current && setI((x) => (x + 1) % list.length), 7000);
    return () => window.clearInterval(t);
  }, [playing, list.length]);
  if (list.length === 0) return null;
  const s = list[i]!;
  const bg = s.tone === "accent" ? "bg-accent-50" : s.tone === "neutral" ? "bg-white" : "bg-primary-50";
  return (
    <section aria-roledescription="Carousel" aria-label="Announcements" className="card overflow-hidden" onMouseEnter={() => (hover.current = true)} onMouseLeave={() => (hover.current = false)}>
      <div aria-live={playing ? "off" : "polite"} className={`${bg} flex min-h-[220px] flex-col justify-center gap-3 p-6 md:min-h-[260px] md:p-10`} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${list.length}`}>
        {s.sponsored && <span className="badge badge-neutral w-fit">Advertisement</span>}
        <h2 className="max-w-xl text-2xl font-bold leading-tight text-primary-900 md:text-3xl">{s.title}</h2>
        <p className="max-w-xl text-lg">{s.text}</p>
        <Link href={s.href} className="btn btn-cta w-fit">
          {s.cta}
        </Link>
      </div>
      {list.length > 1 && (
        <div className="flex items-center justify-between gap-2 border-t border-line bg-white px-2 py-1">
          <button type="button" className="btn btn-ghost px-2" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause automatic rotation" : "Start automatic rotation"}>
            <Icon name={playing ? "pause" : "play"} size={18} />
          </button>
          <div className="flex items-center gap-1">
            <button type="button" className="btn btn-ghost px-2" onClick={() => setI((i - 1 + list.length) % list.length)} aria-label="Previous slide">
              <Icon name="back" size={18} />
            </button>
            {list.map((sl, k) => (
              <button key={sl.id} type="button" onClick={() => setI(k)} aria-label={`Slide ${k + 1}: ${sl.title}`} aria-current={k === i} className="flex h-11 w-8 items-center justify-center">
                <span className={`block h-2.5 w-2.5 rounded-full ${k === i ? "bg-primary-700" : "bg-line-strong"}`} />
              </button>
            ))}
            <button type="button" className="btn btn-ghost px-2" onClick={() => setI((i + 1) % list.length)} aria-label="Next slide">
              <Icon name="chevron" size={18} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** ARIA tabs with server-rendered panels. */
export function Tabs({ tabs }: { tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  function key(e: React.KeyboardEvent, idx: number) {
    let n = idx;
    if (e.key === "ArrowRight") n = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft") n = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = tabs.length - 1;
    else return;
    e.preventDefault();
    setActive(tabs[n]!.id);
    refs.current[tabs[n]!.id]?.focus();
  }
  return (
    <div>
      <div role="tablist" aria-label="Product selection" className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t, idx) => (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[t.id] = el;
            }}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => setActive(t.id)}
            onKeyDown={(e) => key(e, idx)}
            className={`min-h-[44px] shrink-0 px-4 font-bold ${active === t.id ? "text-primary-800 shadow-[inset_0_-3px_0_var(--color-primary-700)]" : "text-ink-muted"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={active !== t.id} tabIndex={0}>
          {t.content}
        </div>
      ))}
    </div>
  );
}

export function Countdown({ endsAt }: { endsAt: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const end = new Date(endsAt).getTime();
    const tick = () => setLeft(Math.max(0, end - Date.now()));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [endsAt]);
  if (left === null) return <span>&nbsp;</span>;
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const sec = Math.floor((left % 60_000) / 1000);
  return (
    <span className="font-bold tabular-nums">
      {/* Screen readers get a stable minute-level text; the ticking seconds stay visual only. */}
      <span className="sr-only">{`Noch ${d} Tage, ${h} Stunden, ${m} Minuten`}</span>
      <span aria-hidden="true">
        {d} T · {String(h).padStart(2, "0")}:{String(m).padStart(2, "0")}:{String(sec).padStart(2, "0")}
      </span>
    </span>
  );
}
