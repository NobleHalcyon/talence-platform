import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { updateCollectionSettingsAction } from "@/features/collections/actions";
import { getAppContextState, type AppContextState } from "@/lib/auth/app-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth/app-context", () => ({ getAppContextState: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: vi.fn() }));
vi.mock("@/lib/observability/security-log", () => ({ writeSecurityLog: vi.fn() }));
vi.mock("@/features/collections/config", () => ({ staticCollectionPreviewEnabled: () => false }));

const collectionId = "77000000-0000-4000-8000-000000000001";
const workspaceId = "77000000-0000-4000-8000-000000000002";
const printingId = "77000000-0000-4000-8000-000000000011";
const version = "2026-11-28T12:00:00.123456+00:00";
const rpc = vi.fn();
function form(values: Record<string, string | undefined> = {}) {
  const data = new FormData();
  Object.entries({
    collectionId,
    expectedUpdatedAt: version,
    name: "  My   collection  ",
    description: "  Saved description  ",
    backgroundKind: "default",
    ...values,
  }).forEach(([key, value]) => {
    if (value !== undefined) data.set(key, value);
  });
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAppContextState).mockResolvedValue({
    status: "ready",
    context: { workspace: { id: workspaceId, role: "editor" } },
  } as AppContextState);
  vi.mocked(createServerSupabaseClient).mockResolvedValue({ rpc } as unknown as NonNullable<
    Awaited<ReturnType<typeof createServerSupabaseClient>>
  >);
  rpc.mockResolvedValue({ data: { collection: { id: collectionId } }, error: null });
});

describe("collection settings action", () => {
  it("saves metadata and exact card face together under the current workspace, preserving version precision", async () => {
    expect(
      await updateCollectionSettingsAction(
        null,
        form({
          backgroundKind: "printing",
          backgroundPrintingId: printingId,
          backgroundFaceIndex: "1",
          workspaceId: "untrusted-workspace",
        }),
      ),
    ).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("collection_settings_update", {
      p_workspace_id: workspaceId,
      p_collection_id: collectionId,
      p_name: "My collection",
      p_description: "Saved description",
      p_background_kind: "printing",
      p_background_site_id: null,
      p_background_printing_id: printingId,
      p_background_face_index: 1,
      p_expected_updated_at: version,
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/app/collections/${collectionId}`, "layout");
    expect(revalidatePath).toHaveBeenCalledWith("/app/collections");
  });

  it.each(["default", "site"])("saves a valid %s selection", async (kind) => {
    expect(
      await updateCollectionSettingsAction(
        null,
        form({
          backgroundKind: kind,
          backgroundSiteId: kind === "site" ? "forest-night" : "",
        }),
      ),
    ).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it.each([
    { collectionId: "invalid" },
    { expectedUpdatedAt: "" },
    { name: " " },
    { backgroundKind: "printing", backgroundPrintingId: printingId },
    { backgroundKind: "printing", backgroundPrintingId: printingId, backgroundFaceIndex: "16" },
    { backgroundKind: "default", backgroundSiteId: "forest-night" },
    { backgroundKind: "site", backgroundSiteId: "https://example.test/image.png" },
  ])("rejects invalid input before any database call: %j", async (values) => {
    expect((await updateCollectionSettingsAction(null, form(values))).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each(["viewer", "unauthenticated"])("rejects %s access", async (role) => {
    vi.mocked(getAppContextState).mockResolvedValue(
      role === "viewer"
        ? ({
            status: "ready",
            context: { workspace: { id: workspaceId, role } },
          } as AppContextState)
        : { status: "unauthenticated" },
    );
    expect((await updateCollectionSettingsAction(null, form())).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    [{ code: "40001", message: "talence_collection_stale" }, "changed elsewhere"],
    [{ code: "22023", message: "talence_collection_background_invalid" }, "no longer available"],
    [{ code: "42501", message: "private database internals" }, "Check your access"],
  ])("returns a safe inline error when the database rejects the update", async (error, message) => {
    rpc.mockResolvedValue({ data: null, error });
    const result = await updateCollectionSettingsAction(null, form());
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toContain(message);
    expect(JSON.stringify(result)).not.toContain("private database internals");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("keeps the form open for retry after a network error", async () => {
    rpc.mockRejectedValueOnce(new Error("internal network address"));
    const result = await updateCollectionSettingsAction(null, form());
    expect(result).toEqual({
      ok: false,
      message: "Settings could not be saved. Your changes are still here; try again.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
