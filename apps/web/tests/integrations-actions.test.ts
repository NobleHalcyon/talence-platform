import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: vi.fn(),
  client: vi.fn(),
  rpc: vi.fn(),
  revalidate: vi.fn(),
  enabled: vi.fn(),
}));
vi.mock("@/lib/auth/app-context", () => ({ getAppContextState: mocks.context }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: mocks.client }));
vi.mock("@/features/catalog/config", () => ({ catalogSyncEnabled: mocks.enabled }));
vi.mock("@/lib/observability/security-log", () => ({ writeSecurityLog: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(url);
  },
}));

import {
  queueIntegrationAction,
  saveIntegrationScheduleAction,
  deleteIntegrationScheduleAction,
} from "@/features/integrations/actions";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context.mockResolvedValue({
    status: "ready",
    context: { isPlatformAdmin: true, workspace: { id: "trusted-workspace" } },
  });
  mocks.client.mockResolvedValue({ rpc: mocks.rpc });
  mocks.rpc.mockResolvedValue({ data: {}, error: null });
  mocks.enabled.mockReturnValue(true);
});
describe("integration actions", () => {
  it("derives workspace from the admitted session", async () => {
    const form = new FormData();
    form.set("dataset", "sets");
    form.set("workspaceId", "attacker-workspace");
    await expect(queueIntegrationAction(form)).rejects.toThrow("status=queued");
    expect(mocks.rpc).toHaveBeenCalledWith("admin_queue_integration_sync", {
      p_workspace_id: "trusted-workspace",
      p_dataset: "sets",
    });
  });
  it("denies ordinary users before database mutations", async () => {
    mocks.context.mockResolvedValue({ status: "ready", context: { isPlatformAdmin: false } });
    await expect(queueIntegrationAction(new FormData())).rejects.toThrow("status=failed");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("honors the independent web sync switch", async () => {
    mocks.enabled.mockReturnValue(false);
    const form = new FormData();
    form.set("dataset", "all_cards");
    await expect(queueIntegrationAction(form)).rejects.toThrow("status=disabled");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("rejects invalid schedule and deletion inputs", async () => {
    await expect(saveIntegrationScheduleAction(new FormData())).rejects.toThrow("status=invalid");
    await expect(deleteIntegrationScheduleAction(new FormData())).rejects.toThrow("status=invalid");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("surfaces stale edits without claiming success", async () => {
    mocks.rpc.mockResolvedValue({ error: { message: "talence_integration_schedule_stale" } });
    const form = new FormData();
    form.set("dataset", "sets");
    form.set("intervalHours", "24");
    form.set("nextRunAt", "2026-11-27T02:00");
    form.set("enabled", "on");
    await expect(saveIntegrationScheduleAction(form)).rejects.toThrow("status=stale");
  });
});
