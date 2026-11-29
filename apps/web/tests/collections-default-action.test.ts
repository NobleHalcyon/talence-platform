import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";

import { setDefaultCollectionAction } from "@/features/collections/actions";
import { getAppContextState, type AppContextState } from "@/lib/auth/app-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("@/lib/auth/app-context", () => ({ getAppContextState: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: vi.fn() }));
vi.mock("@/lib/observability/security-log", () => ({ writeSecurityLog: vi.fn() }));
vi.mock("@/features/collections/config", () => ({ staticCollectionPreviewEnabled: () => false }));

const collectionId = "76000000-0000-4000-8000-000000000001";
const workspaceId = "76000000-0000-4000-8000-000000000002";
const userId = "76000000-0000-4000-8000-000000000003";
function form(id = collectionId) {
  const data = new FormData();
  data.set("collectionId", id);
  return data;
}
function database() {
  const collection = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { id: collectionId }, error: null }),
  };
  const profile = {
    update: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { user_id: userId }, error: null }),
  };
  const from = vi.fn((table: string) => (table === "collections" ? collection : profile));
  vi.mocked(createServerSupabaseClient).mockResolvedValue({ from } as unknown as NonNullable<
    Awaited<ReturnType<typeof createServerSupabaseClient>>
  >);
  return { collection, profile, from };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAppContextState).mockResolvedValue({
    status: "ready",
    context: { userId, workspace: { id: workspaceId, role: "viewer" } },
  } as AppContextState);
});

describe("personal default collection action", () => {
  it("allows an admitted viewer to update only their own default in the current workspace", async () => {
    const db = database();
    await expect(setDefaultCollectionAction(form())).rejects.toThrow(
      "status=collection_default_updated",
    );
    expect(db.collection.eq).toHaveBeenCalledWith("workspace_id", workspaceId);
    expect(db.collection.eq).toHaveBeenCalledWith("status", "active");
    expect(db.profile.update).toHaveBeenCalledWith({ default_collection_id: collectionId });
    expect(db.profile.eq).toHaveBeenCalledWith("user_id", userId);
    expect(db.profile.eq).toHaveBeenCalledWith("default_workspace_id", workspaceId);
    expect(revalidatePath).toHaveBeenCalledWith("/app", "layout");
  });

  it("rejects malformed IDs before looking up a profile", async () => {
    const db = database();
    await expect(setDefaultCollectionAction(form("invalid"))).rejects.toThrow(
      "status=collection_invalid",
    );
    expect(db.from).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated users", async () => {
    const db = database();
    vi.mocked(getAppContextState).mockResolvedValue({ status: "unauthenticated" });
    await expect(setDefaultCollectionAction(form())).rejects.toThrow("status=access_denied");
    expect(db.from).not.toHaveBeenCalled();
  });

  it("does not update a profile for a missing, archived or cross-workspace collection", async () => {
    const db = database();
    db.collection.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(setDefaultCollectionAction(form())).rejects.toThrow("status=access_denied");
    expect(db.profile.update).not.toHaveBeenCalled();
  });

  it("does not report success when RLS or a concurrent workspace switch prevents an update", async () => {
    const db = database();
    db.profile.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(setDefaultCollectionAction(form())).rejects.toThrow("status=mutation_failed");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("handles a database outage without leaking database details", async () => {
    const db = database();
    db.profile.maybeSingle.mockRejectedValue(new Error("database detail"));
    await expect(setDefaultCollectionAction(form())).rejects.toThrow("status=mutation_failed");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
