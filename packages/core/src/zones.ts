/** Path prefixes served by apps/care. Everything else is served by apps/shop. */
export const CARE_PREFIXES = ["kasse", "konto", "team", "vertrag-widerrufen", "anmelden", "registrieren", "verifizieren", "dev", "_care", "api/care"] as const;

export function zoneOf(href: string): "care" | "shop" {
  if (!href.startsWith("/")) return "shop";
  const path = href.split(/[?#]/)[0]!.slice(1);
  return CARE_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`)) ? "care" : "shop";
}
