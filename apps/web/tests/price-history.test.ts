import { describe, expect, it } from "vitest";
import {
  parseHistoricalPrices,
  parsePriceHistoryFilters,
  priceHistoryHref,
} from "@/features/pricing/history";
import { isDataset, parseScheduleForm } from "@/features/integrations/query";

const observation = {
  id: "123",
  feed: "mtgjson",
  market: "cardkingdom",
  price_kind: "buylist",
  currency: "USD",
  finish: "foil",
  amount: "1.2300",
  observed_at: "2026-11-25T00:00:00Z",
  date_only: true,
  ingested_at: "2026-11-26T00:00:00Z",
  stale_after: "2026-11-26T12:00:00Z",
};
describe("price history", () => {
  it("retains source, market, price meaning, and original observation date", () => {
    expect(parseHistoricalPrices({ observations: [observation] })).toEqual([observation]);
    expect(
      parseHistoricalPrices({ observations: [{ ...observation, amount: "0.0000" }] })[0],
    ).toMatchObject({ amount: "0.0000" });
  });
  it.each([null, "NaN", "-1.0000", 0])(
    "rejects invalid amount %s without inventing a zero price",
    (amount) => {
      expect(() => parseHistoricalPrices({ observations: [{ ...observation, amount }] })).toThrow();
    },
  );
  it("bounds date/cursor/filter input and preserves filters on older pages", () => {
    expect(
      parsePriceHistoryFilters({
        feed: "https://untrusted",
        from: "2026-02-30",
        before: "999999999999999999",
      }),
    ).toMatchObject({ feed: "", from: "", before: "" });
    const filters = parsePriceHistoryFilters({
      feed: "mtgjson",
      market: "cardkingdom",
      kind: "buylist",
      from: "2026-11-01",
    });
    expect(priceHistoryHref("printing", filters, "123")).toContain("kind=buylist");
    expect(priceHistoryHref("printing", filters, "123")).toContain("before=123");
  });
  it("supports pricing syncs but keeps backfills manual and daily sources on daily cadence", () => {
    expect(isDataset("mtgjson_history")).toBe(true);
    expect(isDataset("tcgcsv_prices")).toBe(true);
    expect(isDataset("toString")).toBe(false);
    const form = new FormData();
    form.set("dataset", "mtgjson_prices");
    form.set("nextRunAt", "2026-11-27T16:00");
    form.set("intervalHours", "12");
    expect(parseScheduleForm(form)).toBeNull();
    form.set("intervalHours", "24");
    expect(parseScheduleForm(form)).toMatchObject({ dataset: "mtgjson_prices", interval: 24 });
    form.set("dataset", "mtgjson_history");
    expect(parseScheduleForm(form)).toBeNull();
  });
});
