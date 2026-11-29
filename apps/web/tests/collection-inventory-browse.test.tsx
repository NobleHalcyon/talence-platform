import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CollectionInventoryControls } from "@/components/collections/collection-controls";
import { InventoryBrowser } from "@/components/collections/inventory-browser";
import { previewCollectionInventory, previewCollectionList } from "@/features/collections/preview";
import { PREVIEW_COLLECTION_ID } from "@/features/collections/preview-constants";
import { parseCollectionInventoryQuery } from "@/features/collections/query";
import { saveInventoryQuantityAction } from "@/features/collections/actions";
import type { QuantitySaveResult } from "@/features/collections/inventory-autosave";

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
vi.mock("@/features/collections/actions", () => ({
  saveInventoryQuantityAction: vi.fn(),
  bulkInventoryAction: vi.fn(),
  persistCollectionViewAction: vi.fn(),
}));
afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("collection inventory browsing", () => {
  it("falls back from retired analytical URLs to the table without losing filters", () => {
    const { query } = parseCollectionInventoryQuery(
      { view: "analytical", q: "Lotus", set: "LEA" },
      "gallery",
    );
    expect(query.view).toBe("structured");
    expect(query.query).toBe("Lotus");
    expect(query.filters.children).toHaveLength(1);
  });
  it("keeps gallery identity above the image and a pending zero visible through server refresh, then removes it after acknowledgment", async () => {
    vi.useFakeTimers();
    const inventory = previewCollectionInventory(PREVIEW_COLLECTION_ID)!;
    let resolve!: (result: QuantitySaveResult) => void;
    vi.mocked(saveInventoryQuantityAction).mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const props = {
      view: "gallery" as const,
      query: parseCollectionInventoryQuery({ view: "gallery" }).query,
      collections: previewCollectionList(false).items,
      collectionId: PREVIEW_COLLECTION_ID,
      returnTo: `/app/collections/${PREVIEW_COLLECTION_ID}`,
      occurredAt: "2026-11-28T12:00:00.000Z",
      canMutate: true,
    };
    const { rerender } = render(<InventoryBrowser {...props} items={inventory.balances} />);
    const card = screen.getByRole("link", { name: "Black Lotus" }).closest("article")!;
    expect(card.querySelector("header")!.contains(within(card).getByRole("checkbox"))).toBe(true);
    expect(
      within(card).getByRole("group", { name: "Black Lotus quantity" }).querySelector("button"),
    ).toHaveAccessibleName("Increase black lotus quantity");
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Qty /)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Analytical" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Import" })).toHaveAttribute(
      "href",
      `${props.returnTo}/import`,
    );
    fireEvent.click(within(card).getByRole("button", { name: "Decrease black lotus quantity" }));
    await act(() => vi.advanceTimersByTimeAsync(2_999));
    expect(saveInventoryQuantityAction).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(saveInventoryQuantityAction).toHaveBeenCalledTimes(1);
    rerender(<InventoryBrowser {...props} items={inventory.balances.slice(1)} />);
    expect(screen.getByRole("link", { name: "Black Lotus" })).toBeInTheDocument();
    await act(async () => {
      resolve({
        ok: true,
        quantity: 0,
        transactionId: "zero",
        committedAt: new Date().toISOString(),
      });
    });
    expect(screen.queryByRole("link", { name: "Black Lotus" })).not.toBeInTheDocument();
  });

  it("retains an unsuccessful zero and offers a safe retry without enabling bulk actions", async () => {
    vi.useFakeTimers();
    vi.mocked(saveInventoryQuantityAction).mockResolvedValue({
      ok: false,
      retryable: true,
      message: "Could not confirm the save.",
    });
    const inventory = previewCollectionInventory(PREVIEW_COLLECTION_ID)!;
    render(
      <InventoryBrowser
        items={inventory.balances}
        view="structured"
        query={parseCollectionInventoryQuery({}).query}
        collections={previewCollectionList(false).items}
        collectionId={PREVIEW_COLLECTION_ID}
        returnTo={`/app/collections/${PREVIEW_COLLECTION_ID}`}
        occurredAt="2026-11-28T12:00:00.000Z"
        canMutate
      />,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Select All" }));
    fireEvent.click(screen.getByRole("button", { name: "Decrease black lotus quantity" }));
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(screen.getByRole("link", { name: "Black Lotus" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Black Lotus quantity" })).toHaveValue("0");
    expect(screen.getByText("Could not confirm the save.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Apply bulk action" })).toBeDisabled();
  });

  it("applies sort immediately while retaining the search and filters and resetting the cursor", () => {
    const { query } = parseCollectionInventoryQuery({
      q: "Lotus",
      set: "LEA",
      cursor: "cursor_123",
      view: "gallery",
    });
    render(<CollectionInventoryControls collectionId={PREVIEW_COLLECTION_ID} query={query} />);
    expect(screen.queryByRole("button", { name: "Apply sort" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Sort" }), {
      target: { value: "quantity_desc" },
    });
    const url = new URL(navigation.push.mock.calls[0]![0], "https://example.test");
    expect(url.searchParams.get("sort")).toBe("quantity_desc");
    expect(url.searchParams.get("q")).toBe("Lotus");
    expect(url.searchParams.get("filters")).toContain("LEA");
    expect(url.searchParams.get("view")).toBe("gallery");
    expect(url.searchParams.has("cursor")).toBe(false);
    expect(screen.getByRole("button", { name: "Gallery" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Gallery" }).querySelector("svg")).not.toBeNull();
  });

  it("selects visible balances from the table header and keeps exact row identities and price provenance accessible", () => {
    const inventory = previewCollectionInventory(PREVIEW_COLLECTION_ID)!;
    render(
      <InventoryBrowser
        items={inventory.balances}
        view="structured"
        query={parseCollectionInventoryQuery({}).query}
        collections={previewCollectionList(false).items}
        collectionId={PREVIEW_COLLECTION_ID}
        returnTo={`/app/collections/${PREVIEW_COLLECTION_ID}`}
        occurredAt="2026-11-28T12:00:00Z"
        canMutate
      />,
    );
    const all = screen.getByRole("checkbox", { name: "Select All" });
    expect(all.closest("th")).not.toBeNull();
    fireEvent.click(all);
    expect(
      screen.getAllByRole("checkbox").every((input) => (input as HTMLInputElement).checked),
    ).toBe(true);
    fireEvent.click(all);
    expect(
      screen.getAllByRole("checkbox").every((input) => !(input as HTMLInputElement).checked),
    ).toBe(true);
    expect(screen.queryByText("0 selected")).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Finish" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Condition" })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Collector number" })).toBeInTheDocument();
    const row = screen.getByRole("link", { name: "Black Lotus" }).closest("tr")!;
    expect(within(row).getByText("LEA", { exact: true })).toBeInTheDocument();
    expect(within(row).getByText("EN", { exact: true })).toBeInTheDocument();
    expect(within(row).getByText("NM", { exact: true })).toHaveAttribute("title", "Near Mint");
    expect(within(row).queryByText("Nonfoil", { exact: true })).not.toBeInTheDocument();
    expect(
      within(row).getByLabelText(/^Black Lotus estimated unit price:/),
    ).toHaveAccessibleDescription(/Last updated.*Source: Scryfall/);
    expect(screen.getAllByText("Price unavailable").length).toBeGreaterThan(0);
  });

  it("uses catalog metadata and conjunctive search in collection previews while filtering owned finishes", () => {
    const card = previewCollectionInventory(PREVIEW_COLLECTION_ID, { query: "lotus black" })!;
    expect(card.balances.map((item) => item.printing.name)).toEqual(["Black Lotus"]);
    const { query } = parseCollectionInventoryQuery({ q: "lotus black", finish: "foil" });
    expect(previewCollectionInventory(PREVIEW_COLLECTION_ID, query)!.balances).toEqual([]);
  });
});
