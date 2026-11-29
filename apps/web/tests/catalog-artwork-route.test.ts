import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/catalog/artwork/route";
import { previewCatalogArtwork } from "@/features/catalog/preview";
import { parseCatalogArtworkResult } from "@/features/catalog/artwork-model";

const backend = vi.hoisted(() => ({ rpc: vi.fn(), context: {} as unknown }));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({ rpc: backend.rpc }),
}));
vi.mock("@/lib/auth/app-context", () => ({ getAppContextState: async () => backend.context }));
vi.mock("@/features/catalog/config", () => ({ staticCatalogPreviewEnabled: () => false }));
vi.mock("@/lib/observability/security-log", () => ({ writeSecurityLog: vi.fn() }));
const item = {
  artwork_key: "fixture",
  printing_id: "78000000-0000-4000-8000-000000000001",
  face_index: 0,
  name: "Jace, the Mind Sculptor",
  set_code: "wwk",
  set_name: "Worldwake",
  collector_number: "31",
  language: "en",
  image_url: "https://cards.scryfall.io/art_crop/front/test.jpg",
};
beforeEach(() => {
  vi.clearAllMocks();
  backend.context = { status: "ready", context: { workspace: { id: "workspace" } } };
  backend.rpc.mockImplementation(async (name) =>
    name === "consume_application_feature_quota"
      ? { data: null, error: null }
      : { data: { items: [item], next_offset: 24 }, error: null },
  );
});

describe("name-focused catalog artwork endpoint", () => {
  it("preserves the query, reserves quota and calls the bounded artwork RPC", async () => {
    const response = await GET(
      new Request("https://talence.test/api/catalog/artwork?q=Jace&offset=24"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(backend.rpc).toHaveBeenNthCalledWith(
      1,
      "consume_application_feature_quota",
      expect.objectContaining({
        p_workspace_id: "workspace",
        p_feature_key: "catalog_search",
        p_units: 24,
      }),
    );
    expect(backend.rpc).toHaveBeenLastCalledWith("catalog_artwork_search", {
      p_query: "Jace",
      p_offset: 24,
      p_limit: 24,
    });
    expect((await response.json()).data.items[0]).toMatchObject({
      name: item.name,
      printingId: item.printing_id,
      imageUrl: item.image_url,
    });
  });
  it.each([
    "",
    "q=j",
    "q=%25%25",
    "q=Jace&offset=-1",
    "q=Jace&offset=481",
    "q=Jace&offset=NaN",
    `q=${"x".repeat(121)}`,
  ])("rejects invalid input %s", async (query) => {
    expect(
      (await GET(new Request(`https://talence.test/api/catalog/artwork?${query}`))).status,
    ).toBe(400);
    expect(backend.rpc).not.toHaveBeenCalled();
  });
  it("denies non-admitted requests before catalog access", async () => {
    backend.context = { status: "denied", reason: "admission" };
    expect((await GET(new Request("https://talence.test/api/catalog/artwork?q=Jace"))).status).toBe(
      403,
    );
    expect(backend.rpc).not.toHaveBeenCalled();
  });
  it("stops at an exhausted quota", async () => {
    backend.rpc.mockResolvedValueOnce({ data: null, error: { message: "quota_exceeded" } });
    expect((await GET(new Request("https://talence.test/api/catalog/artwork?q=Jace"))).status).toBe(
      429,
    );
    expect(backend.rpc).toHaveBeenCalledTimes(1);
  });
  it("fails safely after a network error", async () => {
    backend.rpc.mockRejectedValueOnce(new Error("internal database address"));
    const response = await GET(new Request("https://talence.test/api/catalog/artwork?q=Jace"));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("internal database address");
  });
  it("does not pass untrusted artwork or malformed result pages to the picker", () => {
    expect(
      parseCatalogArtworkResult({
        items: [{ ...item, image_url: "https://attacker.example/image.jpg" }],
        next_offset: null,
      }),
    ).toBeNull();
    expect(parseCatalogArtworkResult({ items: [item], next_offset: -1 })).toBeNull();
    expect(
      parseCatalogArtworkResult({ items: [{ ...item, face_index: 16 }], next_offset: null }),
    ).toBeNull();
  });
  it("uses real name filtering and groups repeated images in static previews too", () => {
    const result = previewCatalogArtwork("Black Lotus");
    expect(result.items.length).toBeGreaterThan(0);
    expect(result.items.every((artwork) => artwork.name === "Black Lotus")).toBe(true);
    expect(new Set(result.items.map((artwork) => artwork.artworkKey)).size).toBe(
      result.items.length,
    );
    expect(previewCatalogArtwork("not-a-real-card-name").items).toEqual([]);
  });
});
