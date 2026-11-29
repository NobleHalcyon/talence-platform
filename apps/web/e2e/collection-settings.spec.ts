import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  PREVIEW_COLLECTION_ID,
  PREVIEW_TRADE_COLLECTION_ID,
} from "../features/collections/preview-constants";

test("collection header, settings and catalog background selection remain accessible and responsive", async ({
  page,
}, testInfo) => {
  await page.route("https://cards.scryfall.io/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/gif",
      body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64"),
    }),
  );
  await page.goto(`/app/collections/${PREVIEW_COLLECTION_ID}`);
  const heading = page.getByRole("heading", { name: "Main Collection", exact: true });
  const settings = page.getByRole("button", { name: "Collection settings", exact: true });
  await expect(heading).toBeVisible();
  await expect(page.getByText(/^Created -/)).toBeVisible();
  await expect(page.getByText(/^Updated -/)).toBeVisible();
  await expect(page.getByLabel("Collection totals")).toContainText(
    "Cards7Partial estimated value$25,016.90",
  );
  await expect(page.getByText("Inventory last changed", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Price observations used", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Edit collection details", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Export", exact: true })).toBeVisible();
  const titleBounds = await heading.boundingBox();
  const gearBounds = await settings.boundingBox();
  expect(titleBounds!.x).toBeLessThan(64);
  expect(gearBounds!.x).toBeGreaterThan(titleBounds!.x + titleBounds!.width);
  expect(gearBounds!.x - titleBounds!.x - titleBounds!.width).toBeLessThan(24);
  expect(
    Math.abs(gearBounds!.y + gearBounds!.height / 2 - titleBounds!.y - titleBounds!.height / 2),
  ).toBeLessThan(2);
  await page.getByLabel("Collection estimated value", { exact: true }).focus();
  await expect(page.getByRole("tooltip")).toContainText("Source: Scryfall");
  await expect(page.getByRole("tooltip")).toContainText("4 cards unpriced");
  await page.keyboard.press("Escape");
  await settings.focus();
  await page.screenshot({ path: testInfo.outputPath("collection-detail.png"), fullPage: true });
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);

  await settings.click();
  const dialog = page.getByRole("dialog", { name: "Collection settings", exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: "Collection name" })).toHaveValue(
    "Main Collection",
  );
  await expect(dialog.getByRole("link", { name: "History", exact: true })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Export" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Archive", exact: true })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Delete", exact: true })).toBeDisabled();
  const source = dialog.getByRole("combobox", { name: "Background", exact: true });
  const save = dialog.getByRole("button", { name: "Save changes" });
  await source.selectOption("site");
  await expect(dialog.getByText(/Site backgrounds will appear here when published/)).toBeVisible();
  await expect(save).toBeDisabled();
  await source.selectOption("printing");
  const search = dialog.getByRole("searchbox", { name: "Search catalog artwork" });
  await search.fill("Black Lotus");
  await search.press("Enter");
  const artwork = dialog.getByRole("button", { name: /Black Lotus LEA #232/ });
  await expect(artwork).toBeVisible();
  await artwork.click();
  await expect(artwork).toHaveAttribute("aria-pressed", "true");
  await expect(
    dialog.getByRole("img", { name: /^Selected background: Black Lotus/ }),
  ).toBeVisible();
  await expect(save).toBeEnabled();
  expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("collection-settings.png"), fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(settings).toBeFocused();
  await settings.click();
  await expect(source).toHaveValue("default");
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();

  await page.goto(`/app/collections/${PREVIEW_TRADE_COLLECTION_ID}`);
  await expect(page.locator('main img[src*="/art_crop/"]')).toBeVisible();
  const background = page.locator('[data-collection-artwork="page"] img');
  const savedArtwork = await background.getAttribute("src");
  await expect(background).toHaveCSS("filter", "blur(6px)");
  await page.goto("/app/collections");
  const cardArt = page
    .getByRole("link", { name: "Trade Binder" })
    .locator("..")
    .locator('[data-collection-artwork="tile"] img');
  await expect(cardArt).toHaveAttribute("src", savedArtwork!);
  await expect(cardArt).toHaveCSS("filter", "blur(6px)");
  await page.screenshot({
    path: testInfo.outputPath("collections-background.png"),
    fullPage: true,
  });
  await page.goto(`/app/collections/${PREVIEW_TRADE_COLLECTION_ID}/history`);
  await expect(page.locator('main img[src*="/art_crop/"]')).toBeVisible();
  await page.goto(`/app/collections/${PREVIEW_TRADE_COLLECTION_ID}`);
  await page.getByRole("button", { name: "Collection settings", exact: true }).click();
  await dialog.getByRole("button", { name: "Archive", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "Archive Trade Binder?" });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Archive", exact: true })).toBeFocused();
  await dialog.getByRole("textbox", { name: "Collection name" }).fill("Preview edit");
  await save.click();
  // Static previews exercise the save interaction; PostgreSQL tests verify persistent readback.
  await expect(dialog).not.toBeVisible();
});
