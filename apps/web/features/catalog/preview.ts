import "server-only";
import {
  ARTWORK_PAGE_SIZE,
  normalizeArtworkQuery,
  type CatalogArtworkResult,
} from "./artwork-model";

import type { PriceObservation } from "@talence/domain";

import {
  evaluateFilterGroup,
  isFilterGroup,
  type FilterRule,
  type RangeFilterValue,
} from "@/features/filters/model";
import { catalogPricePair } from "./prices";
import type {
  AdminCatalogStatus,
  CatalogCardDetail,
  CatalogFace,
  CatalogFreshness,
  CatalogPrintingDetail,
  CatalogSearchItem,
  CatalogSearchQuery,
  CatalogSearchResult,
  CatalogSetDetail,
  CatalogStatus,
} from "./types";

const PREVIEW_CATALOG: CatalogFreshness = {
  version: "mtg-20260726T120000Z-preview-s1",
  provider: "Scryfall",
  sourceObservedAt: "2026-07-26T12:00:00Z",
  ingestedAt: "2026-07-26T12:30:00Z",
};

function face(
  printingId: string,
  faceIndex: number,
  name: string,
  imagePath: string,
  fields: Partial<CatalogFace> = {},
): CatalogFace {
  return {
    id: `${printingId}-face-${faceIndex}`,
    faceIndex,
    name,
    manaCost: null,
    typeLine: null,
    oracleText: null,
    colors: [],
    power: null,
    toughness: null,
    loyalty: null,
    defense: null,
    artist: null,
    imageSmallUri: `https://cards.scryfall.io/small/front/${imagePath}.jpg`,
    imageNormalUri: `https://cards.scryfall.io/normal/front/${imagePath}.jpg`,
    imageLargeUri: `https://cards.scryfall.io/large/front/${imagePath}.jpg`,
    imagePngUri: `https://cards.scryfall.io/png/front/${imagePath}.png`,
    artCropUri: `https://cards.scryfall.io/art_crop/front/${imagePath}.jpg`,
    ...fields,
  };
}

const blackLotusPrice: PriceObservation = {
  provider: "Scryfall",
  currency: "USD",
  finish: "nonfoil",
  amount: "25000.0000",
  observedAt: "2026-07-26T12:00:00Z",
  ingestedAt: "2026-07-26T12:30:00Z",
  staleAfter: "2026-07-27T12:00:00Z",
};

const lightningBoltPrice: PriceObservation = {
  provider: "Scryfall",
  currency: "USD",
  finish: "nonfoil",
  amount: "2.1500",
  observedAt: "2026-07-26T12:00:00Z",
  ingestedAt: "2026-07-26T12:30:00Z",
  staleAfter: "2026-07-27T12:00:00Z",
};

const lightningBoltFoilPrice: PriceObservation = {
  ...lightningBoltPrice,
  amount: "8.4500",
  finish: "foil",
};

const BASE_PREVIEW_ITEMS: CatalogSearchItem[] = [
  {
    cardId: "00000000-0000-4000-8000-000000000001",
    printingId: "00000000-0000-4000-8000-000000000101",
    name: "Black Lotus",
    oracleName: "Black Lotus",
    printedName: null,
    manaCost: "{0}",
    manaValue: 0,
    typeLine: "Artifact",
    oracleText: "{T}, Sacrifice Black Lotus: Add three mana of any one color.",
    colors: [],
    colorIdentity: [],
    keywords: [],
    set: {
      id: "00000000-0000-4000-8000-000000001001",
      code: "LEA",
      name: "Limited Edition Alpha",
      setType: "core",
      releasedAt: "1993-08-05",
      cardCount: 295,
      digital: false,
      iconSvgUri: "https://svgs.scryfall.io/sets/lea.svg",
    },
    collectorNumber: "232",
    language: "en",
    rarity: "rare",
    layout: "normal",
    releasedAt: "1993-08-05",
    digital: false,
    promo: false,
    oversized: false,
    finishes: ["nonfoil"],
    artist: "Christopher Rush",
    providerUri: "https://scryfall.com/card/lea/232/black-lotus",
    faces: [
      face(
        "00000000-0000-4000-8000-000000000101",
        0,
        "Black Lotus",
        "b/0/b0faa7f2-b547-42c4-a810-839da50dadfe",
        {
          manaCost: "{0}",
          typeLine: "Artifact",
          oracleText: "{T}, Sacrifice Black Lotus: Add three mana of any one color.",
          artist: "Christopher Rush",
        },
      ),
    ],
    prices: [blackLotusPrice],
    bestPrice: blackLotusPrice,
    displayPrices: catalogPricePair([blackLotusPrice]),
  },
  {
    cardId: "00000000-0000-4000-8000-000000000002",
    printingId: "00000000-0000-4000-8000-000000000102",
    name: "Delver of Secrets // Insectile Aberration",
    oracleName: "Delver of Secrets // Insectile Aberration",
    printedName: null,
    manaCost: "{U}",
    manaValue: 1,
    typeLine: "Creature — Human Wizard // Creature — Human Insect",
    oracleText: "At the beginning of your upkeep, look at the top card of your library.",
    colors: ["U"],
    colorIdentity: ["U"],
    keywords: ["Flying", "Transform"],
    set: {
      id: "00000000-0000-4000-8000-000000001002",
      code: "ISD",
      name: "Innistrad",
      setType: "expansion",
      releasedAt: "2011-09-30",
      cardCount: 264,
      digital: false,
      iconSvgUri: "https://svgs.scryfall.io/sets/isd.svg",
    },
    collectorNumber: "51",
    language: "en",
    rarity: "common",
    layout: "transform",
    releasedAt: "2011-09-30",
    digital: false,
    promo: false,
    oversized: false,
    finishes: ["nonfoil", "foil"],
    artist: "Nils Hamm",
    providerUri: "https://scryfall.com/card/isd/51/delver-of-secrets-insectile-aberration",
    faces: [
      face(
        "00000000-0000-4000-8000-000000000102",
        0,
        "Delver of Secrets",
        "0/0/00000000-0000-4000-8000-000000000102",
        {
          manaCost: "{U}",
          typeLine: "Creature — Human Wizard",
          oracleText:
            "At the beginning of your upkeep, look at the top card of your library. You may reveal that card. If an instant or sorcery card is revealed this way, transform Delver of Secrets.",
          colors: ["U"],
          power: "1",
          toughness: "1",
          artist: "Nils Hamm",
        },
      ),
      face(
        "00000000-0000-4000-8000-000000000102",
        1,
        "Insectile Aberration",
        "0/0/00000000-0000-4000-8000-000000000102",
        {
          typeLine: "Creature — Human Insect",
          oracleText: "Flying",
          colors: ["U"],
          power: "3",
          toughness: "2",
          artist: "Nils Hamm",
        },
      ),
    ],
    prices: [],
    bestPrice: null,
    displayPrices: catalogPricePair([]),
  },
  {
    cardId: "00000000-0000-4000-8000-000000000003",
    printingId: "00000000-0000-4000-8000-000000000103",
    name: "Lightning Bolt",
    oracleName: "Lightning Bolt",
    printedName: "稲妻",
    manaCost: "{R}",
    manaValue: 1,
    typeLine: "Instant",
    oracleText: "Lightning Bolt deals 3 damage to any target.",
    colors: ["R"],
    colorIdentity: ["R"],
    keywords: [],
    set: {
      id: "00000000-0000-4000-8000-000000001003",
      code: "STA",
      name: "Strixhaven Mystical Archive",
      setType: "masterpiece",
      releasedAt: "2021-04-23",
      cardCount: 63,
      digital: false,
      iconSvgUri: "https://svgs.scryfall.io/sets/sta.svg",
    },
    collectorNumber: "105",
    language: "ja",
    rarity: "rare",
    layout: "normal",
    releasedAt: "2021-04-23",
    digital: false,
    promo: false,
    oversized: false,
    finishes: ["nonfoil", "foil"],
    artist: "Hiroshi Nagai",
    providerUri: "https://scryfall.com/card/sta/105/ja/lightning-bolt",
    faces: [
      face(
        "00000000-0000-4000-8000-000000000103",
        0,
        "稲妻",
        "0/0/00000000-0000-4000-8000-000000000103",
        {
          manaCost: "{R}",
          typeLine: "Instant",
          oracleText: "Lightning Bolt deals 3 damage to any target.",
          colors: ["R"],
          artist: "Hiroshi Nagai",
        },
      ),
    ],
    prices: [lightningBoltPrice, lightningBoltFoilPrice],
    bestPrice: lightningBoltPrice,
    displayPrices: catalogPricePair([lightningBoltPrice, lightningBoltFoilPrice]),
  },
  {
    cardId: null,
    printingId: "00000000-0000-4000-8000-000000000104",
    name: "Treasure",
    oracleName: "Treasure",
    printedName: null,
    manaCost: null,
    manaValue: null,
    typeLine: "Token Artifact — Treasure",
    oracleText: "{T}, Sacrifice this artifact: Add one mana of any color.",
    colors: [],
    colorIdentity: [],
    keywords: [],
    set: {
      id: "00000000-0000-4000-8000-000000001004",
      code: "TST",
      name: "Talence Fixture Tokens",
      setType: "token",
      releasedAt: "2026-07-26",
      cardCount: 1,
      digital: false,
      iconSvgUri: null,
    },
    collectorNumber: "1",
    language: "en",
    rarity: "common",
    layout: "token",
    releasedAt: "2026-07-26",
    digital: false,
    promo: false,
    oversized: false,
    finishes: ["nonfoil"],
    artist: "Fixture Artist",
    providerUri: "https://scryfall.com",
    faces: [
      face(
        "00000000-0000-4000-8000-000000000104",
        0,
        "Treasure",
        "0/0/00000000-0000-4000-8000-000000000104",
        {
          typeLine: "Token Artifact — Treasure",
          oracleText: "{T}, Sacrifice this artifact: Add one mana of any color.",
          artist: "Fixture Artist",
        },
      ),
    ],
    prices: [],
    bestPrice: null,
    displayPrices: catalogPricePair([]),
  },
];

const BLACK_LOTUS_UNLIMITED: CatalogSearchItem = {
  ...BASE_PREVIEW_ITEMS[0]!,
  printingId: "00000000-0000-4000-8000-000000000105",
  set: {
    ...BASE_PREVIEW_ITEMS[0]!.set,
    id: "00000000-0000-4000-8000-000000001005",
    code: "2ED",
    name: "Unlimited Edition",
    releasedAt: "1993-12-01",
  },
  collectorNumber: "233",
  releasedAt: "1993-12-01",
  providerUri: "https://scryfall.com/card/2ed/233/black-lotus",
  faces: [
    face(
      "00000000-0000-4000-8000-000000000105",
      0,
      "Black Lotus",
      "4/a/4a2e428c-dd25-484c-bbc8-2d6ce10ef42c",
      {
        manaCost: "{0}",
        typeLine: "Artifact",
        oracleText: "{T}, Sacrifice Black Lotus: Add three mana of any one color.",
        artist: "Christopher Rush",
      },
    ),
  ],
};

const supplementalPreviewItems: CatalogSearchItem[] = [
  {
    ...BASE_PREVIEW_ITEMS[0]!,
    printingId: "a732bc65-33fe-4445-ba3f-082578ee837a",
    cardId: "dcbf8d0d-a5a8-4dc2-828f-25ccfe87fe0f",
    name: "17-Year Cicadas",
    oracleName: "17-Year Cicadas",
    set: { ...BASE_PREVIEW_ITEMS[0]!.set, code: "unk", name: "Unknown Event", setType: "funny" },
    collectorNumber: "20250901",
    typeLine: "Creature",
    prices: [],
    bestPrice: null,
    displayPrices: catalogPricePair([]),
    faces: [
      face(
        "a732bc65-33fe-4445-ba3f-082578ee837a",
        0,
        "17-Year Cicadas",
        "a/7/a732bc65-33fe-4445-ba3f-082578ee837a",
      ),
    ],
  },
  ...(["art_series", "front_card"] as const).map((layout, index) => ({
    ...BASE_PREVIEW_ITEMS[0]!,
    printingId: `00000000-0000-4000-8000-00000000011${index}`,
    cardId: null,
    name: layout === "art_series" ? "Art Insert" : "Jumpstart Pack Front",
    oracleName: layout === "art_series" ? "Art Insert" : "Jumpstart Pack Front",
    set: {
      ...BASE_PREVIEW_ITEMS[0]!.set,
      code: "fixture",
      name: "Supplemental Preview",
      setType: "memorabilia",
    },
    layout,
    prices: [],
    bestPrice: null,
    displayPrices: catalogPricePair([]),
  })),
];
const supplementalPreviewIds = new Set(supplementalPreviewItems.map((item) => item.printingId));

export const PREVIEW_ITEMS: CatalogSearchItem[] = [
  BASE_PREVIEW_ITEMS[0]!,
  BLACK_LOTUS_UNLIMITED,
  ...BASE_PREVIEW_ITEMS.slice(1),
  ...supplementalPreviewItems,
];

const PRICE_BY_PRINTING = new Map<string, PriceObservation[]>([
  [PREVIEW_ITEMS[0]!.printingId, [blackLotusPrice]],
  [PREVIEW_ITEMS[1]!.printingId, [blackLotusPrice]],
  [PREVIEW_ITEMS[2]!.printingId, []],
  [PREVIEW_ITEMS[3]!.printingId, [lightningBoltPrice, lightningBoltFoilPrice]],
  [PREVIEW_ITEMS[4]!.printingId, []],
]);

export function previewCatalogMatchesText(item: CatalogSearchItem, query: string): boolean {
  const haystack = [
    item.name,
    item.printedName,
    item.typeLine,
    item.oracleText,
    item.set.name,
    item.set.code,
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("en-US");
  return query
    .toLocaleLowerCase("en-US")
    .trim()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

function compareNullableNumber(
  left: number | null,
  right: number | null,
  direction: 1 | -1,
): number {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return (left - right) * direction;
}

function compareNullableDate(left: string | null, right: string | null, direction: 1 | -1): number {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return left.localeCompare(right) * direction;
}

function oracleRepresentatives(items: CatalogSearchItem[]): CatalogSearchItem[] {
  const representatives = new Map<string, CatalogSearchItem>();

  items.forEach((item) => {
    const identity = item.cardId ?? `printing:${item.printingId}`;
    const current = representatives.get(identity);
    if (
      !current ||
      (item.releasedAt ?? "") > (current.releasedAt ?? "") ||
      ((item.releasedAt ?? "") === (current.releasedAt ?? "") &&
        item.printingId < current.printingId)
    ) {
      representatives.set(identity, item);
    }
  });

  return Array.from(representatives.values());
}

function matchesArray(actual: string[], rule: FilterRule): boolean {
  const selected = Array.isArray(rule.value) ? rule.value.map((value) => value.toLowerCase()) : [];
  const values = actual.map((value) => value.toLowerCase());
  const overlap = selected.some((value) => values.includes(value));
  if (rule.comparator === "isNot" || rule.comparator === "excludes") return !overlap;
  if (rule.comparator === "all") return selected.every((value) => values.includes(value));
  if (rule.comparator === "exactly")
    return selected.length === values.length && selected.every((value) => values.includes(value));
  return overlap;
}
export function previewCatalogMatchesRule(item: CatalogSearchItem, rule: FilterRule): boolean {
  if (rule.field === "set") return matchesArray([item.set.code], rule);
  if (rule.field === "language") return matchesArray([item.language], rule);
  if (rule.field === "rarity") return matchesArray(item.rarity ? [item.rarity] : [], rule);
  if (rule.field === "finish") return matchesArray(item.finishes, rule);
  if (rule.field === "cardColor")
    return matchesArray(item.colors.length ? item.colors : ["C"], rule);
  if (rule.field === "colorIdentity")
    return matchesArray(item.colorIdentity.length ? item.colorIdentity : ["C"], rule);
  if (rule.field === "keyword") return matchesArray(item.keywords, rule);
  if (rule.field === "artist")
    return matchesArray(
      item.faces.flatMap((face) => (face.artist ? [face.artist] : [])),
      rule,
    );
  if (rule.field === "supertype" || rule.field === "cardType" || rule.field === "subtype") {
    return matchesArray((item.typeLine ?? "").replace("—", " ").split(/\s+/), rule);
  }
  if (rule.field === "manaValue") {
    const range = rule.value as RangeFilterValue;
    return (
      item.manaValue !== null &&
      (range.min === null || item.manaValue >= range.min) &&
      (range.max === null || item.manaValue <= range.max)
    );
  }
  if (rule.field === "releasedAt") {
    const range = rule.value as RangeFilterValue;
    const released = item.releasedAt ? Date.parse(`${item.releasedAt}T00:00:00Z`) : null;
    return (
      released !== null &&
      (range.min === null || released >= range.min) &&
      (range.max === null || released <= range.max)
    );
  }
  if (rule.field === "rulesText") {
    const text = (item.oracleText ?? "").toLowerCase();
    const expected = String(rule.value).toLowerCase();
    const matched = text.includes(expected);
    return rule.comparator === "doesNotContain" ? !matched : matched;
  }
  return true;
}

export function previewCatalogSearch(query: CatalogSearchQuery): CatalogSearchResult {
  const filtered = PREVIEW_ITEMS.filter((item) => {
    if (!query.includeDigital && item.digital) return false;
    if (
      !query.includeNondefault &&
      (item.layout === "token" || supplementalPreviewIds.has(item.printingId))
    )
      return false;
    if (query.query && !previewCatalogMatchesText(item, query.query)) return false;
    const languageFiltered = query.filters.children.some(
      (child) => !isFilterGroup(child) && child.field === "language",
    );
    if (!languageFiltered && item.language !== "en") return false;
    return evaluateFilterGroup(query.filters, (rule) => previewCatalogMatchesRule(item, rule));
  });

  const selected = (query.returnAllVariants ? filtered : oracleRepresentatives(filtered)).map(
    (item) => ({
      ...item,
      displayPrices: catalogPricePair(item.prices, "USD"),
    }),
  );

  const firstReleaseByCard = new Map<string, string | null>();
  PREVIEW_ITEMS.forEach((item) => {
    const identity = item.cardId ?? `printing:${item.printingId}`;
    const current = firstReleaseByCard.get(identity);
    if (
      current === undefined ||
      (item.releasedAt !== null && (current === null || item.releasedAt < current))
    ) {
      firstReleaseByCard.set(identity, item.releasedAt);
    }
  });
  const direction = query.sortDirection === "desc" ? -1 : 1;
  selected.sort((left, right) => {
    const primary =
      query.sort === "mana_value"
        ? compareNullableNumber(left.manaValue, right.manaValue, direction)
        : query.sort === "latest_printing"
          ? compareNullableDate(left.releasedAt, right.releasedAt, direction)
          : query.sort === "first_printing"
            ? compareNullableDate(
                firstReleaseByCard.get(left.cardId ?? `printing:${left.printingId}`) ?? null,
                firstReleaseByCard.get(right.cardId ?? `printing:${right.printingId}`) ?? null,
                direction,
              )
            : query.sort === "price"
              ? compareNullableNumber(
                  left.bestPrice ? Number(left.bestPrice.amount) : null,
                  right.bestPrice ? Number(right.bestPrice.amount) : null,
                  direction,
                )
              : left.name.localeCompare(right.name) * direction;
    return (
      primary ||
      left.name.localeCompare(right.name) ||
      left.set.code.localeCompare(right.set.code) ||
      left.collectorNumber.localeCompare(right.collectorNumber)
    );
  });

  const previewOffset = query.cursor?.match(/^preview_(\d+)$/);
  const offset = previewOffset ? Number(previewOffset[1]) : 0;
  const items = selected.slice(offset, offset + query.pageSize);

  return {
    items,
    nextCursor: offset + items.length < selected.length ? `preview_${offset + items.length}` : null,
    previousCursor: null,
    totalCount: selected.length,
    resultCount: items.length,
    currency: "USD",
    catalog: PREVIEW_CATALOG,
  };
}

export function previewCatalogArtwork(query: string, offset = 0): CatalogArtworkResult {
  const normalized = normalizeArtworkQuery(query);
  const words = normalized.split(" ");
  const candidates = PREVIEW_ITEMS.flatMap((item) => {
    const matches = [item.name, item.printedName, ...item.faces.map((face) => face.name)].some(
      (name) => name && words.every((word) => normalizeArtworkQuery(name).includes(word)),
    );
    if (!matches) return [];
    return item.faces.flatMap((face) => {
      const imageUrl = face.artCropUri ?? face.imageNormalUri;
      if (!imageUrl) return [];
      const name = face.name || item.name;
      return [
        {
          artworkKey: imageUrl.split("?")[0]!,
          printingId: item.printingId,
          faceIndex: face.faceIndex,
          name,
          setCode: item.set.code,
          setName: item.set.name,
          collectorNumber: item.collectorNumber,
          language: item.language,
          imageUrl,
          rank:
            normalizeArtworkQuery(name) === normalized
              ? 0
              : normalizeArtworkQuery(name).startsWith(normalized)
                ? 1
                : 2,
        },
      ];
    });
  }).sort(
    (left, right) =>
      left.rank - right.rank ||
      left.name.localeCompare(right.name) ||
      left.printingId.localeCompare(right.printingId),
  );
  const unique = candidates.filter(
    (item, index) =>
      candidates.findIndex((other) => other.artworkKey === item.artworkKey) === index,
  );
  return {
    items: unique.slice(offset, offset + ARTWORK_PAGE_SIZE),
    nextOffset: offset + ARTWORK_PAGE_SIZE < unique.length ? offset + ARTWORK_PAGE_SIZE : null,
  };
}

export function previewCatalogCardDetail(cardId: string): CatalogCardDetail | null {
  const printings = PREVIEW_ITEMS.filter((item) => item.cardId === cardId).sort(
    (left, right) =>
      (right.releasedAt ?? "").localeCompare(left.releasedAt ?? "") ||
      left.printingId.localeCompare(right.printingId),
  );
  const representative = printings[0];
  if (!representative) {
    return null;
  }
  return {
    card: {
      id: cardId,
      name: representative.name,
      manaCost: representative.manaCost,
      manaValue: representative.manaValue,
      typeLine: representative.typeLine,
      oracleText: representative.oracleText,
      colors: representative.colors,
      colorIdentity: representative.colorIdentity,
      keywords: representative.keywords,
      reserved: representative.name === "Black Lotus",
    },
    representativePrinting: representative,
    printings,
    printingCount: printings.length,
    printingsTruncated: false,
    legalities: [
      { formatCode: "vintage", legality: "restricted" },
      {
        formatCode: "commander",
        legality: representative.name === "Black Lotus" ? "banned" : "legal",
      },
    ],
    catalog: PREVIEW_CATALOG,
  };
}

export function previewCatalogPrintingDetail(printingId: string): CatalogPrintingDetail | null {
  const printing = PREVIEW_ITEMS.find((item) => item.printingId === printingId);
  return printing
    ? {
        printing,
        prices: PRICE_BY_PRINTING.get(printingId) ?? [],
        catalog: PREVIEW_CATALOG,
      }
    : null;
}

export function previewCatalogSetDetail(setCode: string): CatalogSetDetail | null {
  const printings = PREVIEW_ITEMS.filter(
    (item) => item.set.code.toLowerCase() === setCode.toLowerCase(),
  );
  const first = printings[0];
  return first
    ? {
        set: {
          ...first.set,
          sourceProvider: "Scryfall",
          sourceUpdatedAt: PREVIEW_CATALOG.sourceObservedAt,
          foilOnly: false,
          nonfoilOnly: false,
        },
        printings,
        totalCount: printings.length,
        catalog: PREVIEW_CATALOG,
      }
    : null;
}

export function previewCatalogStatus(): CatalogStatus {
  return {
    catalog: PREVIEW_CATALOG,
    counts: {
      sets: new Set(PREVIEW_ITEMS.map((item) => item.set.id)).size,
      cards: new Set(PREVIEW_ITEMS.flatMap((item) => (item.cardId ? [item.cardId] : []))).size,
      printings: PREVIEW_ITEMS.length,
      faces: PREVIEW_ITEMS.reduce((total, item) => total + item.faces.length, 0),
      prices: Array.from(PRICE_BY_PRINTING.values()).reduce(
        (total, prices) => total + prices.length,
        0,
      ),
    },
  };
}

export function previewAdminCatalogStatus(): AdminCatalogStatus {
  return {
    ...previewCatalogStatus(),
    syncEnabled: false,
    latestImports: [],
    queuedImports: [],
    source: {
      provider: "Scryfall",
      sourceType: "all_cards",
      providerObjectId: "preview-fixture",
      providerUpdatedAt: PREVIEW_CATALOG.sourceObservedAt,
      downloadedAt: PREVIEW_CATALOG.ingestedAt,
      sha256: "preview-only",
      status: "succeeded",
    },
    snapshotVersion: null,
  };
}
