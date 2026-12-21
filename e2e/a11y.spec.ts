import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { loginCustomer, loginStaff, ORIGIN, PRODUCTS } from "./helpers";

// axe reports no serious or critical violations on the main templates.
async function audit(page: Page, name: string) {
  const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect.soft(bad.map((v) => `${name}: ${v.id} – ${v.help} (${v.nodes.length}× e.g. ${v.nodes[0]?.target.join(" ")})`)).toEqual([]);
}

async function dismissConsent(page: Page) {
  const b = page.getByRole("button", { name: "Decline", exact: true });
  if (await b.isVisible().catch(() => false)) await b.click();
}

test("axe: public templates", async ({ page }) => {
  test.setTimeout(600_000); // ten pages, each compiled on first request by the dev server
  await page.goto("/");
  await audit(page, "consent dialog"); // the banner itself must be accessible
  await dismissConsent(page);
  const pages: [string, string][] = [
    ["home", "/"],
    ["category", "/sortiment/technik"],
    ["product", `/${PRODUCTS.plain.slug}/${PRODUCTS.plain.id}`],
    ["search", "/suche?q=waage"],
    ["offers", "/angebote"],
    ["guide list", "/ratgeber/ratgeber"],
    ["assistant", "/assistent"],
    ["login", "/anmelden"],
    ["withdrawal", "/vertrag-widerrufen"],
  ];
  for (const [name, path] of pages) {
    await page.goto(path);
    await audit(page, name);
  }
  await page.goto("/ratgeber/ratgeber");
  await page.locator("main a[href^='/ratgeber/ratgeber/']").first().click();
  // Unlike the audits above, this page is reached by a click, so nothing waits for
  // the load event: auditing a half-styled page reports every link as too small.
  await page.waitForLoadState("load");
  await audit(page, "article");
});

test("axe: cart, checkout, account", async ({ page }) => {
  test.setTimeout(600_000);
  await page.goto("/");
  await dismissConsent(page);
  await page.request.post("/api/cart", { headers: ORIGIN, data: { action: "add", id: PRODUCTS.plain.id, quantity: 1 } });
  await page.goto("/warenkorb");
  await audit(page, "cart");
  await page.goto("/kasse");
  await expect(page.getByRole("heading", { name: "Address" })).toBeVisible();
  await audit(page, "checkout");
  await loginCustomer(page.request, "A");
  await page.goto("/konto");
  await audit(page, "account");
});

/**
 * The back office is a work surface staff use all day, and the product form (D49) is
 * the largest form in it: every control needs its label, and every validation message
 * needs to reach the field it belongs to.
 */
test("axe: back-office product management", async ({ page }) => {
  test.setTimeout(600_000);
  await loginStaff(page, "CONTENT");
  await page.goto("/team/produkte");
  await page.waitForLoadState("networkidle");
  await audit(page, "products list");
  await page.getByTestId("add-product").locator("summary").click();
  await audit(page, "add product form");
  // A rejected submission, so the inline messages are part of the audit. The required
  // fields are filled: the browser blocks an empty form before the server sees it.
  await page.fill("#new-name", "Audit article");
  await page.fill("#new-sku", "A11Y-NOPE-1");
  await page.fill("#new-description", "Only used to render the validation messages for the accessibility audit.");
  await page.fill("#new-stock", "1");
  await page.selectOption("#new-category", { index: 1 });
  await page.fill("#new-price", "not a price");
  await page.getByTestId("add-product").getByRole("button", { name: "Create product" }).click();
  await page.waitForURL(/form=new/, { timeout: 30_000 });
  await expect(page.locator("#new-price-error")).toBeVisible();
  await audit(page, "add product form with errors");
});
