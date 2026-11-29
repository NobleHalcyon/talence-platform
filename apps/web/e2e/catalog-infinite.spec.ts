import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // Six-row phone batches let the small static catalog exercise real continuation requests.
  await page.setViewportSize({ width: 390, height: 700 });
  await page.route("https://cards.scryfall.io/**", async (route) =>
    route.fulfill({
      contentType: "image/gif",
      body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64"),
    }),
  );
});

test("scroll appends cards and Back restores loaded results and position", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let requests = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/catalog/search?**", async (route) => {
    requests++;
    await gate;
    await route.continue();
  });
  await page.goto("/app/catalog?nondefault=1&variants=all");
  await expect(page).toHaveURL(/page_size=6/);
  const cards = page.getByRole("link", { name: /^View / });
  await expect(cards).toHaveCount(6);
  await expect(page.getByRole("link", { name: /^(Next|Previous)( page)?$/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Load more", exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Loading…" })).toBeDisabled();
  expect(requests).toBe(1);
  release();
  await expect(cards).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Load more", exact: true })).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]cursor=/);
  await page.getByRole("link", { name: "View Treasure", exact: true }).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await page.getByRole("link", { name: "View Treasure", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Treasure", level: 1 })).toBeVisible();
  await page.goBack();
  await expect(cards).toHaveCount(7);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before - 150);
  expect(requests).toBe(1);
  await page.screenshot({
    path: testInfo.outputPath("catalog-scrolled.png"),
    animations: "disabled",
  });
  await page.getByRole("searchbox").scrollIntoViewIfNeeded();
  await page.getByRole("searchbox").fill("Delver");
  await expect(page).toHaveURL(/q=Delver/);
  await expect(cards).toHaveCount(1);
  await expect(page.getByRole("link", { name: "View Treasure", exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("table continuation keeps existing rows through an error and retry", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/catalog/search?**", async (route) => {
    requests++;
    if (requests === 1)
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ ok: false, reason: "service_unavailable" }),
      });
    else await route.continue();
  });
  await page.goto("/app/catalog?nondefault=1&variants=all&view=table");
  await expect(page).toHaveURL(/page_size=6/);
  const entries = page.getByRole("region", { name: "Catalog results" }).locator("tbody tr");
  await expect(entries).toHaveCount(6);
  await page.getByRole("button", { name: "Load more", exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeVisible();
  await expect(entries).toHaveCount(6);
  expect(requests).toBe(1);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(entries).toHaveCount(7);
  expect(requests).toBe(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);
});

test("automatic loading observes the nested main scroller", async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        const style = document.createElement("style");
        style.textContent = "#main-content { height: 520px; overflow-y: auto !important; }";
        document.head.append(style);
      },
      { once: true },
    );
  });
  let requests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/catalog/search") requests++;
  });
  await page.goto("/app/catalog?nondefault=1&variants=all");
  await expect(page).toHaveURL(/page_size=6/);
  await expect(page.getByRole("link", { name: /^View / })).toHaveCount(6);
  await expect(page.locator("#main-content")).toHaveCSS("overflow-y", "auto");
  await expect(page.getByRole("button", { name: "Load more", exact: true })).toBeEnabled();
  await page.locator("#main-content").evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(page.getByRole("link", { name: /^View / })).toHaveCount(7);
  expect(requests).toBe(1);
});
