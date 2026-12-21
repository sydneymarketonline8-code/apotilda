"use client";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";

/** Three rotating facts, pausable (WCAG 2.2.2). Rotation stops for reduced motion. */
export function PromoStrip({ facts }: { facts: string[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (paused || reduce || facts.length < 2) return;
    const t = window.setInterval(() => setI((x) => (x + 1) % facts.length), 5000);
    return () => window.clearInterval(t);
  }, [paused, facts.length]);

  if (facts.length === 0) return null;
  return (
    <div className="bg-primary-800 text-white text-[0.9375rem]">
      <div className="container-page flex items-center justify-center gap-2 min-h-[44px]">
        <p aria-live={paused ? "polite" : "off"} className="text-center">
          <span className="sr-only">Note {i + 1} of {facts.length}: </span>
          {facts[i]}
        </p>
        {facts.length > 1 && (
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded hover:bg-primary-700"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Cycle notes automatically" : "Pause the rotating notes"}
            aria-pressed={paused}
          >
            <Icon name={paused ? "play" : "pause"} size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
