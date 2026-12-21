/** All money is handled as integer cents. */
export type Cents = number;

// The site reads in English while the shop sells in euros, so amounts use English
// grouping with the symbol in front: 899 -> "€8.99" (D46).
const eur = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 899 -> "€8.99". */
export function formatPrice(cents: Cents): string {
  return `€${eur.format(cents / 100)}`;
}

export type UnitKind = "St" | "ml" | "g" | "l" | "kg";

/** Base quantity used for the unit price (PAngV): 1 item, 100 ml, 100 g, 1 l, 1 kg. */
export function unitBase(unit: UnitKind): { divisor: number; label: string } {
  switch (unit) {
    case "St":
      return { divisor: 1, label: "item" };
    case "ml":
      return { divisor: 100, label: "100 ml" };
    case "g":
      return { divisor: 100, label: "100 g" };
    case "l":
      return { divisor: 1, label: "l" };
    case "kg":
      return { divisor: 1, label: "kg" };
  }
}

/** Unit price in cents per base quantity. */
export function unitPriceCents(priceCents: Cents, amount: number, unit: UnitKind): Cents {
  if (amount <= 0) return priceCents;
  const { divisor } = unitBase(unit);
  return Math.round((priceCents * divisor) / amount);
}

/** "€0.45/item" or "€1.20/100 ml". */
export function formatUnitPrice(priceCents: Cents, amount: number, unit: UnitKind): string {
  return `${formatPrice(unitPriceCents(priceCents, amount, unit))}/${unitBase(unit).label}`;
}

export function percentOff(sale: Cents, reference: Cents): number {
  if (reference <= 0 || sale >= reference) return 0;
  return Math.round(((reference - sale) / reference) * 100);
}

/** "20 Dec 2026". Berlin time: the shop ships from Germany whatever the reader's language. */
export function formatDate(d: Date | string): string {
  return new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Europe/Berlin" });
}

/** "20 Dec 2026, 14:05:33 CET". The time zone is named, because it is not the reader's. */
export function formatDateTime(d: Date | string): string {
  return new Date(d).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZoneName: "short",
    timeZone: "Europe/Berlin",
  });
}
