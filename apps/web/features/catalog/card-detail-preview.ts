import "server-only";
import variantFixtures from "./fixtures/card-variants.json";
import { PREVIEW_ITEMS } from "./preview";
import type { CatalogSearchItem } from "./types";
import {
  type UnifiedCardDetail,
  type CardMarketData,
  type CardQuotes,
  type CardFinish,
  type CardPriceRow,
} from "./card-detail";

const variantDetails = variantFixtures as UnifiedCardDetail[];
const japanese = PREVIEW_ITEMS.find((p) => p.language === "ja")!;
// Public card metadata for the explicitly marked, unconfigured local preview.
const doublingSeason: CatalogSearchItem = {
  ...PREVIEW_ITEMS[0]!,
  printingId: "c7e71299-98f6-494e-b187-8d22ce5f50af",
  cardId: "00000000-0000-4000-8000-000000000207",
  name: "Doubling Season",
  oracleName: "Doubling Season",
  printedName: null,
  manaCost: "{4}{G}",
  manaValue: 5,
  typeLine: "Enchantment",
  oracleText:
    "If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead.\nIf an effect would put one or more counters on a permanent you control, it puts twice that many of those counters on that permanent instead.",
  colors: ["G"],
  colorIdentity: ["G"],
  language: "en",
  rarity: "rare",
  collectorNumber: "158",
  finishes: ["nonfoil", "foil"],
  releasedAt: "2005-10-07",
  set: {
    ...PREVIEW_ITEMS[0]!.set,
    id: "00000000-0000-4000-8000-000000000307",
    code: "rav",
    name: "Ravnica: City of Guilds",
    releasedAt: "2005-10-07",
  },
  faces: [
    {
      ...PREVIEW_ITEMS[0]!.faces[0]!,
      name: "Doubling Season",
      manaCost: "{4}{G}",
      typeLine: "Enchantment",
      oracleText:
        "If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead.\nIf an effect would put one or more counters on a permanent you control, it puts twice that many of those counters on that permanent instead.",
      imagePngUri:
        "https://cards.scryfall.io/png/front/c/7/c7e71299-98f6-494e-b187-8d22ce5f50af.png",
      imageNormalUri:
        "https://cards.scryfall.io/normal/front/c/7/c7e71299-98f6-494e-b187-8d22ce5f50af.jpg",
      artCropUri:
        "https://cards.scryfall.io/art_crop/front/c/7/c7e71299-98f6-494e-b187-8d22ce5f50af.jpg",
    },
  ],
};
const reaperKing: CatalogSearchItem = {
  ...PREVIEW_ITEMS[0]!,
  printingId: "e960ff2c-1863-40cb-9ebf-49e2ea5480dc",
  cardId: "70034860-5198-421f-871d-7c1676337b6e",
  name: "Reaper King",
  oracleName: "Reaper King",
  printedName: null,
  manaCost: "{2/W}{2/U}{2/B}{2/R}{2/G}",
  manaValue: 10,
  typeLine: "Legendary Artifact Creature — Scarecrow",
  oracleText:
    "({2/W} can be paid with any two mana or with {W}. This card's mana value is 10.)\nOther Scarecrow creatures you control get +1/+1.\nWhenever another Scarecrow you control enters, destroy target permanent.",
  colors: ["B", "G", "R", "U", "W"],
  colorIdentity: ["B", "G", "R", "U", "W"],
  language: "en",
  rarity: "rare",
  collectorNumber: "2170",
  finishes: ["nonfoil", "foil"],
  releasedAt: "2025-10-13",
  set: {
    ...PREVIEW_ITEMS[0]!.set,
    id: "4d92a8a7-ccb0-437d-abdc-9d70fc5ed672",
    code: "sld",
    name: "Secret Lair Drop",
    releasedAt: "2019-12-02",
  },
  faces: [
    {
      ...PREVIEW_ITEMS[0]!.faces[0]!,
      ...{
        name: "Reaper King",
        power: "6",
        manaCost: "{2/W}{2/U}{2/B}{2/R}{2/G}",
        typeLine: "Legendary Artifact Creature — Scarecrow",
        faceIndex: 0,
        toughness: "6",
        artCropUri:
          "https://cards.scryfall.io/art_crop/front/e/9/e960ff2c-1863-40cb-9ebf-49e2ea5480dc.jpg?1783905168",
        oracleText:
          "({2/W} can be paid with any two mana or with {W}. This card's mana value is 10.)\nOther Scarecrow creatures you control get +1/+1.\nWhenever another Scarecrow you control enters, destroy target permanent.",
        imagePngUri:
          "https://cards.scryfall.io/png/front/e/9/e960ff2c-1863-40cb-9ebf-49e2ea5480dc.png?1783905168",
        imageNormalUri:
          "https://cards.scryfall.io/normal/front/e/9/e960ff2c-1863-40cb-9ebf-49e2ea5480dc.jpg?1783905168",
      },
    },
  ],
};
const items = [
  ...variantDetails.map((detail) => detail.printing),
  reaperKing,
  ...PREVIEW_ITEMS,
  doublingSeason,
  {
    ...japanese,
    printingId: "00000000-0000-4000-8000-000000000106",
    language: "en",
    printedName: null,
  },
];
export function previewUnifiedCard(input: {
  printingId?: string;
  cardId?: string;
  set?: string;
  language?: string;
}): UnifiedCardDetail | null {
  const candidates = items.filter((p) =>
    input.printingId
      ? p.printingId === input.printingId
      : p.cardId === input.cardId &&
        (!input.set || p.set.code.toLowerCase() === input.set.toLowerCase()),
  );
  const printing = candidates.sort(
    (a, b) =>
      Number(b.language === (input.language ?? "en")) -
        Number(a.language === (input.language ?? "en")) ||
      (b.releasedAt ?? "").localeCompare(a.releasedAt ?? ""),
  )[0];
  if (!printing) return null;
  const variantDetail = variantDetails.find(
    (detail) => detail.printing.printingId === printing.printingId,
  );
  if (variantDetail) return structuredClone(variantDetail);
  const all = items.filter((p) =>
    printing.cardId ? p.cardId === printing.cardId : p.printingId === printing.printingId,
  );
  return {
    printing,
    sets: [
      ...new Map(
        all.map((p) => [
          p.set.id,
          { id: p.set.id, code: p.set.code, name: p.set.name, released_at: p.set.releasedAt },
        ]),
      ).values(),
    ],
    variants: all
      .filter((p) => p.set.id === printing.set.id)
      .map((p) => ({
        id: p.printingId,
        collector_number: p.collectorNumber,
        language: p.language,
        finishes: p.finishes,
      })),
    legalities:
      printing.name === "Doubling Season"
        ? [
            ...[
              "alchemy",
              "brawl",
              "commander",
              "competitivebrawl",
              "duel",
              "future",
              "gladiator",
              "historic",
              "legacy",
              "modern",
              "oathbreaker",
              "penny",
              "pioneer",
              "predh",
              "standard",
              "timeless",
              "vintage",
            ].map((formatCode) => ({ formatCode, legality: "legal" })),
            ...["oldschool", "pauper", "paupercommander"].map((formatCode) => ({
              formatCode,
              legality: "not_legal",
            })),
          ]
        : [
            {
              formatCode: "commander",
              legality: printing.name === "Black Lotus" ? "banned" : "legal",
            },
            { formatCode: "vintage", legality: "restricted" },
            { formatCode: "modern", legality: "not_legal" },
          ],
    printed: printing.faces.map((f) => ({
      faceIndex: f.faceIndex,
      name: printing.printedName ?? f.name,
      manaCost: f.manaCost,
      manaValue: printing.manaValue,
      typeLine: f.typeLine,
      text:
        printing.name === "Doubling Season"
          ? "If an effect would put one or more tokens into play under your control, it puts twice that many into play instead.\nIf an effect would place one or more counters on a permanent you control, it places twice that many on that permanent instead."
          : printing.name === "Black Lotus"
            ? "Adds 3 mana of any single color of your choice to your mana pool, then is discarded."
            : f.oracleText,
    })),
    rulings: [
      { date: "2026-07-01", text: "Follow the current Oracle text when playing this card." },
    ],
  };
}
export function previewCardMarkets(id: string, finish: CardFinish): CardMarketData {
  const printing = items.find((p) => p.printingId === id)!;
  const factor = finish === "nonfoil" ? 1 : 2;
  const prices: CardQuotes = { tcgplayer: null, cardkingdom: null, scryfall: null };
  for (const [provider, value, previous] of [
    ["tcgplayer", 1.23, 1.1],
    ["cardkingdom", 1.99, 2.2],
    ["scryfall", 1.2, 1.2],
  ] as const) {
    prices[provider] = {
      amount: (value * factor).toFixed(4),
      previous_amount: (previous * factor).toFixed(4),
      observed_at: "2026-11-26T00:00:00Z",
      refreshed_at: "2026-11-26T20:00:00Z",
      previous_at: "2026-11-25T00:00:00Z",
      date_only: provider === "cardkingdom",
    };
  }
  return {
    prices,
    history_printing_id: printing?.language === "ja" ? "00000000-0000-4000-8000-000000000106" : id,
    english_history: printing?.language !== "en",
    points: Array.from({ length: 14 }, (_, day) =>
      (["tcgplayer", "cardkingdom", "scryfall"] as const).map((provider, i) => ({
        provider,
        at: `2026-11-${String(13 + day).padStart(2, "0")}T00:00:00Z`,
        amount: ((1 + i * 0.35 + day * 0.015 + Math.sin(day + i) * 0.15) * factor).toFixed(4),
      })),
    ).flat(),
  };
}
export function previewAllCardPrices(id: string): CardPriceRow[] {
  const current = items.find((p) => p.printingId === id);
  if (!current) return [];
  return items
    .filter(
      (p) =>
        (current.cardId ? p.cardId === current.cardId : p.printingId === id) &&
        (p.language === "en" ||
          !items.some(
            (e) =>
              e.cardId === p.cardId &&
              e.set.id === p.set.id &&
              e.collectorNumber === p.collectorNumber &&
              e.language === "en",
          )),
    )
    .flatMap((p) =>
      p.finishes.map((finish) => ({
        id: p.printingId,
        imageUri: p.faces[0]?.imagePngUri ?? p.faces[0]?.imageNormalUri ?? null,
        setName: p.set.name,
        setCode: p.set.code,
        collectorNumber: p.collectorNumber,
        language: p.language,
        rarity: p.rarity,
        finish: finish as CardFinish,
        prices: previewCardMarkets(p.printingId, finish as CardFinish).prices,
      })),
    );
}
