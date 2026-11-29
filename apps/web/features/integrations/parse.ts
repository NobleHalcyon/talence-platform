import { isDataset, UUID_PATTERN } from "./query";
import {
  DATASETS,
  type AttemptStatus,
  type IntegrationAttempt,
  type IntegrationOverview,
} from "./types";

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("invalid_response");
  return value as Record<string, unknown>;
}
function text(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.length > 500) throw new Error("invalid_response");
  return value;
}
function instant(value: unknown): string | null {
  const parsed = text(value);
  if (parsed !== null && !Number.isFinite(Date.parse(parsed))) throw new Error("invalid_response");
  return parsed;
}
function integer(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    throw new Error("invalid_response");
  return value;
}
function status(value: unknown): AttemptStatus | null {
  if (value === null) return null;
  if (
    typeof value !== "string" ||
    !["queued", "running", "succeeded", "failed", "cancelled"].includes(value)
  )
    throw new Error("invalid_response");
  return value as AttemptStatus;
}
function dataset(value: unknown) {
  if (!isDataset(value)) throw new Error("invalid_response");
  return value;
}
export function parseOverview(value: unknown): IntegrationOverview {
  const row = record(value),
    counts = record(row.counts);
  if (
    typeof row.sync_enabled !== "boolean" ||
    !Array.isArray(row.integrations) ||
    row.integrations.length !== Object.keys(DATASETS).length ||
    new Set(row.integrations.map((item) => record(item).dataset)).size !==
      Object.keys(DATASETS).length
  )
    throw new Error("invalid_response");
  return {
    counts: {
      sets: integer(counts.sets),
      cards: integer(counts.cards),
      printings: integer(counts.printings),
      faces: integer(counts.faces),
      prices: integer(counts.prices),
    },
    sync_enabled: row.sync_enabled,
    integrations: row.integrations.map((item) => {
      const r = record(item);
      return {
        dataset: dataset(r.dataset),
        status: status(r.status),
        last_updated: instant(r.last_updated),
        last_attempt: instant(r.last_attempt),
        next_sync: instant(r.next_sync),
      };
    }),
  };
}
export function parseAttempts(value: unknown): IntegrationAttempt[] {
  const row = record(value);
  if (!Array.isArray(row.attempts) || row.attempts.length > 101)
    throw new Error("invalid_response");
  return row.attempts.map((item) => {
    const r = record(item),
      id = text(r.id),
      createdAt = instant(r.created_at),
      result = status(r.status),
      trigger = text(r.trigger);
    if (
      !id ||
      !UUID_PATTERN.test(id) ||
      !createdAt ||
      !result ||
      !trigger ||
      typeof r.unchanged !== "boolean"
    )
      throw new Error("invalid_response");
    return {
      id,
      dataset: dataset(r.dataset),
      status: result,
      trigger,
      created_at: createdAt,
      started_at: instant(r.started_at),
      completed_at: instant(r.completed_at),
      records_seen: integer(r.records_seen),
      records_written: integer(r.records_written),
      records_rejected: integer(r.records_rejected),
      error_code: text(r.error_code),
      error_summary: text(r.error_summary),
      unchanged: r.unchanged,
      worker_version: text(r.worker_version),
      catalog_version: text(r.catalog_version),
    };
  });
}
