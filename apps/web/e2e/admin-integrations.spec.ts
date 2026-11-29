import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("integration status has compact layout and correct navigation", async ({ page }, testInfo) => {
  await page.goto("/app/admin/catalog");
  await expect(page).toHaveURL(/\/app\/admin\/integrations$/);
  await expect(page.getByRole("heading", { name: "Integration Statuses" })).toBeVisible();
  await expect(page.getByRole("status", { name: "Docker: Online", exact: true })).toBeVisible();
  await expect(page.getByRole("status", { name: "Supabase: Online", exact: true })).toBeVisible();
  await expect(
    page.getByRole("status", { name: "Integration Worker: Offline", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Sync Full catalog + prices" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sync Daily prices" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sync TCGplayer prices" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sync 90-day price history" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Queued imports" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Manual sync" })).toHaveCount(0);
  if (testInfo.project.name === "chromium") {
    const stats = await page
      .getByRole("complementary", { name: "Catalog statistics" })
      .boundingBox();
    const table = await page
      .getByRole("region", { name: "Integration statuses", exact: true })
      .boundingBox();
    expect(stats!.width / (stats!.width + table!.width)).toBeLessThanOrEqual(0.2);
    expect(stats!.x).toBeGreaterThan(table!.x);
  } else {
    await page.getByRole("button", { name: "Admin menu" }).click();
  }
  await page.getByRole("link", { name: "Scheduler", exact: true }).click();
  await expect(page.getByRole("form", { name: "New schedule" })).toBeVisible();
  await expect(page.getByLabel("First run (UTC)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete schedule" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("scheduler.png"), fullPage: true });
  if (testInfo.project.name !== "chromium")
    await page.getByRole("button", { name: "Admin menu" }).click();
  await page.getByRole("link", { name: "Status", exact: true }).click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("status.png"), fullPage: true });
});

test("logs filter attempts and expose failure details", async ({ page }, testInfo) => {
  await page.goto("/app/admin/integrations/logs");
  await expect(page.getByRole("region", { name: "Integration attempts" })).toBeVisible();
  await page.getByLabel("Status", { exact: true }).selectOption("failed");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page).toHaveURL(/result=failed/);
  await expect(page.getByText("Success", { exact: true })).toHaveCount(0);
  await page.getByText("normalization_failed", { exact: true }).click();
  await expect(page.getByText("Conflicting normalized oracle card identity.")).toBeVisible();
  await expect(page.getByText("234,000 / 0 / 0")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(
    false,
  );
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
  await page.evaluate(() => {
    (document.activeElement as HTMLElement)?.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: testInfo.outputPath("logs.png"), fullPage: true });
  await page.getByRole("link", { name: "Clear", exact: true }).click();
  await expect(
    page
      .getByRole("region", { name: "Integration attempts" })
      .getByText("Success", { exact: true }),
  ).toHaveCount(2);
});
