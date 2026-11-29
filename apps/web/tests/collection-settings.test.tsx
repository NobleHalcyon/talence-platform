import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CollectionHeaderActions } from "@/components/collections/collection-detail-header";
import { CollectionBackgroundSurface } from "@/components/collections/collection-background";
import {
  DEFAULT_COLLECTION_BACKGROUND,
  safeCollectionBackgroundUrl,
} from "@/features/collections/backgrounds";
import { previewCollectionDetail } from "@/features/collections/preview";
import { PREVIEW_COLLECTION_ID } from "@/features/collections/preview-constants";

vi.mock("@/components/collections/collection-settings", () => ({ CollectionSettings: () => null }));

describe("collection detail value", () => {
  it("shows an accessible daily direction with its source and cutoff", () => {
    const detail = structuredClone(previewCollectionDetail(PREVIEW_COLLECTION_ID)!);
    detail.summary.unpricedQuantity = 0;
    detail.valueYesterday = {
      value: { amount: "20000.0000", currency: "USD" },
      asOf: "2026-11-28T00:00:00Z",
      oldestPriceObservedAt: "2026-11-27T12:00:00Z",
      latestPriceObservedAt: "2026-11-27T12:00:00Z",
    };
    render(<CollectionHeaderActions detail={detail} />);
    expect(screen.getByRole("img", { name: "Value up since yesterday" })).toBeInTheDocument();
    const value = screen.getByLabelText("Collection estimated value");
    expect(value).toHaveAccessibleDescription(
      /Source: Scryfall.*Previous estimate.*20,000.00.*Includes inventory changes/,
    );
  });

  it("does not invent a trend or silently present a partial amount as a full value", () => {
    render(<CollectionHeaderActions detail={previewCollectionDetail(PREVIEW_COLLECTION_ID)!} />);
    expect(screen.getByText("Partial estimated value")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /Value .* since yesterday/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Collection estimated value")).toHaveAccessibleDescription(
      /4 cards unpriced/,
    );
  });
});

describe("collection background origins and fallback", () => {
  it.each([
    "javascript:alert(1)",
    "https://attacker.example/image.jpg",
    "https://cards.scryfall.io.attacker.example/image.jpg",
    "https://user@cards.scryfall.io/image.jpg",
    "http://cards.scryfall.io/image.jpg",
    "//attacker.example/image.jpg",
    "/backgrounds/../private.jpg",
    "/backgrounds/%2e%2e/private.jpg",
  ])("rejects an image outside published paths and the catalog CDN: %s", (url) => {
    expect(safeCollectionBackgroundUrl(url)).toBeNull();
  });

  it("accepts published paths and original catalog images", () => {
    expect(safeCollectionBackgroundUrl("/backgrounds/forest-dusk.webp")).toBe(
      "/backgrounds/forest-dusk.webp",
    );
    expect(safeCollectionBackgroundUrl("https://cards.scryfall.io/art_crop/front/card.jpg?1")).toBe(
      "https://cards.scryfall.io/art_crop/front/card.jpg?1",
    );
  });

  it("removes a broken decorative image and its scrim while keeping the page usable", () => {
    const { container } = render(
      <CollectionBackgroundSurface
        background={{
          ...DEFAULT_COLLECTION_BACKGROUND,
          kind: "site",
          siteId: "forest",
          imageUrl: "/backgrounds/forest.webp",
        }}
      >
        <h1>Collection contents</h1>
      </CollectionBackgroundSurface>,
    );
    const image = container.querySelector("img")!;
    expect(image).toHaveAttribute("alt", "");
    fireEvent.error(image);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("heading", { name: "Collection contents" })).toBeInTheDocument();
  });
});
