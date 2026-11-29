import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import CatalogLoading from "@/app/(authenticated)/app/catalog/loading";
import { UnifiedCardView } from "@/components/catalog/unified-card";
import {
  previewUnifiedCard,
  previewCardMarkets,
  previewAllCardPrices,
} from "@/features/catalog/card-detail-preview";
import { CatalogControls } from "@/components/catalog/catalog-controls";
import { CatalogPageState } from "@/components/catalog/catalog-page-state";
import { previewCatalogSearch } from "@/features/catalog/preview";
import { defaultCatalogQuery } from "@/features/catalog/query";

const navigationMocks = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: navigationMocks.replace, push: navigationMocks.replace }),
}));

afterEach(() => {
  navigationMocks.replace.mockReset();
  vi.unstubAllGlobals();
});

function parsed(view: "grid" | "table" = "grid") {
  return { query: defaultCatalogQuery(view), notices: [] };
}

describe("catalog UI states", () => {
  it("renders the image-only grid with compact hover details and quick actions", () => {
    const query = defaultCatalogQuery("grid");
    const data = previewCatalogSearch(query);
    render(
      <CatalogPageState
        parsed={{ query, notices: [] }}
        result={{ ok: true, data, preview: true }}
      />,
    );

    expect(screen.getByRole("heading", { name: "2 results" })).toBeVisible();
    expect(screen.getByRole("link", { name: "View Black Lotus" })).toHaveAttribute(
      "href",
      expect.stringContaining("/app/catalog/printings/"),
    );
    expect(screen.queryByRole("link", { name: "View Lightning Bolt" })).not.toBeInTheDocument();
    expect(screen.getByText("Nonfoil $25,000.00")).toBeInTheDocument();
    expect(screen.getAllByText("Price unavailable")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Add to collection" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Add to deck" })).toHaveLength(2);
    expect(screen.queryByLabelText("Catalog freshness")).not.toBeInTheDocument();
    expect(screen.queryByText(/Oracle mode:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/ingested/i)).not.toBeInTheDocument();
    expect(screen.queryByText("$0.00")).not.toBeInTheDocument();
    const viewToggle = screen.getByRole("group", { name: "Catalog result view" });
    expect(Array.from(viewToggle.querySelectorAll("a"), (link) => link.textContent)).toEqual([
      "Grid",
      "Table",
    ]);
    expect(screen.getByRole("combobox", { name: "Sort" }).querySelectorAll("option")).toHaveLength(
      5,
    );
    expect(
      Array.from(
        screen.getByRole("combobox", { name: "Sort" }).querySelectorAll("option"),
        (option) => option.textContent,
      ),
    ).toEqual(["Name", "Mana Value", "Latest Printing Date", "First Printing Date", "Price"]);
    expect(screen.getByRole("combobox", { name: "Direction" })).toHaveValue("asc");
  });

  it("renders the empty state with one safe broadening action", () => {
    const query = defaultCatalogQuery();
    render(
      <CatalogPageState
        parsed={{ query, notices: [] }}
        result={{
          ok: true,
          preview: false,
          data: {
            ...previewCatalogSearch(query),
            items: [],
            resultCount: 0,
            totalCount: 0,
          },
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "No printings match" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Clear search" })).toBeVisible();
  });

  it("renders a safe error state with request correlation", () => {
    render(
      <CatalogPageState
        parsed={parsed()}
        result={{
          ok: false,
          reason: "request_failed",
          requestId: "11111111-1111-4111-8111-111111111111",
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Catalog results are unavailable" })).toBeVisible();
    expect(screen.getByText(/11111111-1111-4111-8111-111111111111/)).toBeVisible();
  });

  it("gives timed-out catalog queries a safe narrowing action", () => {
    render(
      <CatalogPageState
        parsed={parsed()}
        result={{
          ok: false,
          reason: "timeout",
          requestId: "22222222-2222-4222-8222-222222222222",
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Catalog query timed out" })).toBeVisible();
    expect(screen.getByText(/remove a broad filter/i)).toBeVisible();
    expect(screen.getByText(/22222222-2222-4222-8222-222222222222/)).toBeVisible();
  });

  it("renders a labeled loading state", () => {
    render(<CatalogLoading />);

    expect(screen.getByRole("status", { name: "Loading catalog results" })).toBeVisible();
  });

  it("opens the progressive advanced panel with human-readable selectors", () => {
    render(
      <CatalogPageState
        parsed={parsed()}
        result={{
          ok: true,
          preview: true,
          data: previewCatalogSearch(defaultCatalogQuery("grid")),
        }}
      />,
    );

    const filterTrigger = screen.getByRole("button", { name: "Advanced filters" });
    expect(filterTrigger).toBeEnabled();
    fireEvent.click(filterTrigger);
    const drawer = screen.getByRole("dialog", { name: "Advanced filters" });
    expect(drawer).toBeVisible();
    expect(screen.getByRole("button", { name: "Language" })).toBeEnabled();
    expect(drawer.querySelector('[name="lang"]')).not.toBeInTheDocument();
    const variants = screen.getByRole("checkbox", { name: "Return all variants" });
    expect(variants).not.toBeChecked();
    expect(variants).toHaveAccessibleDescription(
      "Select this to return all individual printings of a card. Leave this unchecked to only return one result per card.",
    );
  });

  it("renders one advanced trigger in the quick-filter row", () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(<CatalogControls query={defaultCatalogQuery("grid")} />);

    const buttons = Array.from(container.querySelectorAll("button"));
    const filterTrigger = buttons.find((button) => button.textContent === "Advanced filters");

    expect(filterTrigger).toBeEnabled();
    expect(filterTrigger?.parentElement?.getAttribute("aria-label")).toBe("Quick filters");
    for (const label of ["Supertype", "Card type", "Subtype"]) {
      expect(buttons.some((button) => button.textContent?.startsWith(label))).toBe(true);
    }
    expect(container.querySelectorAll('[name="lang"]')).toHaveLength(0);
  });

  it("requests a complete-row page size when the viewport crosses a grid tier", async () => {
    const activeMedia = new Set(["(min-width: 58rem)", "(min-width: 44rem)", "(min-width: 27rem)"]);
    vi.stubGlobal(
      "matchMedia",
      vi.fn((media: string) => ({
        matches: activeMedia.has(media),
        media,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );

    render(<CatalogControls query={defaultCatalogQuery("grid")} />);

    await waitFor(() => {
      expect(navigationMocks.replace).toHaveBeenCalledWith("/app/catalog?page_size=24&view=grid", {
        scroll: false,
      });
    });
  });

  it("broadens preview results through an explicit shared language rule", () => {
    const query = {
      ...defaultCatalogQuery("grid"),
      filters: {
        id: "root",
        operator: "and" as const,
        children: [
          {
            id: "language",
            field: "language" as const,
            comparator: "is" as const,
            value: ["en", "ja"],
          },
        ],
      },
    };
    const data = previewCatalogSearch(query);

    expect(data.items.map((item) => item.language)).toContain("en");
    expect(data.items.map((item) => item.language)).toContain("ja");
    expect(data.resultCount).toBe(3);
  });

  it("returns one representative per Oracle card unless variants are requested", () => {
    const oracle = previewCatalogSearch({
      ...defaultCatalogQuery("grid"),
      query: "Black Lotus",
    });
    const variants = previewCatalogSearch({
      ...defaultCatalogQuery("grid"),
      query: "Black Lotus",
      returnAllVariants: true,
    });
    const alphaSet = previewCatalogSearch({
      ...defaultCatalogQuery("grid"),
      query: "Black Lotus",
      filters: {
        id: "root",
        operator: "and",
        children: [{ id: "set-lea", field: "set", comparator: "is", value: ["LEA"] }],
      },
    });

    expect(oracle.totalCount).toBe(1);
    expect(oracle.items[0]?.set.code).toBe("2ED");
    expect(variants.totalCount).toBe(2);
    expect(variants.items.map((item) => item.set.code)).toEqual(["2ED", "LEA"]);
    expect(alphaSet.totalCount).toBe(1);
    expect(alphaSet.items[0]?.set.code).toBe("LEA");
  });

  it("switches card images and text together on the unified page", () => {
    const detail = previewUnifiedCard({ printingId: "00000000-0000-4000-8000-000000000102" })!;
    render(
      <UnifiedCardView
        detail={detail}
        backHref="/app/catalog?view=grid"
        market={previewCardMarkets(detail.printing.printingId, "nonfoil")}
        priceRows={previewAllCardPrices(detail.printing.printingId)}
        finish="nonfoil"
        days={90}
        offset={0}
        attemptId="test"
        occurredAt="2026-11-26T00:00:00Z"
      />,
    );
    expect(screen.getByRole("img", { name: "Delver of Secrets" })).toHaveAttribute(
      "src",
      expect.stringMatching(/^https:\/\/cards\.scryfall\.io\//),
    );
    fireEvent.click(screen.getByRole("button", { name: "Show next face" }));
    expect(screen.getByRole("img", { name: "Insectile Aberration" })).toBeVisible();
    expect(screen.getAllByRole("heading", { name: "Insectile Aberration" })).toHaveLength(1);
    expect(screen.queryByLabelText("Catalog freshness")).not.toBeInTheDocument();
  });

  it("initializes selectors to the exact printing and preserves its return path", () => {
    const detail = previewUnifiedCard({ printingId: "00000000-0000-4000-8000-000000000101" })!;
    render(
      <UnifiedCardView
        detail={detail}
        backHref="/app/catalog?q=Black"
        market={previewCardMarkets(detail.printing.printingId, "nonfoil")}
        priceRows={previewAllCardPrices(detail.printing.printingId)}
        finish="nonfoil"
        days={90}
        offset={0}
        attemptId="test"
        occurredAt="2026-11-26T00:00:00Z"
      />,
    );
    expect(screen.getByLabelText("Set", { exact: true })).toHaveValue("LEA");
    expect(screen.getByLabelText("Language", { exact: true })).toHaveValue("en");
    fireEvent.change(screen.getByLabelText("Set", { exact: true }), { target: { value: "2ED" } });
    expect(navigationMocks.replace).toHaveBeenCalledWith(expect.stringContaining("set=2ED"));
    expect(screen.getByRole("link", { name: /Back to catalog/ })).toHaveAttribute(
      "href",
      "/app/catalog?q=Black",
    );
  });

  it("does not expose an import action in ordinary catalog results", () => {
    render(
      <CatalogPageState
        parsed={parsed()}
        result={{
          ok: true,
          preview: true,
          data: previewCatalogSearch(defaultCatalogQuery("grid")),
        }}
      />,
    );

    expect(screen.queryByRole("button", { name: /sync|import/i })).not.toBeInTheDocument();
  });
});
