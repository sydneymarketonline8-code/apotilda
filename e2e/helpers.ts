import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { DEV_CUSTOMERS, DEV_STAFF, SEED_ORDERS } from "../apps/care/scripts/dev-accounts";

export { SEED_ORDERS };
export const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";
export const ORIGIN = { origin: BASE };

/** Placeholder articles from the seed (D43). */
export const PRODUCTS = {
  plain: { id: "DEMO-100021", slug: "aurelan-reiseset-basis-1-st" },
  second: { id: "DEMO-100022", slug: "tessaro-ersatzfilter-50-st" },
  pricey: { id: "DEMO-100024", slug: "tessaro-digitalwaage-1-st" },
  cold: { id: "DEMO-100015", slug: "quivra-frischekapseln-30-st" },
} as const;

/**
 * Article numbers of medicines the catalogue used to carry. They were delisted in D38
 * and deleted in D41; `no-medicines.spec` asserts they stay gone.
 */
export const FORMER_MEDICINES = [
  { id: "DEMO-100025", slug: "demosartan-80-mg-filmtabletten-28-st-n1" },
  { id: "DEMO-100016", slug: "dermova-wundsalbe-demopanthenol-50-g" },
  { id: "DEMO-100033", slug: "thalidomid-demo-50-mg-hartkapseln-28-st" },
] as const;

export const ADDRESS = { name: "Erika Test", street: "5 Test Street", zip: "10115", city: "Berlin", country: "DE" as const };

/** Waits until client components are hydrated (dev servers hydrate slowly; typing earlier is lost). */
export async function hydrated(page: Page) {
  await page.waitForLoadState("networkidle");
}

/** Declines optional cookies, as a privacy-minded visitor would. */
export async function declineConsent(page: Page) {
  const b = page.getByRole("button", { name: "Decline", exact: true });
  if (await b.isVisible().catch(() => false)) await b.click();
}

export function staff(role: "PHARMACIST" | "PHARMACIST2" | "PTA" | "LOGISTICS" | "CONTENT" | "SUPPORT" | "ADMIN") {
  const list = DEV_STAFF.filter((s) => s.roles.includes((role === "PHARMACIST2" ? "PHARMACIST" : role) as never));
  return role === "PHARMACIST2" ? list[1]! : list[0]!;
}

/**
 * POST with retries. Two things make a retry necessary against the development servers:
 * the shop → care proxy occasionally drops a kept-alive connection while care recompiles
 * (ECONNRESET → 500), and the login endpoints allow ten attempts per minute (D30), which a
 * full suite run exceeds although no person would. The rate limit is a security control,
 * so the suite waits for its window to pass instead of the limit being raised for tests.
 */
export async function post(req: APIRequestContext, url: string, data: unknown) {
  for (let attempt = 0; ; attempt++) {
    const r = await req.post(url, { headers: ORIGIN, data });
    if (r.status() === 500 && attempt < 1) continue;
    if (r.status() === 429 && attempt < 4) {
      await new Promise((done) => setTimeout(done, 20_000));
      continue;
    }
    return r;
  }
}

/** Logs a staff member in through the real login endpoint (password only); cookies land in the page context. */
export async function loginStaff(page: Page, role: Parameters<typeof staff>[0]) {
  const s = staff(role);
  const r = await post(page.request, "/api/care/team/login", { password: s.password });
  expect(r.status(), await r.text()).toBe(200);
  return s;
}

export async function reauth(page: Page, role: Parameters<typeof staff>[0]) {
  const s = staff(role);
  const r = await post(page.request, "/api/care/team/reauth", { password: s.password });
  expect(r.status(), await r.text()).toBe(200);
}

export function customer(key: "A" | "B") {
  return DEV_CUSTOMERS.find((c) => c.key === key)!;
}

export async function loginCustomer(req: APIRequestContext, key: "A" | "B") {
  const c = customer(key);
  const r = await post(req, "/api/care/auth/login", { email: c.email, password: c.password });
  expect(r.status(), await r.text()).toBe(200);
}

/** Finds a seeded order id through the back-office list (staff session required). */
export async function orderIdByRef(page: Page, ref: string) {
  await page.goto("/team/bestellungen");
  const link = page.getByRole("link", { name: ref, exact: true });
  if (!(await link.count())) throw new Error(`order ${ref} is not listed in /team/bestellungen`);
  return (await link.getAttribute("href"))!.split("/").pop()!;
}
