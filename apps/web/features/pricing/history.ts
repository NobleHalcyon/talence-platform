export const PRICE_FEEDS = { scryfall: "Scryfall", mtgjson: "MTGJSON", tcgcsv: "TCGCSV" } as const;
export const PRICE_KINDS = {
  estimate: "Estimate",
  retail: "Retail",
  buylist: "Buylist",
  market: "Market",
  low: "Low listing",
  mid: "Mid listing",
  high: "High listing",
  direct_low: "Direct low",
} as const;
export const PRICE_MARKETS: Record<string, string> = {
  tcgplayer: "TCGplayer",
  cardmarket: "Cardmarket",
  cardkingdom: "Card Kingdom",
  cardhoarder: "Cardhoarder",
  cardsphere: "Cardsphere",
  manapool: "Mana Pool",
  scryfall: "Scryfall",
};
export interface HistoricalPrice {
  id: string;
  feed: keyof typeof PRICE_FEEDS;
  market: string;
  price_kind: keyof typeof PRICE_KINDS;
  currency: string;
  finish: string;
  amount: string;
  observed_at: string;
  date_only: boolean;
  ingested_at: string;
  stale_after: string;
}
export type PriceHistoryFilters = {
  feed: string;
  currency: string;
  finish: string;
  market: string;
  kind: string;
  from: string;
  before: string;
};
type Query = Record<string, string | string[] | undefined>;
function first(value: Query[string]): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}
export function parsePriceHistoryFilters(query: Query): PriceHistoryFilters {
  const feed = first(query.feed),
    currency = first(query.currency),
    finish = first(query.finish),
    market = first(query.market),
    kind = first(query.kind),
    from = first(query.from),
    before = first(query.before);
  return {
    feed: Object.hasOwn(PRICE_FEEDS, feed) ? feed : "",
    currency: ["USD", "EUR", "TIX"].includes(currency) ? currency : "",
    finish: ["nonfoil", "foil", "etched"].includes(finish) ? finish : "",
    market: Object.hasOwn(PRICE_MARKETS, market) ? market : "",
    kind: Object.hasOwn(PRICE_KINDS, kind) ? kind : "",
    from:
      /^\d{4}-\d{2}-\d{2}$/.test(from) &&
      Number.isFinite(Date.parse(from)) &&
      new Date(from).toISOString().slice(0, 10) === from
        ? from
        : "",
    before: /^[1-9]\d*$/.test(before) && Number.isSafeInteger(Number(before)) ? before : "",
  };
}
export function priceHistoryHref(
  printingId: string,
  filters: PriceHistoryFilters,
  before = "",
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, before }))
    if (value) query.set(key, value);
  return `/app/catalog/printings/${printingId}/prices${query.size ? `?${query}` : ""}`;
}
export function parseHistoricalPrices(value: unknown): HistoricalPrice[] {
  if (
    !value ||
    typeof value !== "object" ||
    !("observations" in value) ||
    !Array.isArray(value.observations) ||
    value.observations.length > 101
  )
    throw new Error("invalid_price_history");
  return value.observations.map((item: unknown) => {
    if (!item || typeof item !== "object") throw new Error("invalid_price_history");
    const row = item as Record<string, unknown>;
    if (
      typeof row.id !== "string" ||
      !/^[1-9]\d*$/.test(row.id) ||
      typeof row.feed !== "string" ||
      !Object.hasOwn(PRICE_FEEDS, row.feed) ||
      typeof row.market !== "string" ||
      !/^[a-z][a-z0-9_]{1,39}$/.test(row.market) ||
      typeof row.price_kind !== "string" ||
      !Object.hasOwn(PRICE_KINDS, row.price_kind) ||
      typeof row.currency !== "string" ||
      !/^[A-Z]{3}$/.test(row.currency) ||
      typeof row.finish !== "string" ||
      !["nonfoil", "foil", "etched"].includes(row.finish) ||
      typeof row.amount !== "string" ||
      !/^\d{1,10}(\.\d{1,4})?$/.test(row.amount) ||
      typeof row.date_only !== "boolean" ||
      [row.observed_at, row.ingested_at, row.stale_after].some(
        (v) => typeof v !== "string" || !Number.isFinite(Date.parse(v)),
      )
    )
      throw new Error("invalid_price_history");
    return row as unknown as HistoricalPrice;
  });
}
