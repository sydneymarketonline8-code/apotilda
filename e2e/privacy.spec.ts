import { expect, test } from "@playwright/test";
import { BASE, hydrated, loginCustomer, loginStaff, orderIdByRef, PRODUCTS, SEED_ORDERS } from "./helpers";

// Customer A can never open customer B's order.
test("customer A cannot open customer B's order", async ({ page, browser }) => {
  const ctx = await browser.newContext();
  const ph = await ctx.newPage();
  await loginStaff(ph, "PHARMACIST");
  const bOrder = await orderIdByRef(ph, SEED_ORDERS.reviewB);
  const bPaid = await orderIdByRef(ph, SEED_ORDERS.blockedPaid);
  await ctx.close();

  await loginCustomer(page.request, "A");
  for (const id of [bOrder, bPaid]) {
    const api = await page.request.get(`/api/care/orders/${id}`);
    expect(api.status()).toBe(404);
    const res = await page.goto(`/konto/bestellungen/${id}`);
    expect(res?.status()).toBe(404);
  }
  await page.goto("/konto/bestellungen");
  await expect(page.getByText(SEED_ORDERS.reviewA)).toBeVisible();
  await expect(page.getByText(SEED_ORDERS.reviewB)).toHaveCount(0);
});

// 9. Withdrawal works without login and yields a timestamped receipt.
test("contract withdrawal without login with timestamped receipt", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Withdraw from contract" }).first().click();
  await expect(page).toHaveURL(/\/vertrag-widerrufen/);
  await hydrated(page);
  await page.getByLabel(/^Name/).fill("Erika Withdrawal");
  await page.getByLabel(/^E-mail address for the acknowledgement/).fill("widerruf@example.test");
  await page.getByLabel(/^Order number/).fill("ABC-123");
  await page.getByRole("button", { name: "Continue to confirmation" }).click();
  await page.getByRole("button", { name: "Confirm withdrawal" }).click();
  await expect(page.getByTestId("withdrawal-time")).toHaveText(/\d{2} \w{3} \d{4}.*\d{2}:\d{2}/);
  await page.goto("/dev/postfach");
  await expect(page.getByTestId("mail").filter({ hasText: "widerruf@example.test" }).first()).toContainText(/\d{2}:\d{2}/);
});

// No third-party request before consent, and none on a sensitive page after consent.
test("no third-party requests before consent nor on sensitive pages after", async ({ page }) => {
  const thirdParty: string[] = [];
  const origin = new URL(BASE).host;
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (!["data:", "blob:"].includes(u.protocol) && u.host !== origin) thirdParty.push(r.url());
  });
  await page.goto("/");
  await page.goto("/angebote");
  expect(thirdParty, "before consent").toEqual([]);
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  for (const path of [`/${PRODUCTS.plain.slug}/${PRODUCTS.plain.id}`, "/ratgeber", "/sortiment", "/sortiment/sonstiges", "/kasse", "/anmelden", "/konto"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  expect(thirdParty, "on sensitive pages after consent").toEqual([]);
  // The cookieless page-view beacon is never sent from a sensitive page.
  const beacons: string[] = [];
  page.on("request", (r) => r.url().includes("/api/metrics") && beacons.push(page.url()));
  await page.goto("/sortiment/sonstiges");
  await page.waitForLoadState("networkidle");
  expect(beacons).toEqual([]);
});
