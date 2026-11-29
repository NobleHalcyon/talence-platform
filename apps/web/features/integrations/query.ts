import { DATASETS, type Dataset, type LogFilters, type SearchParams } from "./types";

export const INTEGRATIONS_PATH = "/app/admin/integrations";
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}
export function isDataset(value: unknown): value is Dataset {
  return typeof value === "string" && Object.hasOwn(DATASETS, value);
}
function date(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
    ? value
    : "";
}
export function parseLogFilters(query: SearchParams): LogFilters {
  const dataset = first(query.dataset),
    status = first(query.result),
    trigger = first(query.trigger);
  const from = date(first(query.from)),
    to = date(first(query.to));
  return {
    dataset: isDataset(dataset) ? dataset : "",
    status: ["in_progress", "succeeded", "failed", "cancelled"].includes(status) ? status : "",
    trigger: ["manual", "scheduled", "live", "fixture"].includes(trigger) ? trigger : "",
    from,
    to: to && (!from || to >= from) ? to : "",
    before: UUID_PATTERN.test(first(query.before)) ? first(query.before) : "",
  };
}
export function logsHref(filters: LogFilters, before = ""): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, before })) {
    if (value) params.set(key === "status" ? "result" : key, value);
  }
  return `${INTEGRATIONS_PATH}/logs${params.size ? `?${params}` : ""}`;
}
export function parseScheduleForm(form: FormData) {
  const dataset = form.get("dataset");
  const interval = Number(form.get("intervalHours"));
  const nextText = form.get("nextRunAt");
  const id = form.get("scheduleId");
  const revision = Number(form.get("revision"));
  if (
    !isDataset(dataset) ||
    !DATASETS[dataset].schedulable ||
    ![12, 24, 168].includes(interval) ||
    interval < DATASETS[dataset].minimumHours ||
    typeof nextText !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(nextText) ||
    !Number.isFinite(Date.parse(`${nextText}:00Z`)) ||
    new Date(`${nextText}:00Z`).toISOString().slice(0, 16) !== nextText ||
    (id &&
      (typeof id !== "string" ||
        !UUID_PATTERN.test(id) ||
        !Number.isSafeInteger(revision) ||
        revision < 1))
  )
    return null;
  return {
    dataset,
    interval,
    nextRunAt: `${nextText}:00Z`,
    id: typeof id === "string" && id ? id : null,
    revision: id ? revision : null,
    enabled: form.get("enabled") === "on",
    force: dataset === "all_cards" && form.get("force") === "on",
  };
}
