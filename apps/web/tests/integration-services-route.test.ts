import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ context: vi.fn(), enabled: vi.fn(), status: vi.fn() }));
vi.mock("@/lib/auth/app-context", () => ({ getAppContextState: mocks.context }));
vi.mock("@/features/integrations/services", () => ({
  localServiceChecksEnabled: mocks.enabled,
  loadLocalServiceStatus: mocks.status,
}));
import { GET } from "@/app/api/admin/integrations/services/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.enabled.mockReturnValue(true);
  mocks.context.mockResolvedValue({ status: "ready", context: { isPlatformAdmin: true } });
  mocks.status.mockResolvedValue({
    checked_at: "2026-11-27T16:00:00Z",
    docker: true,
    supabase: true,
    worker: false,
  });
});

describe("local service read authorization", () => {
  it.each([{ status: "anonymous" }, { status: "ready", context: { isPlatformAdmin: false } }])(
    "denies non-admin sessions before probing services",
    async (context) => {
      mocks.context.mockResolvedValue(context);
      expect((await GET()).status).toBe(403);
      expect(mocks.status).not.toHaveBeenCalled();
    },
  );
  it("does not inspect the host when local diagnostics are disabled", async () => {
    mocks.enabled.mockReturnValue(false);
    expect((await GET()).status).toBe(404);
    expect(mocks.context).not.toHaveBeenCalled();
    expect(mocks.status).not.toHaveBeenCalled();
  });
  it("returns only the status contract without caching authenticated results", async () => {
    const response = await GET();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      checked_at: "2026-11-27T16:00:00Z",
      docker: true,
      supabase: true,
      worker: false,
    });
  });
  it("fails closed when admission cannot be checked", async () => {
    mocks.context.mockRejectedValue(new Error("database offline"));
    expect((await GET()).status).toBe(503);
    expect(mocks.status).not.toHaveBeenCalled();
  });
});
