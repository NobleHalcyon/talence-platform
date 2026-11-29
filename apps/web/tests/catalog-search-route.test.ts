import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/catalog/search/route";
import { previewCatalogSearch } from "@/features/catalog/preview";
import { defaultCatalogQuery } from "@/features/catalog/query";

const backend = vi.hoisted(() => ({
  rpc: vi.fn(),
  context: {} as unknown,
  cached: vi.fn(),
  save: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({ rpc: backend.rpc }),
}));
vi.mock("@/lib/auth/app-context", () => ({ getAppContextState: async () => backend.context }));
vi.mock("@/features/catalog/cache", () => ({
  catalogSearchCache: { get: backend.cached, set: backend.save },
}));
vi.mock("@/features/catalog/config", () => ({
  staticCatalogPreviewEnabled: () => false,
  catalogSyncEnabled: () => false,
}));

beforeEach(() => {
  backend.context = {
    status: "ready",
    context: { userId: "reader", workspace: { id: "workspace" } },
  };
  backend.cached.mockReturnValue(null);
});
afterEach(() => {
  vi.clearAllMocks();
});

describe("catalog continuation route", () => {
  it("retains the full query and uses admitted, quota-controlled bounded search", async () => {
    backend.rpc
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: previewCatalogSearch(defaultCatalogQuery()), error: null });
    const response = await GET(
      new Request(
        "https://talence.test/api/catalog/search?q=Black&nondefault=1&digital=1&variants=all&sort=price&sort_dir=desc&cursor=cursor_2&page_size=12&view=table",
      ),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(backend.rpc.mock.calls[0]![1]).toMatchObject({
      p_feature_key: "catalog_search",
      p_units: 12,
      p_workspace_id: "workspace",
    });
    expect(backend.rpc).toHaveBeenLastCalledWith(
      "catalog_filter_search",
      expect.objectContaining({
        p_query: "Black",
        p_include_nondefault: true,
        p_include_digital: true,
        p_return_all_variants: true,
        p_sort: "price_desc",
        p_after: "cursor_2",
        p_limit: 12,
      }),
    );
    expect((await response.json()).ok).toBe(true);
  });
  it("denies non-admitted viewers before any cached result or database access", async () => {
    backend.context = { status: "denied", reason: "admission" };
    backend.cached.mockReturnValue(previewCatalogSearch(defaultCatalogQuery()));
    const response = await GET(
      new Request("https://talence.test/api/catalog/search?cursor=cursor_2"),
    );
    expect(response.status).toBe(503);
    expect((await response.json()).ok).toBe(false);
    expect(backend.cached).not.toHaveBeenCalled();
    expect(backend.rpc).not.toHaveBeenCalled();
  });
  it("rejects malformed cursors and filter payloads before loading a batch", async () => {
    for (const input of ["cursor=bad!", "filters=%7Bnot-json%7D"]) {
      const response = await GET(new Request(`https://talence.test/api/catalog/search?${input}`));
      expect(response.status).toBe(400);
    }
    expect(backend.rpc).not.toHaveBeenCalled();
  });
  it("propagates quota failures without reading another page", async () => {
    backend.rpc.mockResolvedValueOnce({ error: { message: "quota_exceeded" }, data: null });
    const response = await GET(
      new Request("https://talence.test/api/catalog/search?cursor=cursor_2"),
    );
    expect(response.status).toBe(429);
    expect(backend.rpc).toHaveBeenCalledOnce();
  });
});
