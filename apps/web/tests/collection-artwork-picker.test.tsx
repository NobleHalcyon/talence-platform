import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CollectionBackgroundPicker } from "@/components/collections/collection-background-picker";
import { DEFAULT_COLLECTION_BACKGROUND } from "@/features/collections/backgrounds";
import type { CollectionBackground } from "@/features/collections/types";

function Picker() {
  const [background, setBackground] = useState<CollectionBackground>({
    ...DEFAULT_COLLECTION_BACKGROUND,
    kind: "printing",
  });
  return (
    <CollectionBackgroundPicker value={background} onChange={setBackground} siteBackgrounds={[]} />
  );
}
function response(name: string) {
  return {
    ok: true,
    json: async () => ({
      ok: true,
      data: {
        nextOffset: null,
        items: [
          {
            artworkKey: name,
            printingId: "78000000-0000-4000-8000-000000000001",
            faceIndex: 0,
            name,
            setCode: "TEST",
            setName: "Test set",
            collectorNumber: "1",
            language: "en",
            imageUrl: "https://cards.scryfall.io/art_crop/test.jpg",
          },
        ],
      },
    }),
  };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("artwork search interaction", () => {
  it("debounces typing and ignores late responses from an earlier query", async () => {
    vi.useFakeTimers();
    const pending: Array<(value: ReturnType<typeof response>) => void> = [];
    const fetch = vi.fn(() => new Promise((resolve) => pending.push(resolve)));
    vi.stubGlobal("fetch", fetch);
    render(<Picker />);
    const input = screen.getByRole("searchbox", { name: "Search catalog artwork" });
    fireEvent.change(input, { target: { value: "Ja" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    fireEvent.change(input, { target: { value: "Jace" } });
    expect(fetch).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/catalog/artwork?q=Jace&offset=0",
      expect.any(Object),
    );
    fireEvent.change(input, { target: { value: "Lotus" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    await act(async () => {
      pending[1]!(response("Black Lotus"));
    });
    expect(screen.getByRole("button", { name: /Black Lotus TEST/ })).toBeInTheDocument();
    await act(async () => {
      pending[0]!(response("Jace"));
    });
    expect(screen.queryByRole("button", { name: /^Jace TEST/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Black Lotus TEST/ }));
    expect(
      screen.getByRole("img", { name: /Selected background: Black Lotus/ }),
    ).toBeInTheDocument();
  });
  it("clears old choices immediately when the search is cleared", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockResolvedValue(response("Jace"));
    vi.stubGlobal("fetch", fetch);
    render(<Picker />);
    const input = screen.getByRole("searchbox", { name: "Search catalog artwork" });
    fireEvent.change(input, { target: { value: "Jace" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(screen.getByRole("button", { name: /^Jace TEST/ })).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(screen.queryByRole("button", { name: /^Jace TEST/ })).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
