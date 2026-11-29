import type { CatalogLegality, CatalogSearchItem } from "./types";
import { parseCatalogSearchItem } from "./parse";

export const CARD_PROVIDERS = {
  tcgplayer: {
    name: "TCGplayer",
    type: "Market Price",
    icon: "/providers/tcgplayer.ico",
    color: "#1764ad",
  },
  cardkingdom: {
    name: "Card Kingdom",
    type: "Retail Price",
    icon: "/providers/cardkingdom.ico",
    color: "#32744f",
  },
  scryfall: {
    name: "Scryfall",
    type: "USD Estimate",
    icon: "/providers/scryfall.ico",
    color: "#8254ac",
  },
} as const;
export type CardProvider = keyof typeof CARD_PROVIDERS;
export type CardFinish = "nonfoil" | "foil" | "etched";
export interface CardQuote {
  amount: string;
  observed_at: string;
  refreshed_at: string;
  date_only: boolean;
  previous_amount: string | null;
  previous_at: string | null;
}
export type CardQuotes = Record<CardProvider, CardQuote | null>;
export interface CardMarketData {
  prices: CardQuotes;
  history_printing_id: string | null;
  english_history: boolean;
  points: { provider: CardProvider; at: string; amount: string }[];
}
export interface PrintedFace {
  faceIndex: number;
  name: string;
  manaCost: string | null;
  manaValue: number | null;
  typeLine: string | null;
  text: string | null;
  sourcePrintingId?: string | null;
  sourceCollectorNumber?: string | null;
}
export interface CardVariant {
  id: string;
  collector_number: string;
  language: string;
  finishes: string[];
  promo_types?: string[];
  frame_effects?: string[];
  border_color?: string | null;
  variation?: boolean;
  oversized?: boolean;
  is_full_art?: boolean;
  is_textless?: boolean;
  artist?: string | null;
}
export interface UnifiedCardDetail {
  printing: CatalogSearchItem;
  sets: { id: string; code: string; name: string; released_at: string | null }[];
  variants: CardVariant[];
  legalities: CatalogLegality[];
  printed: PrintedFace[];
  rulings: { date: string; text: string }[];
}
export interface CardPriceRow {
  id: string;
  imageUri: string | null;
  setName: string;
  setCode: string;
  collectorNumber: string;
  language: string;
  rarity: string | null;
  finish: CardFinish;
  prices: CardQuotes;
}
const amountPattern = /^\d+(?:\.\d{1,4})?$/;
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid card response");
  return value as Record<string, unknown>;
}
function instant(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
function amount(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 15 &&
    amountPattern.test(value) &&
    Number(value) < 10_000_000_000
  );
}
export function parseCardQuotes(value: unknown): CardQuotes {
  const row = object(value);
  return Object.fromEntries(
    Object.keys(CARD_PROVIDERS).map((provider) => {
      if (row[provider] === null) return [provider, null];
      const quote = object(row[provider]);
      if (
        !amount(quote.amount) ||
        !instant(quote.observed_at) ||
        !instant(quote.refreshed_at) ||
        typeof quote.date_only !== "boolean" ||
        (quote.previous_amount === null) !== (quote.previous_at === null) ||
        (quote.previous_amount !== null && !amount(quote.previous_amount)) ||
        (quote.previous_at !== null && !instant(quote.previous_at))
      )
        throw new Error("Invalid card price");
      return [provider, quote];
    }),
  ) as CardQuotes;
}
export function parseCardMarketData(value: unknown): CardMarketData {
  const row = object(value);
  if (
    !Array.isArray(row.points) ||
    row.points.length > 1100 ||
    typeof row.english_history !== "boolean" ||
    (row.history_printing_id !== null && typeof row.history_printing_id !== "string")
  )
    throw new Error("Invalid market response");
  return {
    prices: parseCardQuotes(row.prices),
    english_history: row.english_history,
    history_printing_id: row.history_printing_id,
    points: row.points.map((raw) => {
      const point = object(raw);
      if (
        typeof point.provider !== "string" ||
        !Object.hasOwn(CARD_PROVIDERS, point.provider) ||
        !instant(point.at) ||
        !amount(point.amount)
      )
        throw new Error("Invalid chart point");
      return { provider: point.provider as CardProvider, at: point.at, amount: point.amount };
    }),
  };
}
export function parseUnifiedCardDetail(value: unknown): UnifiedCardDetail | null {
  if (value === null) return null;
  const row = object(value),
    printing = parseCatalogSearchItem(row.printing);
  if (
    !printing ||
    !Array.isArray(row.sets) ||
    row.sets.length > 512 ||
    !Array.isArray(row.variants) ||
    row.variants.length > 1000 ||
    !Array.isArray(row.printed) ||
    row.printed.length > 16 ||
    !Array.isArray(row.legalities) ||
    !Array.isArray(row.rulings) ||
    row.rulings.length > 512
  )
    throw new Error("Invalid card details");
  for (const raw of row.sets) {
    const s = object(raw);
    if (![s.id, s.code, s.name].every((v) => typeof v === "string")) throw new Error("Invalid set");
  }
  for (const raw of row.variants) {
    const p = object(raw);
    if (
      ![p.id, p.collector_number, p.language].every((v) => typeof v === "string") ||
      !Array.isArray(p.finishes) ||
      !p.finishes.every((f) => ["nonfoil", "foil", "etched", "unknown"].includes(f))
    )
      throw new Error("Invalid variant");
    for (const key of ["promo_types", "frame_effects"]) {
      if (
        p[key] !== undefined &&
        (!Array.isArray(p[key]) ||
          p[key].length > 64 ||
          !p[key].every((v: unknown) => typeof v === "string" && v.length <= 80))
      )
        throw new Error("Invalid variant metadata");
    }
    for (const key of ["variation", "oversized", "is_full_art", "is_textless"]) {
      if (p[key] !== undefined && typeof p[key] !== "boolean")
        throw new Error("Invalid variant metadata");
    }
  }
  for (const raw of row.printed) {
    const f = object(raw);
    if (
      !Number.isInteger(f.faceIndex) ||
      Number(f.faceIndex) < 0 ||
      Number(f.faceIndex) > 15 ||
      typeof f.name !== "string" ||
      (f.manaCost !== null && typeof f.manaCost !== "string") ||
      (f.typeLine !== null && typeof f.typeLine !== "string") ||
      (f.manaValue !== null &&
        (typeof f.manaValue !== "number" || !Number.isFinite(f.manaValue) || f.manaValue < 0)) ||
      (f.text !== null && typeof f.text !== "string") ||
      (f.sourcePrintingId != null && typeof f.sourcePrintingId !== "string") ||
      (f.sourceCollectorNumber != null && typeof f.sourceCollectorNumber !== "string")
    )
      throw new Error("Invalid printed face");
  }
  for (const raw of row.legalities) {
    const legality = object(raw);
    if (
      typeof legality.formatCode !== "string" ||
      !["legal", "not_legal", "banned", "restricted"].includes(String(legality.legality))
    )
      throw new Error("Invalid legality");
  }
  for (const raw of row.rulings) {
    const r = object(raw);
    if (!instant(r.date) || typeof r.text !== "string") throw new Error("Invalid ruling");
  }
  return { ...row, printing } as unknown as UnifiedCardDetail;
}
export function parseCardPriceRows(value: unknown): CardPriceRow[] {
  const row = object(value);
  if (!Array.isArray(row.rows) || row.rows.length > 101) throw new Error("Invalid card prices");
  return row.rows.map((raw) => {
    const r = object(raw);
    if (
      ![r.id, r.setName, r.setCode, r.collectorNumber, r.language].every(
        (v) => typeof v === "string",
      ) ||
      !["nonfoil", "foil", "etched"].includes(String(r.finish))
    )
      throw new Error("Invalid printing price");
    return {
      ...r,
      imageUri:
        typeof r.imageUri === "string" && r.imageUri.startsWith("https://") ? r.imageUri : null,
      prices: parseCardQuotes(r.prices),
    } as unknown as CardPriceRow;
  });
}
export function priceDirection(quote: CardQuote | null): "up" | "down" | null {
  if (!quote || quote.previous_amount === null) return null;
  const delta = Number(quote.amount) - Number(quote.previous_amount);
  return delta > 0 ? "up" : delta < 0 ? "down" : null;
}
export function languageName(code: string): string {
  const known: Record<string, string> = {
    en: "English",
    ja: "Japanese",
    fr: "French",
    de: "German",
    es: "Spanish",
    it: "Italian",
    pt: "Portuguese",
    ru: "Russian",
    ko: "Korean",
    zhs: "Chinese (Simplified)",
    zht: "Chinese (Traditional)",
    he: "Hebrew",
    la: "Latin",
    grc: "Ancient Greek",
    ar: "Arabic",
    sa: "Sanskrit",
    ph: "Phyrexian",
  };
  return known[code] ?? code.toUpperCase();
}
export function languageBadge(code: string): string {
  return code.startsWith("zh") ? "ZH" : code === "grc" ? "GR" : code.toUpperCase();
}
export function cardGradient(identity: string[]): string {
  const colors: Record<string, string> = {
    W: "#f3efd9",
    U: "#178bf0",
    B: "#100d18",
    R: "#f34835",
    G: "#13af70",
  };
  const ordered = ["W", "U", "B", "R", "G"].filter((c) => identity.includes(c));
  // Rich midtones keep each identity distinct in a horizontal blend.
  // Four/five-color identities use a slightly quieter palette to avoid a neon rainbow.
  const multicolor: Record<string, string> = {
    W: "#f1ecd8",
    U: "#236da7",
    B: "#100d18",
    R: "#b64235",
    G: "#247855",
  };
  const many: Record<string, string> = {
    W: "#e9e2cb",
    U: "#376f98",
    B: "#17121e",
    R: "#a34e40",
    G: "#38785c",
  };
  const stops = ordered.map((c) =>
    ordered.length >= 4 ? many[c] : ordered.length > 1 ? multicolor[c] : colors[c],
  );
  if (!stops.length) return "linear-gradient(110deg, #66778e, #d6dfe8 50%, #a7b6c7)";
  if (stops.length === 1) {
    const glow: Record<string, string> = {
      W: "#fffef7",
      U: "#83dfff",
      B: "#252031",
      R: "#ffbd75",
      G: "#91ef95",
    };
    return `linear-gradient(110deg, ${stops[0]}, ${glow[ordered[0]!] ?? stops[0]} 50%, ${stops[0]})`;
  }
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}

export function cardVariantLabel(variant: CardVariant): string {
  const names: Record<string, string> = {
    galaxyfoil: "Galaxy foil",
    surgefoil: "Surge foil",
    confettifoil: "Confetti foil",
    halofoil: "Halo foil",
    ripplefoil: "Ripple foil",
    fracturedfoil: "Fracture foil",
    textured: "Textured foil",
    texturedfoil: "Textured foil",
    raisedfoil: "Raised foil",
    manafoil: "Mana foil",
    serialized: "Serialized",
    gilded: "Gilded",
    thick: "Thick stock",
    showcase: "Showcase",
    extendedart: "Extended art",
    retro: "Retro frame",
    retroframe: "Retro frame",
    borderless: "Borderless",
    fullart: "Full art",
    textless: "Textless",
  };
  const codes = [...(variant.promo_types ?? []), ...(variant.frame_effects ?? [])];
  if (variant.border_color === "borderless") codes.push("borderless");
  else if (variant.is_full_art) codes.push("fullart");
  if (variant.is_textless) codes.push("textless");
  const treatments = [...new Set(codes.flatMap((code) => (names[code] ? [names[code]] : [])))];
  if (variant.finishes.length === 1 && variant.finishes[0] === "etched")
    treatments.unshift("Etched");
  if (variant.oversized) treatments.push("Oversized");
  if (!treatments.length)
    treatments.push(
      variant.variation
        ? "Alternate art"
        : variant.finishes.length === 1 && variant.finishes[0] === "foil"
          ? "Foil"
          : "Standard",
    );
  return `#${variant.collector_number} · ${treatments.join(" · ")}`;
}
export function cardDetailHref(
  id: string,
  from: string,
  extras: Record<string, string> = {},
): string {
  return `/app/catalog/printings/${id}?${new URLSearchParams({ from, ...extras })}`;
}
