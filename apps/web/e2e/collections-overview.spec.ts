import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("collections overview controls, protected menus, confirmations and card navigation", async ({
  page,
}, testInfo) => {
  await page.goto("/app/collections");
  await expect(page.getByRole("heading", { name: "Collections", exact: true })).toBeVisible();
  const filter = page.getByRole("combobox", { name: "Collection status" });
  const add = page.getByRole("button", { name: "Add New" });
  const selectBounds = await filter.boundingBox();
  const addBounds = await add.boundingBox();
  expect(selectBounds?.width).toBe(addBounds?.width);
  expect(selectBounds?.height).toBe(addBounds?.height);
  expect(selectBounds?.y).toBe(addBounds?.y);
  if (testInfo.project.name === "chromium") {
    const heading = await page
      .getByRole("heading", { name: "Collections", exact: true })
      .boundingBox();
    expect(
      Math.abs(heading!.y + heading!.height / 2 - (addBounds!.y + addBounds!.height / 2)),
    ).toBeLessThan(2);
  }
  await expect(page.getByRole("img", { name: "Default collection" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Private collection" })).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Open collection" })).toHaveCount(0);
  await expect(page.getByText("Printings", { exact: true })).toHaveCount(0);
  const mainCard = page.getByRole("link", { name: "Main Collection" });
  await expect(
    mainCard.getByText("7 Cards - $25,016.90 Partial Estimated Value", { exact: true }),
  ).toBeVisible();
  await expect(mainCard.locator("p").filter({ hasText: "Source: Scryfall" })).toHaveCount(0);
  await expect(mainCard).toHaveAccessibleDescription(
    /Source: Scryfall.*Prices observed.*4 cards unpriced/,
  );
  if (testInfo.project.name === "chromium") {
    await mainCard
      .getByText("7 Cards - $25,016.90 Partial Estimated Value", { exact: true })
      .hover();
    await expect(page.getByRole("tooltip")).toContainText("Source: Scryfall");
    await expect(page.getByRole("tooltip")).toContainText("Prices observed");
    await page.getByRole("heading", { name: "Collections", exact: true }).hover();
  }
  await expect(page.getByRole("img", { name: /Value .* since yesterday/ })).toHaveCount(0);

  await page.screenshot({ path: testInfo.outputPath("collections-overview.png"), fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  const accessibility = await new AxeBuilder({ page }).include("main").analyze();
  expect(accessibility.violations).toEqual([]);

  await add.click();
  const create = page.getByRole("dialog", { name: "Create collection" });
  await expect(create).toBeVisible();
  await expect(create.getByRole("textbox", { name: "Collection name" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(create).not.toBeVisible();
  await expect(add).toBeFocused();

  await page.getByRole("button", { name: "Actions for Main Collection" }).click();
  await expect(page.getByRole("menuitem", { name: "Set as Default" })).toBeDisabled();
  await expect(page.getByRole("menuitem", { name: "Archive" })).toBeDisabled();
  await expect(page.getByRole("menuitem", { name: "Delete" })).toBeDisabled();
  await page.keyboard.press("Escape");

  const tradeActions = page.getByRole("button", { name: "Actions for Trade Binder" });
  await tradeActions.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Set as Default" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  const archive = page.getByRole("dialog", { name: "Archive Trade Binder?" });
  await expect(archive).toBeVisible();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page).toHaveURL(/\/app\/collections$/);
  await archive.getByRole("button", { name: "Cancel" }).click();
  await expect(tradeActions).toBeFocused();

  await filter.selectOption("archived");
  await expect(page).toHaveURL(/status_filter=archived/);
  await expect(page.getByRole("link", { name: "Convention Box" })).toBeVisible();
  await page.getByRole("button", { name: "Actions for Convention Box" }).click();
  await expect(page.getByRole("menuitem", { name: "Restore" })).toBeEnabled();
  await expect(page.getByRole("menuitem", { name: "Set as Default" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await filter.selectOption("all");
  await expect(page.getByRole("link", { name: "Main Collection" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Convention Box" })).toBeVisible();

  // Open through the footer, away from the title and ellipsis.
  const card = page.getByRole("link", { name: "Main Collection" });
  await card.getByText(/Last Updated -/).click();
  await expect(page).toHaveURL(/\/app\/collections\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: "Main Collection", exact: true })).toBeVisible();
});
