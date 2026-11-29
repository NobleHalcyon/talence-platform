import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CatalogInfiniteResults } from "@/components/catalog/catalog-infinite-results";
import {
  appendCatalogBatch,
  CatalogBrowseCache,
  catalogBrowseCache,
} from "@/features/catalog/browse-cache";
import { previewCatalogSearch } from "@/features/catalog/preview";
import { defaultCatalogQuery } from "@/features/catalog/query";
import type { CatalogSearchResult } from "@/features/catalog/types";

const navigation = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
const observers = new Set<IntersectionObserverCallback>();
const options: IntersectionObserverInit[] = [];
const fetchMock = vi.fn<typeof fetch>();
const query = { ...defaultCatalogQuery(), pageSize: 6 as const };

function batch(start = 1, end = 2, nextCursor: string | null = "cursor_2"): CatalogSearchResult {
  const source = previewCatalogSearch(query);
  return {
    ...source,
    totalCount: 4,
    resultCount: end - start + 1,
    nextCursor,
    items: Array.from({ length: end - start + 1 }, (_, index) => {
      const n = start + index;
      return {
        ...source.items[0]!,
        printingId: `80000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
        cardId: `90000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
        name: `Card ${n}`,
        oracleName: `Card ${n}`,
      };
    }),
  };
}
function props(first = batch()) {
  return {
    query,
    initialResult: first,
    cacheKey: "viewer:workspace:test",
    deckOptions: [],
    attemptSeed: "00000000-0000-4000-8000-000000000001",
    occurredAt: "2026-11-26T18:00:00.000Z",
    toolbar: null,
  };
}
function intersect() {
  act(() => {
    for (const callback of [...observers])
      callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
  });
}
function response(result: CatalogSearchResult) {
  return Response.json({ ok: true, data: result, preview: true });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback, init: IntersectionObserverInit) {
        this.callback = callback;
        options.push(init);
      }
      observe() {
        observers.add(this.callback);
      }
      disconnect() {
        observers.delete(this.callback);
      }
    },
  );
});
afterEach(() => {
  fetchMock.mockReset();
  navigation.refresh.mockReset();
  observers.clear();
  options.length = 0;
  catalogBrowseCache.delete("viewer:workspace:test");
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("infinite catalog results", () => {
  it("appends on intersection, permits only one request, and stops at the end", async () => {
    let resolve!: (value: Response) => void;
    fetchMock.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    render(<CatalogInfiniteResults {...props()} />);
    intersect();
    intersect();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Loading…" })).toBeDisabled();
    await act(async () => {
      resolve(response(batch(3, 4, null)));
    });
    expect(screen.getAllByRole("link", { name: /^View Card/ })).toHaveLength(4);
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    intersect();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(fetchMock.mock.calls[0]![0] as string, "https://talence.test");
    expect(url.searchParams.get("cursor")).toBe("cursor_2");
    expect(url.searchParams.get("page_size")).toBe("6");
  });

  it("keeps loaded cards on failure and waits for an explicit retry", async () => {
    fetchMock
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(response(batch(3, 4, null)));
    render(<CatalogInfiniteResults {...props()} />);
    intersect();
    await screen.findByRole("button", { name: "Retry" });
    expect(screen.getAllByRole("link", { name: /^View Card/ })).toHaveLength(2);
    intersect();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(screen.getAllByRole("link", { name: /^View Card/ })).toHaveLength(4),
    );
  });

  it("aborts and discards an old query's response after the filter changes", async () => {
    let resolve!: (value: Response) => void;
    fetchMock.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const view = render(<CatalogInfiniteResults key="old" {...props()} />);
    intersect();
    const signal = fetchMock.mock.calls[0]![1]!.signal!;
    view.rerender(
      <CatalogInfiniteResults
        key="new"
        {...props(batch(8, 8, null))}
        query={{ ...query, query: "different" }}
        cacheKey="new-query"
      />,
    );
    expect(signal.aborted).toBe(true);
    await act(async () => {
      resolve(response(batch(3, 4, null)));
    });
    expect(screen.getByRole("link", { name: "View Card 8" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "View Card 3" })).not.toBeInTheDocument();
    catalogBrowseCache.delete("new-query");
  });

  it("restores saved batches only for the matching viewer and current first batch", () => {
    const first = batch();
    catalogBrowseCache.set("viewer:workspace:test", first, batch(1, 4, null));
    const view = render(<CatalogInfiniteResults {...props(first)} />);
    expect(screen.getAllByRole("link", { name: /^View Card/ })).toHaveLength(4);
    expect(fetchMock).not.toHaveBeenCalled();
    catalogBrowseCache.delete("viewer:workspace:test");
    view.rerender(<CatalogInfiniteResults {...props(first)} />);
    expect(screen.getAllByRole("link", { name: /^View Card/ })).toHaveLength(4);
  });

  it.each(["catalog", "currency", "count", "cursor"])(
    "rejects changed %s without mixing rows",
    async (change) => {
      const next = batch(3, 4, "cursor_4");
      if (change === "catalog") next.catalog = { ...next.catalog, version: "new-version" };
      if (change === "currency") next.currency = "EUR";
      if (change === "count") next.totalCount = 5;
      if (change === "cursor") next.nextCursor = "cursor_2";
      fetchMock.mockResolvedValue(response(next));
      render(<CatalogInfiniteResults {...props()} />);
      intersect();
      fireEvent.click(await screen.findByRole("button", { name: "Reload results" }));
      expect(navigation.refresh).toHaveBeenCalledOnce();
      expect(screen.queryByRole("link", { name: "View Card 3" })).not.toBeInTheDocument();
    },
  );

  it("uses the desktop scrolling container and provides a keyboard fallback", async () => {
    fetchMock.mockResolvedValue(response(batch(3, 4, null)));
    render(
      <main id="main-content" style={{ overflowY: "auto" }}>
        <CatalogInfiniteResults {...props()} />
      </main>,
    );
    expect(options.at(-1)?.root).toBe(document.getElementById("main-content"));
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() =>
      expect(screen.getAllByRole("link", { name: /^View Card/ })).toHaveLength(4),
    );
  });

  it("keeps collection attempt keys stable while rows append", async () => {
    fetchMock.mockResolvedValue(response(batch(3, 4, null)));
    render(<CatalogInfiniteResults {...props()} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Add to collection" })[0]!);
    const key = document.querySelector<HTMLInputElement>('input[name="idempotencyKey"]')!.value;
    expect(key).toMatch(/^[A-Za-z0-9:_-]{8,200}$/);
    intersect();
    await waitFor(() =>
      expect(document.querySelectorAll('a[aria-label^="View Card"]')).toHaveLength(4),
    );
    expect(document.querySelector<HTMLInputElement>('input[name="idempotencyKey"]')!.value).toBe(
      key,
    );
  });
});

describe("catalog browse cache and append rules", () => {
  it("deduplicates Oracle results, retaining distinct printings in all-variants mode", () => {
    const current = batch(1, 2);
    const next = batch(3, 4, null);
    next.items[0]!.cardId = current.items[0]!.cardId;
    expect(appendCatalogBatch(current, next, false).items).toHaveLength(3);
    expect(appendCatalogBatch(current, next, true).items).toHaveLength(4);
    next.items[0]!.printingId = current.items[0]!.printingId;
    expect(appendCatalogBatch(current, next, true).items).toHaveLength(3);
  });
  it("isolates users/queries, invalidates changed first batches, expires and bounds retained rows", () => {
    let now = 0;
    const cache = new CatalogBrowseCache(() => now, 100, 6);
    const first = batch();
    cache.set("user-a:query-a", first, batch(1, 4, null));
    expect(cache.get("user-b:query-a", first)).toBeNull();
    expect(cache.get("user-a:query-b", first)).toBeNull();
    expect(cache.get("user-a:query-a", batch(3, 4))).toBeNull();
    cache.set("a", first, batch(1, 4, null));
    cache.set("b", first, batch(1, 4, null));
    expect(cache.get("a", first)).toBeNull();
    now = 101;
    expect(cache.get("b", first)).toBeNull();
  });
});
