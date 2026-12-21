import { expect, test } from "@playwright/test";
import { ADDRESS, hydrated, ORIGIN, PRODUCTS } from "./helpers";

// Cold-chain goods can never be sent to a Packstation, nor by a warm method.
test("cold-chain product cannot select Packstation (UI and API)", async ({ page }) => {
  const add = await page.request.post("/api/cart", { headers: ORIGIN, data: { action: "add", id: PRODUCTS.cold.id, quantity: 1 } });
  expect(add.status(), await add.text()).toBe(200);
  const quote = await (await page.request.post("/api/care/checkout/quote", { headers: ORIGIN, data: { zip: "10115" } })).json();
  const methods = Object.fromEntries((quote.shipping as { id: string; available: boolean }[]).map((s) => [s.id, s.available]));
  expect(methods.packstation).toBe(false);
  expect(methods.standard).toBe(false);
  expect(methods.cold).toBe(true);

  await page.goto("/kasse");
  await hydrated(page);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Address" })).toBeVisible();
  await main.getByLabel(/^E-mail address/).fill("kalt@example.test");
  await expect(main.getByLabel(/^E-mail address/)).toHaveValue("kalt@example.test");
  await main.getByLabel(/^First and last name/).fill("Cold Chain");
  await page.getByLabel(/^Street and house number/).fill("2 Cold Lane");
  await page.getByLabel(/^Postcode/).fill("10115");
  await page.getByLabel(/^Town or city/).fill("Berlin");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("radio", { name: /Parcel locker/ })).toBeDisabled();

  const direct = await page.request.post("/api/care/checkout/order", {
    headers: ORIGIN,
    data: { email: "kalt@example.test", address: { ...ADDRESS, packstation: "123", postNumber: "12345678" }, shippingMethod: "packstation", paymentMethod: "invoice", termsAccepted: true, items: [{ id: PRODUCTS.cold.id, q: 1 }] },
  });
  expect(direct.status()).toBe(422);
});

/**
 * Discount codes now apply to the whole catalogue: the prescription carve-out that used to
 * exclude medicine lines went with the medicines (D41). What still has to hold is that a
 * discount is computed on the server from the stored price, never from the request.
 */
test("a coupon discounts the cart and cannot be forged by the client", async ({ page }) => {
  await page.request.post("/api/cart", { headers: ORIGIN, data: { action: "add", id: PRODUCTS.second.id, quantity: 3 } });
  const before = await (await page.request.get("/api/cart")).json();

  const applied = await page.request.post("/api/cart", { headers: ORIGIN, data: { action: "coupon", code: "WELCOME5" } });
  expect(applied.status(), await applied.text()).toBe(200);
  const after = await (await page.request.get("/api/cart")).json();
  // 3 × €18.90 = €56.70, minus the €5 code.
  expect(after.totalCents).toBe(before.totalCents - 500);

  // An unknown code is refused rather than silently ignored.
  const bogus = await page.request.post("/api/cart", { headers: ORIGIN, data: { action: "coupon", code: "GESCHENKT99" } });
  expect(bogus.status()).toBe(422);

  // A forged price in the request changes nothing: the server re-reads it from the catalogue.
  const forged = await page.request.post("/api/care/checkout/quote", { headers: ORIGIN, data: { zip: "10115", totalCents: 1, priceCents: 1 } });
  const quote = await forged.json();
  expect(quote.totalCents).toBe(after.totalCents);
});
