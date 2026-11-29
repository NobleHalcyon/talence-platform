import "server-only";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { getAppContextState } from "@/lib/auth/app-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { writeSecurityLog } from "@/lib/observability/security-log";
import { catalogSyncEnabled } from "@/features/catalog/config";
import { parseAttempts, parseOverview } from "./parse";
import { previewAttempts, previewOverview, previewSchedules } from "./preview";
import type {
  IntegrationAttempt,
  IntegrationOverview,
  LoadResult,
  LogFilters,
  Schedule,
} from "./types";

export async function integrationContext() {
  const state = await getAppContextState();
  if (
    state.status === "unconfigured" &&
    process.env.NODE_ENV !== "production" &&
    process.env.TALENCE_ENABLE_STATIC_APP_PREVIEW === "true"
  )
    return { preview: true, workspaceId: "" };
  if (state.status !== "ready" || !state.context.isPlatformAdmin) notFound();
  return { preview: false, workspaceId: state.context.workspace.id };
}

export function defaultScheduleFirstRun(): string {
  return new Date(Date.now() + 3_600_000).toISOString().slice(0, 16);
}
async function load<T>(operation: () => Promise<T>): Promise<LoadResult<T>> {
  const requestId = randomUUID();
  try {
    return { ok: true, data: await operation() };
  } catch {
    writeSecurityLog("warn", "integrations.read_failed", {
      code: "read_failed",
      request_id: requestId,
    });
    return { ok: false, requestId };
  }
}
export async function loadIntegrationOverview(
  context: Awaited<ReturnType<typeof integrationContext>>,
): Promise<LoadResult<IntegrationOverview>> {
  if (context.preview) return { ok: true, data: previewOverview };
  return load(async () => {
    const client = await createServerSupabaseClient();
    if (!client) throw new Error("unconfigured");
    const result = await client.rpc("admin_integration_status", {
      p_workspace_id: context.workspaceId,
    });
    if (result.error) throw result.error;
    const overview = parseOverview(result.data);
    return { ...overview, sync_enabled: overview.sync_enabled && catalogSyncEnabled() };
  });
}
export async function loadSchedules(
  context: Awaited<ReturnType<typeof integrationContext>>,
): Promise<LoadResult<Schedule[]>> {
  if (context.preview) return { ok: true, data: previewSchedules };
  return load(async () => {
    const client = await createServerSupabaseClient();
    if (!client) throw new Error("unconfigured");
    const result = await client
      .from("integration_schedules")
      .select("*")
      .eq("workspace_id", context.workspaceId)
      .order("next_run_at")
      .limit(20);
    if (result.error) throw result.error;
    return result.data;
  });
}
export async function loadIntegrationLogs(
  context: Awaited<ReturnType<typeof integrationContext>>,
  filters: LogFilters,
): Promise<LoadResult<IntegrationAttempt[]>> {
  if (context.preview)
    return {
      ok: true,
      data: previewAttempts.filter(
        (r) =>
          (!filters.dataset || r.dataset === filters.dataset) &&
          (!filters.trigger || r.trigger === filters.trigger) &&
          (!filters.status ||
            r.status === filters.status ||
            (filters.status === "in_progress" && ["queued", "running"].includes(r.status))) &&
          (!filters.from || r.created_at.slice(0, 10) >= filters.from) &&
          (!filters.to || r.created_at.slice(0, 10) <= filters.to),
      ),
    };
  return load(async () => {
    const client = await createServerSupabaseClient();
    if (!client) throw new Error("unconfigured");
    const result = await client.rpc("admin_integration_logs", {
      p_workspace_id: context.workspaceId,
      p_limit: 50,
      ...(filters.dataset ? { p_dataset: filters.dataset } : {}),
      ...(filters.status ? { p_status: filters.status } : {}),
      ...(filters.trigger ? { p_trigger: filters.trigger } : {}),
      ...(filters.from ? { p_from: `${filters.from}T00:00:00Z` } : {}),
      ...(filters.to
        ? { p_to: new Date(Date.parse(`${filters.to}T00:00:00Z`) + 86_400_000).toISOString() }
        : {}),
      ...(filters.before ? { p_before: filters.before } : {}),
    });
    if (result.error) throw result.error;
    return parseAttempts(result.data);
  });
}
