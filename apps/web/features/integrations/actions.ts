"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { catalogSyncEnabled } from "@/features/catalog/config";
import { getAppContextState } from "@/lib/auth/app-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { writeSecurityLog } from "@/lib/observability/security-log";
import { INTEGRATIONS_PATH, isDataset, parseScheduleForm, UUID_PATTERN } from "./query";

function finish(path: string, status: string, requestId: string): never {
  revalidatePath(INTEGRATIONS_PATH, "layout");
  redirect(`${path}?${new URLSearchParams({ status, request_id: requestId })}`);
}
async function mutate(operation: "sync" | "save" | "delete", form: FormData): Promise<never> {
  const path = operation === "sync" ? INTEGRATIONS_PATH : `${INTEGRATIONS_PATH}/scheduler`;
  const requestId = randomUUID();
  let status = "failed";
  try {
    const state = await getAppContextState();
    if (state.status !== "ready" || !state.context.isPlatformAdmin) throw new Error("denied");
    const client = await createServerSupabaseClient();
    if (!client) throw new Error("unconfigured");
    const workspaceId = state.context.workspace.id;
    if (operation === "sync") {
      const dataset = form.get("dataset");
      if (!isDataset(dataset)) throw new Error("invalid");
      if (!catalogSyncEnabled()) status = "disabled";
      else {
        const result = await client.rpc("admin_queue_integration_sync", {
          p_workspace_id: workspaceId,
          p_dataset: dataset,
        });
        if (result.error) throw result.error;
        status = "queued";
      }
    } else if (operation === "save") {
      const values = parseScheduleForm(form);
      if (!values) throw new Error("invalid");
      const result = await client.rpc("admin_save_integration_schedule", {
        p_workspace_id: workspaceId,
        p_dataset: values.dataset,
        p_interval_hours: values.interval,
        p_next_run_at: values.nextRunAt,
        p_enabled: values.enabled,
        p_force: values.force,
        ...(values.id ? { p_schedule_id: values.id, p_expected_revision: values.revision! } : {}),
      });
      if (result.error) throw result.error;
      status = "saved";
    } else {
      const id = form.get("scheduleId"),
        revision = Number(form.get("revision"));
      if (
        typeof id !== "string" ||
        !UUID_PATTERN.test(id) ||
        !Number.isSafeInteger(revision) ||
        revision < 1
      )
        throw new Error("invalid");
      const result = await client.rpc("admin_delete_integration_schedule", {
        p_workspace_id: workspaceId,
        p_schedule_id: id,
        p_expected_revision: revision,
      });
      if (result.error) throw result.error;
      status = "deleted";
    }
  } catch (error) {
    const message =
      error && typeof error === "object" && "message" in error ? String(error.message) : "";
    status = message.includes("stale")
      ? "stale"
      : message.includes("disabled")
        ? "disabled"
        : message.includes("invalid")
          ? "invalid"
          : "failed";
    writeSecurityLog("warn", "integrations.mutation_failed", {
      code: status,
      request_id: requestId,
    });
  }
  finish(path, status, requestId);
}
export async function queueIntegrationAction(form: FormData): Promise<never> {
  return mutate("sync", form);
}
export async function saveIntegrationScheduleAction(form: FormData): Promise<never> {
  return mutate("save", form);
}
export async function deleteIntegrationScheduleAction(form: FormData): Promise<never> {
  return mutate("delete", form);
}
