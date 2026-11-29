import { describe, expect, it } from "vitest";
import {
  cardGradient,
  cardVariantLabel,
  parseCardMarketData,
  parseCardQuotes,
  parseCardPriceRows,
  parseUnifiedCardDetail,
  priceDirection,
  languageBadge,
  languageName,
} from "@/features/catalog/card-detail";
import {
  previewUnifiedCard,
  previewCardMarkets,
  previewAllCardPrices,
} from "@/features/catalog/card-detail-preview";

const id = "00000000-0000-4000-8000-000000000101";
describe("unified card data", () => {
  it("keeps missing prices distinct from real zero and requires a paired trend baseline", () => {
    const prices = previewCardMarkets(id, "nonfoil").prices;
    prices.tcgplayer!.amount = "0.0000";
    prices.cardkingdom = null;
    expect(parseCardQuotes(prices).tcgplayer?.amount).toBe("0.0000");
    expect(parseCardQuotes(prices).cardkingdom).toBeNull();
    prices.tcgplayer!.previous_at = null;
    expect(() => parseCardQuotes(prices)).toThrow();
  });
  it.each(["NaN", "Infinity", "-1", "10000000000", "1.12345"])(
    "rejects invalid amount %s",
    (amount) => {
      const prices = previewCardMarkets(id, "nonfoil").prices;
      prices.tcgplayer!.amount = amount;
      expect(() => parseCardQuotes(prices)).toThrow();
    },
  );
  it("shows direction only when a real, different baseline exists", () => {
    const quotes = previewCardMarkets(id, "nonfoil").prices;
    expect(priceDirection(quotes.tcgplayer)).toBe("up");
    expect(priceDirection(quotes.cardkingdom)).toBe("down");
    expect(priceDirection(quotes.scryfall)).toBeNull();
    expect(priceDirection(null)).toBeNull();
    expect(
      priceDirection({ ...quotes.tcgplayer!, previous_amount: null, previous_at: null }),
    ).toBeNull();
  });
  it("bounds chart payloads and rejects unknown series", () => {
    const market = previewCardMarkets(id, "foil");
    expect(parseCardMarketData(market).points).toHaveLength(42);
    expect(() =>
      parseCardMarketData({ ...market, points: [{ ...market.points[0], provider: "unknown" }] }),
    ).toThrow();
    expect(() =>
      parseCardMarketData({ ...market, points: Array(1101).fill(market.points[0]) }),
    ).toThrow();
  });
  it("keeps original wording separate and rejects malformed printed metadata", () => {
    const detail = previewUnifiedCard({ printingId: id })!;
    const parsed = parseUnifiedCardDetail(detail)!;
    expect(parsed.printed[0]?.text).toContain("discarded");
    expect(parsed.printing.faces[0]?.oracleText).toContain("Sacrifice");
    expect(() =>
      parseUnifiedCardDetail({ ...detail, printed: [{ ...detail.printed[0], manaCost: 2 }] }),
    ).toThrow();
  });
  it("keeps finish rows distinct and permits only supported finishes", () => {
    const rows = previewAllCardPrices("00000000-0000-4000-8000-000000000103");
    expect(parseCardPriceRows({ rows }).map((r) => r.finish)).toContain("foil");
    expect(rows.every((r) => r.language === "en")).toBe(true);
    expect(() => parseCardPriceRows({ rows: [{ ...rows[0], finish: "glossy" }] })).toThrow();
  });
  it("orders multicolor gradients WUBRG and gives black and colorless distinct backgrounds", () => {
    const fiveColor = cardGradient(["G", "R", "B", "U", "W"]);
    expect(fiveColor).toMatch(/^linear-gradient\(90deg/);
    expect(fiveColor).toMatch(/#e9e2cb.*#376f98.*#17121e.*#a34e40.*#38785c/);
    expect(cardGradient(["R", "B", "U"])).toMatch(/#236da7.*#100d18.*#b64235/);
    expect(cardGradient(["B"])).toContain("#100d18");
    expect(cardGradient([])).toContain("#a7b6c7");
    expect(languageName("ja")).toBe("Japanese");
    expect(languageBadge("zhs")).toBe("ZH");
  });
  it("labels collector variants from provider treatments without calling every foil etched", () => {
    const detail = previewUnifiedCard({ printingId: "1bc45d25-b74e-4a59-a00d-0db53651386c" })!;
    const labels = detail.variants.map(cardVariantLabel);
    expect(labels).toContain("#373 · Galaxy foil");
    expect(labels).toContain("#87 · Standard");
    const abaddon = previewUnifiedCard({ printingId: "a78ab8fe-4499-4860-87d3-f8707398c00c" })!;
    expect(cardVariantLabel(abaddon.variants.find((v) => v.collector_number === "178")!)).toBe(
      "#178 · Surge foil · Thick stock",
    );
    expect(cardVariantLabel(abaddon.variants.find((v) => v.collector_number === "319")!)).toBe(
      "#319 · Etched · Thick stock",
    );
  });
  it("retains linked original wording provenance and rejects malformed treatments", () => {
    const detail = previewUnifiedCard({ printingId: "1bc45d25-b74e-4a59-a00d-0db53651386c" })!;
    const parsed = parseUnifiedCardDetail(detail)!;
    expect(parsed.printed[0]?.text).toContain("hands are touching A Real Handful");
    expect(parsed.printed[0]?.sourceCollectorNumber).toBe("87");
    expect(parsed.printing.oracleText).toContain("hands are touching this creature");
    expect(() =>
      parseUnifiedCardDetail({
        ...detail,
        variants: [{ ...detail.variants[0], promo_types: [42] }],
      }),
    ).toThrow();
  });
});
