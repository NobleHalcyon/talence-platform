import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProgressiveFilterControls } from "@/components/filters/progressive-filter-controls";
import { EMPTY_FILTER_GROUP, type FilterGroup } from "@/features/filters/model";

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
}));

afterEach(() => {
  navigation.push.mockReset();
  navigation.replace.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function renderControls(
  filters: FilterGroup = EMPTY_FILTER_GROUP,
  scope: "catalog" | "collection" = "catalog",
) {
  return render(
    <ProgressiveFilterControls
      action={scope === "catalog" ? "/app/catalog" : "/app/collections/test"}
      query=""
      filters={filters}
      scope={scope}
      scopeState={{}}
      preservedParameters={{ view: "grid" }}
      resultCount={42}
    />,
  );
}

describe("progressive filter controls", () => {
  it("toggles supplemental cards immediately and retains that choice for eager searches", () => {
    vi.useFakeTimers();
    renderControls();
    const toggle = screen.getByRole("checkbox", { name: "Show supplemental cards" });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    expect(navigation.push).toHaveBeenLastCalledWith("/app/catalog?view=grid&nondefault=1");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "17-Year Cicadas" } });
    act(() => vi.advanceTimersByTime(500));
    const url = new URL(navigation.replace.mock.calls[0]![0], "https://example.test");
    expect(url.searchParams.get("nondefault")).toBe("1");
    expect(url.searchParams.get("q")).toBe("17-Year Cicadas");
    fireEvent.click(screen.getByRole("button", { name: /Supplemental cards/ }));
    expect(toggle).not.toBeChecked();
  });
  it.each(["catalog", "collection"] as const)(
    "%s searches only after 500ms idle, retaining filters and browse options",
    (scope) => {
      vi.useFakeTimers();
      renderControls(
        {
          id: "root",
          operator: "and",
          children: [{ id: "rarity", field: "rarity", comparator: "is", value: ["rare"] }],
        },
        scope,
      );
      const input = screen.getByRole("searchbox", { name: "Search" });
      fireEvent.change(input, { target: { value: "Esper" } });
      act(() => vi.advanceTimersByTime(450));
      fireEvent.change(input, { target: { value: "Esper Sentinel" } });
      act(() => vi.advanceTimersByTime(499));
      expect(navigation.replace).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(1));
      expect(navigation.replace).toHaveBeenCalledTimes(1);
      const url = new URL(navigation.replace.mock.calls[0]![0], "https://example.test");
      expect(url.pathname).toBe(scope === "catalog" ? "/app/catalog" : "/app/collections/test");
      expect(url.searchParams.get("q")).toBe("Esper Sentinel");
      expect(url.searchParams.get("view")).toBe("grid");
      expect(url.searchParams.get("filters")).toContain("rare");
      expect(url.searchParams.has("cursor")).toBe(false);
    },
  );

  it("submits immediately with Enter and cancels the pending eager search", () => {
    vi.useFakeTimers();
    renderControls();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Esper Sentinel" } });
    fireEvent.submit(screen.getByRole("search"));
    expect(navigation.push).toHaveBeenCalledWith("/app/catalog?q=Esper+Sentinel&view=grid");
    act(() => vi.advanceTimersByTime(1000));
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("waits for composition and skips one-character queries", () => {
    vi.useFakeTimers();
    renderControls();
    const input = screen.getByRole("searchbox");
    fireEvent.change(input, { target: { value: "E" } });
    act(() => vi.advanceTimersByTime(1000));
    expect(navigation.replace).not.toHaveBeenCalled();
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "稲妻" } });
    act(() => vi.advanceTimersByTime(1000));
    expect(navigation.replace).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    act(() => vi.advanceTimersByTime(500));
    expect(navigation.replace).toHaveBeenCalledTimes(1);
  });

  it("preserves newer typing when an older result arrives and lets clearing cancel it", () => {
    vi.useFakeTimers();
    const props = {
      action: "/app/catalog",
      query: "",
      filters: EMPTY_FILTER_GROUP,
      scope: "catalog" as const,
      preservedParameters: { view: "grid" },
    };
    const { rerender, unmount } = render(<ProgressiveFilterControls {...props} />);
    const input = screen.getByRole("searchbox");
    fireEvent.change(input, { target: { value: "Esper" } });
    act(() => vi.advanceTimersByTime(500));
    fireEvent.change(input, { target: { value: "Esper Sentinel" } });
    rerender(<ProgressiveFilterControls {...props} query="Esper" />);
    expect(input).toHaveValue("Esper Sentinel");
    act(() => vi.advanceTimersByTime(500));
    expect(navigation.replace).toHaveBeenLastCalledWith("/app/catalog?q=Esper+Sentinel&view=grid", {
      scroll: false,
    });
    fireEvent.change(input, { target: { value: "" } });
    act(() => vi.advanceTimersByTime(500));
    expect(navigation.replace).toHaveBeenLastCalledWith("/app/catalog?view=grid", {
      scroll: false,
    });
    fireEvent.change(input, { target: { value: "Black Lotus" } });
    unmount();
    navigation.replace.mockClear();
    act(() => vi.advanceTimersByTime(1000));
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("searches, selects multiple set options, and keeps the popover open", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          items: [
            {
              value: "LEA",
              label: "Limited Edition Alpha",
              secondary: "LEA",
              symbolUri: "/api/catalog/assets/set/lea",
            },
            {
              value: "2XM",
              label: "Double Masters",
              secondary: "2XM",
              symbolUri: "/api/catalog/assets/set/2xm",
            },
          ],
          hasMore: false,
        }),
      }),
    );
    renderControls();

    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    expect(screen.getByPlaceholderText("Search set")).toBeVisible();
    const listbox = await screen.findByRole("listbox");
    const alpha = await within(listbox).findByRole("option", { name: /Limited Edition Alpha/i });
    fireEvent.click(alpha);

    expect(screen.getByRole("listbox")).toBeVisible();
    await waitFor(() =>
      expect(navigation.push).toHaveBeenLastCalledWith(expect.stringMatching(/filters=.*LEA/)),
    );

    const masters = within(listbox).getByRole("option", { name: /Double Masters/i });
    fireEvent.click(masters);
    await waitFor(() =>
      expect(navigation.push).toHaveBeenLastCalledWith(expect.stringMatching(/LEA.*2XM|2XM.*LEA/)),
    );
  });

  it("keeps the mana-value range inactive until explicitly changed", async () => {
    renderControls();
    fireEvent.click(screen.getByRole("button", { name: "Mana value" }));
    const quickDialog = screen.getByRole("dialog", { name: "Mana value quick filter" });
    expect(within(quickDialog).getByRole("button", { name: "Set range" })).toBeEnabled();
    expect(
      within(quickDialog).queryByLabelText("Mana value minimum slider"),
    ).not.toBeInTheDocument();

    fireEvent.click(within(quickDialog).getByRole("button", { name: "Set range" }));
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith(expect.stringContaining("manaValue")),
    );
    expect(within(quickDialog).getByLabelText("Mana value minimum slider")).toBeVisible();
  });

  it("shows active chips and removes one shared rule everywhere", () => {
    renderControls({
      id: "root",
      operator: "and",
      children: [{ id: "rarity", field: "rarity", comparator: "isNot", value: ["common"] }],
    });
    const chips = screen.getByLabelText("Active filters");
    expect(within(chips).getByText(/Rarity: IS NOT common/)).toBeVisible();
    fireEvent.click(within(chips).getByRole("button", { name: /Remove filter/i }));
    expect(navigation.push).toHaveBeenCalledWith("/app/catalog?view=grid");
  });

  it("opens logic mode, exposes group NOT, and closes the panel with Escape", async () => {
    renderControls();
    fireEvent.click(screen.getByRole("button", { name: "Advanced filters" }));
    const panel = screen.getByRole("dialog", { name: "Advanced filters" });
    expect(within(panel).getByText("42 current results")).toBeVisible();
    fireEvent.click(within(panel).getByRole("button", { name: "Logic" }));
    expect(within(panel).getByRole("checkbox", { name: "NOT group" })).toBeVisible();
    expect(within(panel).getByRole("button", { name: "Add group" })).toBeEnabled();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Advanced filters" })).not.toBeInTheDocument(),
    );
  });
});
