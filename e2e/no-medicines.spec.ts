import { expect, test } from "@playwright/test";
import { ADDRESS, FORMER_MEDICINES, ORIGIN, PRODUCTS } from "./helpers";

/**
 * This shop sells no medicines. The licence gate that used to guarantee that is gone with
 * the pharmacy business model (D38) and the medicines themselves were deleted from the
 * catalogue (D41), so what these tests guard is simpler and stronger: the medicines are
 * not there, nothing can conjure them back, and no prescription can be handed in.
 */

test("the medicines the catalogue used to carry are gone for good", async ({ request }) => {
  for (const p of FORMER_MEDICINES) {
    expect((await request.get(`/${p.slug}/${p.id}`)).status(), `${p.id} must not be reachable`).toBe(404);
    const add = await request.post("/api/cart", { headers: ORIGIN, data: { action: "add", id: p.id, quantity: 1 } });
    expect(add.status(), `${p.id} must not be addable`).toBeGreaterThanOrEqual(400);
  }
  const cart = await (await request.get("/api/cart")).json();
  for (const p of FORMER_MEDICINES) expect(JSON.stringify(cart)).not.toContain(p.id);

  // Nor ordered by calling checkout directly.
  const o = await request.post("/api/care/checkout/order", {
    headers: ORIGIN,
    data: { email: "direkt@example.test", address: ADDRESS, shippingMethod: "standard", paymentMethod: "whatsapp", termsAccepted: true, items: [{ id: FORMER_MEDICINES[0]!.id, q: 1 }] },
  });
  expect(o.status()).toBeGreaterThanOrEqual(400);
});

test("searching for a former medicine finds nothing", async ({ page }) => {
  for (const q of ["Demosartan", "Thalidomid", "Wundsalbe"]) {
    await page.goto(`/suche?q=${encodeURIComponent(q)}`);
    await expect(page.getByRole("main")).toContainText("found nothing");
  }
});

test("prescription intake is gone, not merely closed", async ({ request }) => {
  for (const path of ["/rezepte", "/pharmazeutische-beratung", "/wechselwirkungscheck", "/online-arzt"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  for (const path of ["/api/care/rx/submit", "/api/care/rx/paper"]) {
    const r = await request.post(path, { headers: ORIGIN, data: {} });
    expect(r.status(), path).toBe(404);
  }
});

test("no pharmacy wording in the page chrome, and the store is indexable", async ({ page }) => {
  await page.goto(`/${PRODUCTS.plain.slug}/${PRODUCTS.plain.id}`);
  const body = (await page.locator("body").innerText()).toLowerCase();
  for (const word of ["apotheke", "arzneimittel", "pharmazeut", "rezept", "verschreibungspflichtig", "risiken und nebenwirkungen"]) {
    expect(body, `"${word}" must not appear`).not.toContain(word);
  }
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  const robots = await (await page.request.get("/robots.txt")).text();
  expect(robots).not.toMatch(/Disallow: \/$/m);
});
