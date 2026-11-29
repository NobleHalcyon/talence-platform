import type { CatalogSearchResult } from "./types";

interface BrowseEntry {
  result: CatalogSearchResult;
  signature: string;
  expiresAt: number;
}

// Browser memory only. Keys include the admitted viewer, workspace and complete query.
// The admitted server payload and matching first batch gate restoration of a cached tail.
export class CatalogBrowseCache {
  private readonly entries = new Map<string, BrowseEntry>();
  constructor(
    private readonly now: () => number = Date.now,
    private readonly ttlMs = 5 * 60_000,
    private readonly maxItems = 2000,
  ) {}

  get(key: string, first: CatalogSearchResult): CatalogSearchResult | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.now() || entry.signature !== signature(first)) {
      this.entries.delete(key);
      return null;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.result;
  }

  delete(key: string): void {
    this.entries.delete(key);
  }

  set(key: string, first: CatalogSearchResult, result: CatalogSearchResult): void {
    this.entries.delete(key);
    if (result.items.length > this.maxItems) return;
    this.entries.set(key, {
      result,
      signature: signature(first),
      expiresAt: this.now() + this.ttlMs,
    });
    let size = [...this.entries.values()].reduce(
      (sum, entry) => sum + entry.result.items.length,
      0,
    );
    while (this.entries.size > 6 || size > this.maxItems) {
      const oldest = this.entries.keys().next().value!;
      size -= this.entries.get(oldest)!.result.items.length;
      this.entries.delete(oldest);
    }
  }
}

function signature(result: CatalogSearchResult): string {
  return JSON.stringify([
    result.catalog.version,
    result.currency,
    result.totalCount,
    result.items.map((item) => [item.printingId, item.prices]),
  ]);
}

export const catalogBrowseCache = new CatalogBrowseCache();

export function appendCatalogBatch(
  current: CatalogSearchResult,
  next: CatalogSearchResult,
  allVariants: boolean,
): CatalogSearchResult {
  const key = (item: CatalogSearchResult["items"][number]) =>
    allVariants ? item.printingId : (item.cardId ?? item.printingId);
  const seen = new Set(current.items.map(key));
  const items = [...current.items];
  for (const item of next.items) {
    if (!seen.has(key(item))) {
      seen.add(key(item));
      items.push(item);
    }
  }
  return { ...next, items, resultCount: items.length, previousCursor: null };
}
