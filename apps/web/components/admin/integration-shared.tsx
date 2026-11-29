import { ErrorState, StatusBadge } from "@talence/ui";
import type { AttemptStatus, SearchParams } from "@/features/integrations/types";
import { first } from "@/features/integrations/query";
import { safeRequestId } from "@/lib/auth/safe-status";
import styles from "./integrations.module.css";

export function IntegrationTime({ value, empty = "—" }: { value: string | null; empty?: string }) {
  if (!value) return <span>{empty}</span>;
  const date = new Date(value);
  return (
    <time className={styles.timestamp} dateTime={value} title={date.toISOString()}>
      <span>
        {new Intl.DateTimeFormat("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          timeZone: "UTC",
        }).format(date)}
      </span>
      <span>
        {new Intl.DateTimeFormat("en-US", {
          hour: "numeric",
          minute: "2-digit",
          timeZone: "UTC",
        }).format(date)}{" "}
        UTC
      </span>
    </time>
  );
}
export function IntegrationBadge({
  status,
  unchanged = false,
}: {
  status: AttemptStatus | null;
  unchanged?: boolean;
}) {
  const active = status === "running" || status === "queued";
  return (
    <StatusBadge
      tone={
        active
          ? "information"
          : status === "succeeded"
            ? "success"
            : status === "failed"
              ? "danger"
              : "neutral"
      }
      title={status === "queued" ? "Waiting for worker" : undefined}
    >
      {active
        ? "In progress"
        : status === "succeeded"
          ? unchanged
            ? "Unchanged"
            : "Success"
          : status === "failed"
            ? "Failed"
            : status === "cancelled"
              ? "Cancelled"
              : "Not synced"}
    </StatusBadge>
  );
}
export function IntegrationNotice({ query }: { query: SearchParams }) {
  const messages: Record<string, string> = {
    queued: "Sync queued.",
    saved: "Schedule saved.",
    deleted: "Schedule deleted.",
    disabled: "Sync is disabled.",
    stale: "This schedule changed. Review the current values and retry.",
    invalid: "Check the scope, interval, and UTC date.",
    failed: "Changes could not be saved. Retry.",
  };
  const status = first(query.status),
    message = messages[status];
  if (!message) return null;
  const success = ["queued", "saved", "deleted"].includes(status);
  const requestId = safeRequestId(query.request_id);
  return (
    <p className={success ? styles.notice : styles.errorNotice} role={success ? "status" : "alert"}>
      {message}
      {!success && requestId ? ` Request ID: ${requestId}` : ""}
    </p>
  );
}
export function IntegrationError({ requestId }: { requestId: string }) {
  return (
    <ErrorState title="Integrations unavailable" message={`Retry. Request ID: ${requestId}`} />
  );
}
