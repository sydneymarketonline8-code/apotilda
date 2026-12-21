import { LogoMark } from "./Logo";

/** Lockup: the brand mark plus BRAND_NAME. No cross, no pharmacy "A" (D47). */
export function Wordmark({ brand, compact = false }: { brand: string; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-bold tracking-tight text-primary-800" style={{ fontSize: compact ? "1.25rem" : "1.5rem" }}>
      <LogoMark size={compact ? 22 : 28} />
      <span>{brand}</span>
    </span>
  );
}
