import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("collector variants show their treatments and verified original wording", async ({
  page,
}, testInfo) => {
  await page.goto("/app/catalog/printings/1bc45d25-b74e-4a59-a00d-0db53651386c");
  const selector = page.getByRole("combobox", { name: "Collector number" });
  await expect(selector).toHaveValue("373");
  await expect(selector.locator("option:checked")).toHaveText("#373 · Galaxy foil");
  expect(
    await selector.evaluate((element: HTMLSelectElement) => {
      const style = getComputedStyle(element);
      const context = document.createElement("canvas").getContext("2d")!;
      context.font = style.font;
      return (
        element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) >=
        context.measureText(element.selectedOptions[0]!.text).width
      );
    }),
  ).toBe(true);
  await page.getByRole("radio", { name: "Printed", exact: true }).click();
  const text = page.getByRole("region", { name: "Printed card text" });
  await expect(text).toContainText("hands are touching A Real Handful");
  await expect(text).toContainText("Alien Child Guest");
  await expect(page.getByText(/Printed (type|wording) unavailable/)).toHaveCount(0);
  const toggle = (await page.getByRole("radiogroup", { name: "Card text view" }).boundingBox())!;
  const name = (await text.getByRole("heading", { level: 2 }).boundingBox())!;
  expect(Math.abs(toggle.x - name.x)).toBeLessThan(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.screenshot({
    path: testInfo.outputPath("collector-variant.png"),
    animations: "disabled",
  });
  await selector.selectOption("87");
  await expect(page).toHaveURL(/ef3e053a-1287-4f4d-b1c2-daf0819c9230/);
  await expect(selector.locator("option:checked")).toHaveText("#87 · Standard");
});

test("two and three color backgrounds blend horizontally into the artwork", async ({
  page,
}, testInfo) => {
  for (const [id, name] of [
    ["a78ab8fe-4499-4860-87d3-f8707398c00c", "Abaddon the Despoiler"],
    ["6cb72a64-89e7-4b0e-a3d3-1309829071d2", "Exava, Rakdos Blood Witch"],
  ]) {
    await page.goto(`/app/catalog/printings/${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name!);
    const gradient = page.locator("[class*='identityGradient']");
    expect(await gradient.evaluate((element) => getComputedStyle(element).backgroundImage)).toMatch(
      /^linear-gradient\(90deg/,
    );
    await expect
      .poll(() =>
        page
          .locator("[class*='backgroundArt']")
          .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
      )
      .toBe(true);
    await expect
      .poll(
        () =>
          page
            .locator("[class*='imageColumn'] img")
            .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
        { timeout: 15000 },
      )
      .toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${id}.png`) });
  }
});

test("muted multicolor artifact keeps the compact header and inline legalities", async ({
  page,
}, testInfo) => {
  await page.goto("/app/catalog/printings/e960ff2c-1863-40cb-9ebf-49e2ea5480dc");
  const surface = page.locator("[class*='cardSurface']");
  await expect(surface.getByRole("heading", { level: 1 })).toHaveText("Reaper King");
  const image = surface.getByRole("img", { name: "Reaper King", exact: true });
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  const header = surface.locator(":scope > header");
  const prices = header.getByLabel("Nonfoil prices in USD", { exact: true });
  const headerBox = (await header.boundingBox())!;
  const priceBox = (await prices.boundingBox())!;
  expect(Math.abs(priceBox.x + priceBox.width - headerBox.x - headerBox.width)).toBeLessThan(2);
  const finishBox = (await page.getByRole("radiogroup", { name: "Pricing finish" }).boundingBox())!;
  if (testInfo.project.name === "chromium") {
    expect(
      Math.abs(priceBox.y + priceBox.height / 2 - finishBox.y - finishBox.height / 2),
    ).toBeLessThan(2);
  } else {
    expect(priceBox.y).toBeGreaterThan(finishBox.y + finishBox.height);
  }
  const identity = surface.getByRole("list", { name: "Color identity" });
  const banners = identity.getByRole("img");
  await expect(banners).toHaveCount(5);
  expect(
    await banners.evaluateAll((images) => images.map((img) => img.getAttribute("alt"))),
  ).toEqual(["White", "Blue", "Black", "Red", "Green"]);
  await expect(identity).toHaveCSS("gap", "5px");
  const surfaceBox = (await surface.boundingBox())!;
  const bannerBox = (await identity.boundingBox())!;
  expect(bannerBox.y).toBeLessThan(surfaceBox.y);
  expect(surfaceBox.x + surfaceBox.width - bannerBox.x - bannerBox.width).toBeCloseTo(6, 0);
  if (testInfo.project.name === "mobile-chromium") {
    const backBox = (await header.getByRole("link", { name: "Back to catalog" }).boundingBox())!;
    expect(bannerBox.y + bannerBox.height).toBeLessThan(backBox.y);
  }
  const divider = (await surface.getByRole("separator").boundingBox())!;
  expect(divider.height).toBe(1);
  expect(divider.width / headerBox.width).toBeCloseTo(0.95, 2);
  const cardBox = (await image.boundingBox())!;
  expect(cardBox.width).toBeLessThanOrEqual(327);
  const textBox = (await surface.getByRole("region", { name: "Oracle card text" }).boundingBox())!;
  const toggleBox = (await surface
    .getByRole("radiogroup", { name: "Card text view" })
    .boundingBox())!;
  expect(Math.abs(toggleBox.x - textBox.x)).toBeLessThan(2);
  if (testInfo.project.name === "chromium") {
    expect(Math.abs(cardBox.y - toggleBox.y)).toBeLessThan(2);
  } else {
    expect(cardBox.y + cardBox.height).toBeLessThan(toggleBox.y);
  }
  const legalityBox = (await surface
    .getByRole("list", { name: "Format legalities" })
    .boundingBox())!;
  expect(legalityBox.y).toBeGreaterThan(textBox.y + textBox.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("multicolor-artifact.png") });
});

test("card page keeps selected printing, prices and text together", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(
    "/app/catalog/printings/00000000-0000-4000-8000-000000000101?from=%2Fapp%2Fcatalog%3Fq%3DBlack",
  );
  await expect(
    page.getByRole("heading", { name: "Black Lotus", exact: true, level: 1 }),
  ).toBeVisible();
  await expect(page.getByLabel("Set", { exact: true })).toHaveValue("LEA");
  await expect(page.getByRole("list", { name: "Color identity" }).getByRole("img")).toHaveAttribute(
    "alt",
    "Colorless",
  );
  await expect(page.locator("[aria-hidden='true'][class*='background'] img")).toHaveAttribute(
    "src",
    /art_crop\/front\/b\/0\/b0faa7f2/,
  );
  await expect(page.getByLabel("Language", { exact: true })).toHaveValue("en");
  const back = await page.getByRole("link", { name: "Back to catalog" }).boundingBox();
  const name = await page.getByRole("heading", { level: 1 }).boundingBox();
  expect(back!.y).toBeLessThan(name!.y);
  await expect(page.getByText("Oracle identity", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Catalog freshness")).toHaveCount(0);
  const quotes = page.getByLabel("Nonfoil prices in USD", { exact: true });
  await quotes.getByLabel("TCGplayer Market Price: $1.23, up", { exact: true }).focus();
  await expect(
    page.getByRole("tooltip").filter({ hasText: "TCGplayer Market Price" }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("tooltip").filter({ hasText: "TCGplayer Market Price" }).first(),
  ).toContainText("Refreshed");
  const tooltipBounds = (await page
    .getByRole("tooltip")
    .filter({ hasText: "TCGplayer Market Price" })
    .first()
    .boundingBox())!;
  expect(tooltipBounds.x).toBeGreaterThanOrEqual(0);
  expect(tooltipBounds.x + tooltipBounds.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(tooltipBounds.y).toBeGreaterThanOrEqual(0);
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("tooltip").filter({ hasText: "TCGplayer Market Price" }).first(),
  ).not.toBeVisible();
  await page.getByRole("radio", { name: "Printed", exact: true }).click();
  await expect(page.getByRole("region", { name: "Printed card text" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Printed card text" })).toContainText("discarded");
  await expect(page.getByRole("region", { name: "Oracle card text" })).not.toBeVisible();
  await page.getByRole("radio", { name: "Oracle", exact: true }).click();
  await expect(page.getByRole("region", { name: "Oracle card text" })).toContainText("Sacrifice");
  await expect(page.getByLabel("Commander: banned", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Vintage: restricted", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "All printing prices" })).toContainText(
    "Limited Edition Alpha",
  );
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("card.png"), fullPage: true });
  await page.getByRole("heading", { name: "Price history", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("history.png") });
  await page.getByRole("heading", { name: "All prices", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("all-prices.png") });
  await page.getByLabel("Set", { exact: true }).selectOption("2ED");
  await expect(page).toHaveURL(/printings\/00000000-0000-4000-8000-000000000105/);
  await expect(page.getByLabel("Set", { exact: true })).toHaveValue("2ED");
  await expect(page.locator("[aria-hidden='true'][class*='background'] img")).toHaveAttribute(
    "src",
    /art_crop\/front\/4\/a\/4a2e428c/,
  );
  await page.getByRole("link", { name: "Back to catalog" }).click();
  await expect(page).toHaveURL(/catalog\?q=Black$/);
  expect(errors).toEqual([]);
});

test("foreign printing history uses matching English and finish controls", async ({
  page,
}, testInfo) => {
  await page.goto("/app/catalog/printings/00000000-0000-4000-8000-000000000103");
  await expect(page.getByLabel("Language", { exact: true })).toHaveValue("ja");
  await expect(
    page.getByText("History uses the English printing with the same set and collector number."),
  ).toBeVisible();
  await page
    .getByRole("radiogroup", { name: "Pricing finish" })
    .getByRole("radio", { name: "Foil", exact: true })
    .click();
  await expect(page).toHaveURL(/finish=foil/);
  await expect(page.getByLabel("Foil prices in USD", { exact: true })).toContainText("$2.46");
  await page.getByLabel("Language", { exact: true }).selectOption("en");
  await expect(page).toHaveURL(/000000000106/);
  await expect(page.getByLabel("Language", { exact: true })).toHaveValue("en");
  await expect(page.getByText(/History uses the English printing/)).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("language-finish.png"), fullPage: true });
});

test("printing rows preview and open the exact printing and finish", async ({ page }, testInfo) => {
  await page.goto("/app/catalog/printings/00000000-0000-4000-8000-000000000101");
  const row = page.getByRole("row").filter({ hasText: "Unlimited Edition" }).first();
  await row.scrollIntoViewIfNeeded();
  if (testInfo.project.name === "chromium") {
    await row.hover();
    const preview = page.getByRole("complementary", { name: "Printing preview" });
    await expect(preview).toBeVisible();
    await expect(preview.getByRole("img")).toHaveAttribute("src", /cards\.scryfall\.io\/png\//);
    await expect
      .poll(
        () =>
          preview
            .getByRole("img")
            .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
        { timeout: 15000 },
      )
      .toBe(true);
    await page.screenshot({ path: testInfo.outputPath("printing-preview.png") });
    await page.keyboard.press("Escape");
    await expect(preview).not.toBeVisible();
    await row.getByRole("link").focus();
    await expect(preview).toBeVisible();
    await preview.getByRole("link").click();
  } else {
    await row.getByRole("link").click();
  }
  await expect(page).toHaveURL(/000000000105.*finish=nonfoil/);
  await expect(page.getByLabel("Set", { exact: true })).toHaveValue("2ED");
  await expect(page.getByRole("radio", { name: "Nonfoil", exact: true })).toBeChecked();
});

test("fixed card art and gradient stay behind a continuous card surface", async ({
  page,
}, testInfo) => {
  await page.goto("/app/catalog/printings/c7e71299-98f6-494e-b187-8d22ce5f50af");
  await page.getByRole("radio", { name: "Printed", exact: true }).click();
  await expect(page.getByRole("region", { name: "Printed card text" })).toContainText(
    "tokens into play",
  );
  await expect(page.getByText("Printed wording unavailable.")).toHaveCount(0);
  await expect(
    page.getByRole("list", { name: "Format legalities" }).getByRole("listitem"),
  ).toHaveCount(20);
  const header = page.locator("[class*='cardSurface'] > header");
  await expect(header.getByRole("link", { name: "Back to catalog" })).toHaveCount(1);
  await expect(header.getByRole("link", { name: "Back to catalog" })).toHaveCSS(
    "padding",
    "5px 0px",
  );
  expect((await page.getByLabel("Set", { exact: true }).boundingBox())!.width).toBeLessThan(160);
  const background = page.locator("[aria-hidden='true'][class*='background']");
  const effect = page.locator("[class*='identityGradient']");
  const surface = page.locator("[class*='cardSurface']");
  await expect(surface.getByRole("heading", { level: 1 })).toHaveText("Doubling Season");
  await expect(surface.getByRole("region", { name: "Printed card text" })).toBeVisible();
  await expect(surface.getByRole("list", { name: "Format legalities" })).toBeVisible();
  await expect
    .poll(() =>
      surface
        .getByRole("img", { name: "Doubling Season", exact: true })
        .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
    )
    .toBe(true);
  await expect(surface).toHaveCSS("background-color", "rgba(255, 255, 255, 0.85)");
  await expect(
    surface.getByRole("list", { name: "Color identity" }).getByRole("img"),
  ).toHaveAttribute("alt", "Green");
  await expect(background).toHaveCSS("position", "fixed");
  await expect(background).toHaveCSS("background-color", "rgb(40, 42, 46)");
  const art = background.locator("img");
  await expect(art).toHaveAttribute("src", /art_crop\/front\/c\/7\/c7e71299/);
  await expect(art).toHaveCSS("filter", "blur(6px)");
  await expect(art).toHaveCSS("object-position", "50% 50%");
  await expect
    .poll(() => art.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  const decoration = await effect.evaluate((element) => ({
    height: element.getBoundingClientRect().height,
    viewportHeight: window.innerHeight,
    mask: getComputedStyle(element).maskImage,
    gradient: getComputedStyle(element).backgroundImage,
    texture: getComputedStyle(element, "::after").backgroundImage,
  }));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()!.width,
  );
  expect(decoration.height).toBeCloseTo(decoration.viewportHeight * 0.48, 0);
  expect(decoration.mask).toContain("linear-gradient");
  expect(decoration.gradient).not.toContain("conic");
  expect(decoration.texture).toContain("constellations-abstract.png");
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
  await page.getByRole("heading", { level: 1 }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("constellation-header.png") });
  const fixedBefore = await background.boundingBox();
  await page.getByRole("list", { name: "Format legalities" }).scrollIntoViewIfNeeded();
  expect(await background.boundingBox()).toEqual(fixedBefore);
  await page.screenshot({ path: testInfo.outputPath("legality-pills.png") });
});
