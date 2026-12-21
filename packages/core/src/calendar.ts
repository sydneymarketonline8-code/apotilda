/** German calendar helpers: nationwide public holidays and working days. */

function easterSunday(year: number): Date {
  // Anonymous Gregorian algorithm
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDaysUTC(d: Date, n: number): Date {
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() + n);
  return r;
}

/** Nationwide holidays only. Regional holidays can be added via `extra`. */
export function germanHolidays(year: number, extra: string[] = []): Set<string> {
  const e = easterSunday(year);
  const days = [
    `${year}-01-01`,
    iso(addDaysUTC(e, -2)), // Karfreitag
    iso(addDaysUTC(e, 1)), // Ostermontag
    `${year}-05-01`,
    iso(addDaysUTC(e, 39)), // Christi Himmelfahrt
    iso(addDaysUTC(e, 50)), // Pfingstmontag
    `${year}-10-03`,
    `${year}-12-25`,
    `${year}-12-26`,
    ...extra,
  ];
  return new Set(days);
}

export function isHoliday(d: Date, extra: string[] = []): boolean {
  return germanHolidays(d.getUTCFullYear(), extra).has(iso(d));
}

export function isWorkingDay(d: Date, extra: string[] = []): boolean {
  const wd = d.getUTCDay();
  return wd !== 0 && wd !== 6 && !isHoliday(d, extra);
}

export function addWorkingDays(from: Date, n: number, extra: string[] = []): Date {
  let d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  let left = n;
  while (left > 0) {
    d = addDaysUTC(d, 1);
    if (isWorkingDay(d, extra)) left--;
  }
  return d;
}

/**
 * Cold-chain parcels must not sit in a depot over a weekend or holiday:
 * dispatch is allowed only if the next calendar day is a working day
 * (and not a Saturday, since many carriers do not deliver refrigerated
 * parcels on Saturdays).
 */
export function isColdChainDispatchDay(d: Date, extra: string[] = []): boolean {
  if (!isWorkingDay(d, extra)) return false;
  const next = addDaysUTC(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())), 1);
  return isWorkingDay(next, extra);
}
