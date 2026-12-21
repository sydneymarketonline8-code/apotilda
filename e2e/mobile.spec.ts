import { expect, test } from "@playwright/test";
import { declineConsent, hydrated, PRODUCTS } from "./helpers";

// A guest completes a purchase on a phone, from the product page to the confirmation.
test("guest completes a mobile purchase", async ({ page }) => {
  const p = PRODUCTS.plain;
  await page.goto(`/${p.slug}/${p.id}`);
  await hydrated(page);
  await declineConsent(page);
  await page.getByRole("button", { name: "Add to basket", exact: true }).click();
  await expect(page.getByText("Added to your basket.")).toBeVisible();
  // Mobile bottom bar
  await page.getByRole("navigation", { name: "Quick access" }).getByRole("link", { name: /Basket/ }).click();
  await expect(page).toHaveURL(/\/warenkorb/);
  await page.getByRole("link", { name: /Go to checkout/ }).click();
  await expect(page).toHaveURL(/\/kasse/);
  await hydrated(page);
  const main = page.getByRole("main");
  await main.getByLabel(/^E-mail address/).fill("gast@example.test");
  await page.getByLabel(/^First and last name/).fill("Erika Guest");
  await page.getByLabel(/^Street and house number/).fill("1 Guest Street");
  await page.getByLabel(/^Postcode/).fill("10115");
  await page.getByLabel(/^Town or city/).fill("Berlin");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Delivery" })).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  // WhatsApp mode (D32): the only payment method is pre-selected, no PSP method is offered.
  await expect(page.getByLabel(/WhatsApp/)).toBeChecked();
  await expect(page.getByLabel("Invoice")).toHaveCount(0);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("checkbox", { name: /terms and conditions/ }).check();
  await page.getByRole("button", { name: "Order with obligation to pay" }).click();
  await expect(page).toHaveURL(/\/kasse\/bestaetigung/);
  await expect(page.getByTestId("order-ref")).toHaveText(/\S+/);
  // The order is not binding until the summary has been sent over WhatsApp.
  await expect(page.getByText("Your order becomes binding only", { exact: false })).toBeVisible();
});
