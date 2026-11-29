import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("printing prices distinguish feed, marketplace, and buylist history", async ({
  page,
}, testInfo) => {
  await page.goto("/app/catalog/printings/00000000-0000-4000-8000-000000000101");
  await page.getByRole("link", { name: "All observations", exact: true }).click();
  await expect(page).toHaveURL(/\/prices$/, { timeout: 20_000 });
  await expect(page.getByRole("region", { name: "Price observations" })).toBeVisible();
  await expect(page.getByText("1.23 USD", { exact: true })).toBeVisible();
  await page.getByLabel("Feed", { exact: true }).selectOption("mtgjson");
  await page.getByLabel("Price type", { exact: true }).selectOption("buylist");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page).toHaveURL(/kind=buylist/);
  await expect(page.getByText("0.50 USD", { exact: true })).toBeVisible();
  await expect(page.getByText("1.23 USD", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Price observations" })).toContainText(
    "Card Kingdom",
  );
  await expect(page.getByRole("region", { name: "Price observations" })).toContainText(
    "via MTGJSON",
  );
  expect(
    await page
      .getByRole("region", { name: "Price observations" })
      .evaluate((table) => table.scrollWidth <= table.clientWidth),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(
    false,
  );
  await page.screenshot({ path: testInfo.outputPath("price-history.png"), fullPage: true });
});
