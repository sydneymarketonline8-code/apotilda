import { expect, test } from "@playwright/test";
import { hydrated, loginStaff } from "./helpers";

/**
 * Product management in the back office (D49): a staff member types a product in,
 * it is in the shop straight away, editing it updates that same product instead of
 * creating a second one, and deleting it needs a confirmation that names what goes
 * with it. The test cleans up after itself, because it writes to the catalogue the
 * other specs read.
 */

const SKU = "E2E-PROD-1";

async function removeIfPresent(page: import("@playwright/test").Page) {
  await page.goto(`/team/produkte?loeschen=${SKU}`);
  if (await page.getByTestId("delete-confirm").count()) {
    await page.getByTestId("delete-confirm-button").click();
    await expect(page.getByTestId("product-result")).toContainText("deleted");
  }
}

test("a product typed in by hand reaches the shop, is edited in place and is deleted on confirmation", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await loginStaff(page, "CONTENT");
  await removeIfPresent(page);

  // --- create, with a rejected first attempt
  await page.goto("/team/produkte");
  await hydrated(page);
  await page.getByTestId("add-product").locator("summary").click();
  await page.fill("#new-name", "Testware Alpha");
  await page.fill("#new-sku", SKU);
  await page.fill("#new-description", "An article created through the back-office form to prove the product management feature works.");
  await page.fill("#new-stock", "4");
  await page.fill("#new-pack_label", "2 items");
  await page.selectOption("#new-category", { index: 1 });
  await page.fill("#new-price", "99,999");
  await page.getByRole("button", { name: "Create product" }).click();

  // A rejected form keeps what was typed and says which field is wrong.
  await expect(page.locator("#new-name")).toHaveValue("Testware Alpha");
  await expect(page.locator(`#new-price-error`)).toContainText("not a valid price");
  await expect(page.locator("#new-price")).toHaveAttribute("aria-invalid", "true");

  await page.fill("#new-price", "19.95");
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByTestId("product-result")).toContainText(SKU);

  // --- visible in the shop at once, with no rebuild and no cache to clear
  const shopper = await (await browser.newContext()).newPage();
  await shopper.goto("/suche?q=Testware");
  const link = shopper.getByRole("link", { name: /Testware Alpha/ }).first();
  await expect(link).toBeVisible();
  await shopper.goto((await link.getAttribute("href"))!);
  await expect(shopper.locator("h1")).toContainText("Testware Alpha");
  await expect(shopper.locator("main")).toContainText("€19.95");

  // --- edit: the same product, not a second one
  await page.goto(`/team/produkte?q=${SKU}`);
  const before = await page.locator("ul > li.card").count();
  await page.locator("details", { has: page.getByText("Edit all details") }).locator("summary").click();
  await expect(page.locator(`#edit-${SKU}-sku`)).toHaveAttribute("readonly", "");
  await page.fill(`#edit-${SKU}-name`, "Testware Beta");
  await page.fill(`#edit-${SKU}-price`, "24.50");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByTestId("product-result")).toContainText("updated");

  await page.goto(`/team/produkte?q=${SKU}`);
  await expect(page.locator("ul > li.card")).toHaveCount(before);
  await expect(page.locator("ul > li.card").first()).toContainText("Testware Beta");

  // The change persists for customers over a fresh request.
  await shopper.reload();
  await expect(shopper.locator("h1")).toContainText("Testware Beta");
  await expect(shopper.locator("main")).toContainText("€24.50");

  // --- delete, after a confirmation that names the consequences
  await page.getByRole("link", { name: "Delete this product …" }).first().click();
  const panel = page.getByTestId("delete-confirm");
  await expect(panel).toContainText("permanently?");
  await expect(panel).toContainText("price-history entries");
  await expect(panel).toContainText("Past orders are not affected");
  await panel.getByTestId("delete-confirm-button").click();
  await expect(page.getByTestId("product-result")).toContainText("deleted");

  await shopper.goto("/suche?q=Testware");
  await expect(shopper.getByRole("link", { name: /Testware/ })).toHaveCount(0);
  await ctx.close();
});

/**
 * Image upload (D53): the picture comes off the staff member's own computer,
 * the catalogue stores it and serves it from our own origin, and deleting the
 * product takes the stored file with it.
 */
test("a product image uploaded from the computer is stored, served by the shop and removed with the product", async ({ browser }) => {
  const sku = "E2E-UPLOAD-1";
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await loginStaff(page, "CONTENT");

  await page.goto(`/team/produkte?loeschen=${sku}`);
  if (await page.getByTestId("delete-confirm").count()) await page.getByTestId("delete-confirm-button").click();

  const sharp = (await import("sharp")).default;
  const file = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: { r: 190, g: 60, b: 40 } } }).png().toBuffer();

  await page.goto("/team/produkte");
  await hydrated(page);
  await page.getByTestId("add-product").locator("summary").click();
  await page.fill("#new-name", "Testware Foto");
  await page.fill("#new-sku", sku);
  await page.fill("#new-description", "An article whose picture was uploaded from the computer instead of linked from somewhere else.");
  await page.fill("#new-price", "12.00");
  await page.fill("#new-stock", "3");
  await page.selectOption("#new-category", { index: 1 });
  await page.setInputFiles("#new-image_url-file", { name: "kettle.png", mimeType: "image/png", buffer: file });
  await expect(page.getByText(/Selected: kettle\.png/)).toBeVisible();
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByTestId("product-result")).toContainText(sku);

  // The shop serves the picture from its own catalogue, not from another site.
  const shopper = await (await browser.newContext()).newPage();
  await shopper.goto("/suche?q=Testware+Foto");
  await shopper.goto((await shopper.getByRole("link", { name: /Testware Foto/ }).first().getAttribute("href"))!);
  const src = await shopper.locator("main img").first().getAttribute("src");
  expect(src).toMatch(/^\/api\/catalog\/bild\/[0-9a-f]{64}$/);

  const got = await shopper.request.get(src!);
  expect(got.status()).toBe(200);
  expect(got.headers()["content-type"]).toBe("image/webp");
  // Oversized photos are scaled down on the way in, so the shop never ships one.
  expect((await got.body()).length).toBeLessThan(file.length);

  // --- delete: the product goes, and so do the bytes nothing points at any more
  await page.goto(`/team/produkte?loeschen=${sku}`);
  await page.getByTestId("delete-confirm-button").click();
  await expect(page.getByTestId("product-result")).toContainText("deleted");
  expect((await shopper.request.get(src!)).status()).toBe(404);
  await ctx.close();
});
