import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  CollectionListToolbar,
  CollectionListView,
} from "@/components/collections/collection-list";
import { collectionLastUpdated, collectionValueDirection } from "@/features/collections/overview";
import { parseCollectionListPage } from "@/features/collections/parse";
import { previewCollectionList } from "@/features/collections/preview";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/features/collections/actions", () => ({
  createCollectionAction: vi.fn(),
  updateCollectionAction: vi.fn(),
  collectionLifecycleAction: vi.fn(),
  setDefaultCollectionAction: vi.fn(),
}));

function completeItem() {
  return {
    ...previewCollectionList(false).items[0]!,
    unpricedQuantity: 0,
    estimatedValue: { currency: "USD", amount: "1300.0000" },
    valueYesterday: {
      value: { currency: "USD", amount: "1299.9999" },
      asOf: "2026-11-28T00:00:00Z",
      oldestPriceObservedAt: "2026-11-27T10:00:00Z",
      latestPriceObservedAt: "2026-11-27T10:00:00Z",
    },
  };
}

describe("collection overview", () => {
  it("compares exact decimal values, suppressing absent or partial comparisons", () => {
    const item = completeItem();
    expect(collectionValueDirection(item)).toBe("up");
    expect(
      collectionValueDirection({ ...item, estimatedValue: { currency: "USD", amount: "1299.99" } }),
    ).toBe("down");
    expect(collectionValueDirection({ ...item, estimatedValue: item.valueYesterday.value })).toBe(
      "unchanged",
    );
    expect(collectionValueDirection({ ...item, unpricedQuantity: 1 })).toBeNull();
    expect(collectionValueDirection({ ...item, valueYesterday: null })).toBeNull();
    expect(collectionValueDirection({ ...item, estimatedValue: null })).toBeNull();
    expect(
      collectionValueDirection({ ...item, estimatedValue: { currency: "EUR", amount: "1500" } }),
    ).toBeNull();
    expect(
      collectionValueDirection({
        ...item,
        estimatedValue: { currency: "USD", amount: "9007199254740992.0001" },
        valueYesterday: {
          ...item.valueYesterday,
          value: { currency: "USD", amount: "9007199254740992.0000" },
        },
      }),
    ).toBe("up");
  });

  it("uses whichever is newer: collection edits or committed inventory", () => {
    const item = completeItem();
    expect(
      collectionLastUpdated({
        ...item,
        updatedAt: "2026-11-27T12:00:00Z",
        latestTransactionAt: "2026-11-28T12:00:00Z",
      }),
    ).toBe("2026-11-28T12:00:00Z");
    expect(
      collectionLastUpdated({
        ...item,
        updatedAt: "2026-11-28T13:00:00Z",
        latestTransactionAt: "2026-11-28T12:00:00Z",
      }),
    ).toBe("2026-11-28T13:00:00Z");
  });

  it("has one card link, semantic icons, provenance and a separate protected action menu", () => {
    const item = completeItem();
    render(
      <CollectionListView
        page={{ ...previewCollectionList(false), items: [item] }}
        filter="active"
      />,
    );
    const link = screen.getByRole("link", { name: item.name });
    expect(link).toHaveAttribute("href", `/app/collections/${item.id}`);
    expect(within(link).getByRole("img", { name: "Default collection" })).toBeInTheDocument();
    expect(within(link).getByRole("img", { name: "Private collection" })).toBeInTheDocument();
    expect(within(link).getByRole("img", { name: "Value up since yesterday" })).toBeInTheDocument();
    expect(link).toHaveTextContent("7 Cards - $1,300.00 Estimated Value");
    expect(link).toHaveAccessibleDescription(/Source: Scryfall.*Prices observed/);
    expect(link).toHaveTextContent("Last Updated -");
    const actions = screen.getByRole("button", { name: `Actions for ${item.name}` });
    expect(actions.closest("a")).toBeNull();
    fireEvent.click(actions);
    expect(screen.getByRole("menuitem", { name: "Set as Default" })).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: "Archive" })).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: "Delete" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "Open collection" })).not.toBeInTheDocument();
  });

  it("preserves confirmation outside the hidden menu and shows Restore for archived cards", () => {
    render(<CollectionListView page={previewCollectionList(true)} filter="all" />);
    fireEvent.click(screen.getByRole("button", { name: "Actions for Trade Binder" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Archive" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    const dialog = screen.getByRole("dialog", { name: "Archive Trade Binder?" });
    expect(dialog).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Actions for Convention Box" }));
    expect(screen.getByRole("menuitem", { name: "Restore" })).toBeEnabled();
    expect(screen.getByRole("menuitem", { name: "Set as Default" })).toBeDisabled();
  });

  it("filters from a select, resets pagination, and opens Add New in a dialog", () => {
    render(<CollectionListToolbar filter="active" canCreate />);
    fireEvent.change(screen.getByRole("combobox", { name: "Collection status" }), {
      target: { value: "archived" },
    });
    expect(push).toHaveBeenCalledWith("/app/collections?status_filter=archived");
    fireEvent.click(screen.getByRole("button", { name: "Add New" }));
    expect(screen.getByRole("dialog", { name: "Create collection" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Collection name" })).toBeRequired();
  });

  it("parses history and freshness without turning missing history into zero", () => {
    const item = completeItem();
    const raw = {
      workspace_id: item.workspaceId,
      permissions: { can_create: true },
      items: [
        {
          collection_id: item.id,
          workspace_id: item.workspaceId,
          name: item.name,
          slug: item.slug,
          status: "active",
          created_at: item.createdAt,
          updated_at: item.updatedAt,
          permissions: { can_edit: true, can_archive: false, can_delete: false },
          quantity_total: 7,
          unique_printings: 3,
          unpriced_quantity: 0,
          estimated_value: "1300.0000",
          currency: "USD",
          price_providers: ["scryfall"],
          oldest_price_observed_at: "2026-11-28T10:00:00Z",
          value_yesterday: { amount: "1299.9999", currency: "USD", as_of: "2026-11-28T00:00:00Z" },
        },
      ],
    };
    const parsed = parseCollectionListPage(raw);
    expect(parsed?.items[0]?.valueYesterday?.value.amount).toBe("1299.9999");
    expect(parsed?.items[0]?.oldestPriceObservedAt).toBe("2026-11-28T10:00:00.000Z");
    expect(
      parseCollectionListPage({ ...raw, items: [{ ...raw.items[0], value_yesterday: null }] })
        ?.items[0]?.valueYesterday,
    ).toBeNull();
  });
});
