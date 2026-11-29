import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { PRIVATE_BETA_FIXTURE_USERS } from "../../../scripts/seed-private-beta-fixture.mjs";

const tinySvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>`;

test("supplemental cards are hidden until explicitly enabled", async ({ page }, testInfo) => {
  await page.goto("/app/catalog?q=17-Year+Cicadas");
  const toggle = page.getByRole("checkbox", { name: "Show supplemental cards", exact: true });
  await expect(toggle).not.toBeChecked();
  await expect(page.getByRole("heading", { name: "No printings match" })).toBeVisible();
  await toggle.check();
  await expect(page).toHaveURL(/nondefault=1/);
  await expect(page.getByRole("link", { name: "View 17-Year Cicadas", exact: true })).toHaveCount(
    1,
  );
  await page.reload();
  await expect(toggle).toBeChecked();
  await page.waitForLoadState("networkidle");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("supplemental-toggle.png"), caret: "initial" });
  await toggle.uncheck();
  await expect(page).not.toHaveURL(/nondefault=1/);
  await expect(page.getByRole("heading", { name: "No printings match" })).toBeVisible();
});

test("catalog searches after idle typing and keeps every query word", async ({ page }) => {
  await page.goto("/app/catalog?sort=mana_value&sort_dir=desc");
  const input = page.getByRole("searchbox", { name: "Search" });
  await expect(input).toBeVisible();
  await page.waitForLoadState("networkidle");
  await input.fill("Lotus Black");
  await expect(page).toHaveURL(/q=Lotus\+Black/);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Lotus Black");
  await expect(page.getByRole("link", { name: "View Black Lotus", exact: true })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /View Lightning Bolt|View Delver/ })).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("sort")).toBe("mana_value");
  expect(new URL(page.url()).searchParams.get("sort_dir")).toBe("desc");
  await input.fill("Black Sentinel");
  await expect(page.getByRole("heading", { name: "No printings match" })).toBeVisible();
  await input.clear();
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect(page.getByRole("link", { name: "View Black Lotus", exact: true })).toHaveCount(1);
  await input.fill("Delver");
  await input.press("Enter");
  await expect(page).toHaveURL(/q=Delver/);
  await expect(page.getByRole("link", { name: /^View Delver of Secrets/ })).toHaveCount(1);
  await page.goBack();
  await expect(input).toHaveValue("");
});

test.beforeEach(async ({ page }) => {
  await page.route("**/api/catalog/assets/**", async (route) => {
    await route.fulfill({ status: 200, contentType: "image/svg+xml", body: tinySvg });
  });
  await page.route("**/api/catalog/facets**", async (route) => {
    const field = new URL(route.request().url()).searchParams.get("field");
    const items =
      field === "set"
        ? [
            {
              value: "LEA",
              label: "Limited Edition Alpha",
              secondary: "LEA · 1993-08-05",
              symbolUri: "/api/catalog/assets/set/lea",
            },
            {
              value: "2XM",
              label: "Double Masters",
              secondary: "2XM · 2020-08-07",
              symbolUri: "/api/catalog/assets/set/2xm",
            },
          ]
        : [];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ field, items, nextCursor: null, hasMore: false }),
    });
  });
});

test("progressive catalog filtering remains usable and accessible", async ({ page }, testInfo) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.goto("/app/catalog");
  if (new URL(page.url()).pathname === "/login") {
    const fixture = PRIVATE_BETA_FIXTURE_USERS[0]!;
    await page.getByLabel("Username or email").fill(fixture.email);
    await page.getByLabel("Password").fill(fixture.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/app(?:\/|$)/);
    await page.goto("/app/catalog");
  }
  await expect(page.getByRole("button", { name: "Color identity" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Supertype" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Card type" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Subtype" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Set" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rarity" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mana value" })).toBeVisible();
  await page.waitForLoadState("networkidle");

  const filterSurface = page.getByRole("search").locator("..");
  await expect(filterSurface.getByRole("button", { name: "Set", exact: true })).toBeVisible();
  await expect(filterSurface.getByRole("button", { name: /Advanced filters/ })).toBeVisible();

  const sort = page.getByLabel("Sort");
  const direction = page.getByLabel("Direction");
  await expect(sort.locator("option")).toHaveText([
    "Name",
    "Mana Value",
    "Latest Printing Date",
    "First Printing Date",
    "Price",
  ]);
  await expect(sort).toHaveValue("name");
  await expect(direction).toHaveValue("asc");
  expect(
    Number(await sort.evaluate((element) => getComputedStyle(element).fontWeight)),
  ).toBeGreaterThanOrEqual(600);

  const countBox = await page.getByRole("heading", { name: /results/ }).boundingBox();
  const sortBox = await sort.boundingBox();
  expect(countBox).not.toBeNull();
  expect(sortBox).not.toBeNull();
  if (testInfo.project.name !== "mobile-chromium") {
    expect(
      Math.abs(countBox!.y + countBox!.height / 2 - (sortBox!.y + sortBox!.height / 2)),
    ).toBeLessThan(24);
  }

  const setFacetResponse = page.waitForResponse((response) =>
    response.url().includes("/api/catalog/facets?field=set"),
  );
  const setTrigger = page.getByRole("button", { name: "Set", exact: true });
  await setTrigger.click();
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  await expect(setTrigger).toHaveAttribute("aria-expanded", "true");
  const setList = page.getByRole("listbox");
  await expect(setList).toBeVisible();
  const popover = setList.locator("..");
  const popoverStyle = await popover.evaluate((element) => {
    const style = getComputedStyle(element);
    return { position: style.position, zIndex: Number(style.zIndex) };
  });
  expect(popoverStyle.position).toBe(
    testInfo.project.name === "mobile-chromium" ? "absolute" : "fixed",
  );
  expect(popoverStyle.zIndex).toBeGreaterThan(100);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
  expect((await setFacetResponse).ok()).toBe(true);
  const alphaOption = setList.getByRole("option", { name: /Limited Edition Alpha/ });
  await expect(alphaOption).toBeVisible();
  await alphaOption.click();
  await expect(setList).toBeVisible();
  await setList.getByRole("option", { name: /Double Masters/ }).click();
  await expect(setList).toBeVisible();
  await expect(page).toHaveURL(/filters=/, { timeout: 15_000 });
  expect(consoleErrors).toEqual([]);
  await expect(page.getByLabel("Active filters")).toContainText("LEA/2XM");
  await page.waitForLoadState("networkidle");

  await page.keyboard.press("Escape");
  const advancedTrigger = page.getByRole("button", { name: "Advanced filters (1)" });
  await advancedTrigger.scrollIntoViewIfNeeded();
  if (testInfo.project.name === "mobile-chromium") {
    await advancedTrigger.focus();
    await page.keyboard.press("Enter");
  } else {
    await advancedTrigger.click();
  }
  const panel = page.getByRole("dialog", { name: "Advanced filters" });
  await expect(panel).toBeVisible();
  const box = await panel.boundingBox();
  expect(box).not.toBeNull();
  if (testInfo.project.name === "mobile-chromium") {
    expect(box!.width).toBeGreaterThanOrEqual(400);
    expect(box!.height).toBeGreaterThanOrEqual(800);
  } else {
    expect(box!.width).toBeGreaterThanOrEqual(520);
    expect(box!.width).toBeLessThanOrEqual(600);
  }
  await expect(panel.getByLabel("Sort")).toHaveCount(0);
  await expect(page.getByLabel("Sort")).toBeVisible();
  await panel.getByRole("button", { name: "Logic" }).click();
  await expect(panel.getByRole("checkbox", { name: "NOT group" })).toBeVisible();
  await panel.getByRole("button", { name: "Add group" }).click();
  await expect(panel.getByRole("checkbox", { name: "NOT group" })).toHaveCount(2);

  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    scan.violations.filter(
      (violation) => violation.impact === "critical" || violation.impact === "serious",
    ),
  ).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(advancedTrigger).toBeFocused();
});
