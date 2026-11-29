import { Button, DataTable, FormField, ButtonLink, Panel, Select, TextInput } from "@talence/ui";
import { DATASETS, type IntegrationAttempt, type LogFilters } from "@/features/integrations/types";
import { INTEGRATIONS_PATH, logsHref } from "@/features/integrations/query";
import { IntegrationBadge, IntegrationTime } from "./integration-shared";
import styles from "./integrations.module.css";

export function IntegrationLogFilters({ filters }: { filters: LogFilters }) {
  return (
    <form
      action={`${INTEGRATIONS_PATH}/logs`}
      className={styles.filters}
      aria-label="Filter integration logs"
    >
      <FormField label="Data set" inputId="log-dataset">
        <Select name="dataset" defaultValue={filters.dataset}>
          <option value="">All data sets</option>
          {Object.entries(DATASETS).map(([value, item]) => (
            <option value={value} key={value}>
              {item.provider} · {item.label}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="Status" inputId="log-status">
        <Select name="result" defaultValue={filters.status}>
          <option value="">All statuses</option>
          <option value="in_progress">In progress</option>
          <option value="succeeded">Success</option>
          <option value="failed">Failed</option>
          <option value="cancelled">Cancelled</option>
        </Select>
      </FormField>
      <FormField label="Trigger" inputId="log-trigger">
        <Select name="trigger" defaultValue={filters.trigger}>
          <option value="">All triggers</option>
          <option value="manual">Manual</option>
          <option value="scheduled">Scheduled</option>
          <option value="live">CLI</option>
          <option value="fixture">Fixture</option>
        </Select>
      </FormField>
      <FormField label="From (UTC)" inputId="log-from">
        <TextInput name="from" type="date" defaultValue={filters.from} />
      </FormField>
      <FormField label="Through (UTC)" inputId="log-to">
        <TextInput
          name="to"
          type="date"
          defaultValue={filters.to}
          min={filters.from || undefined}
        />
      </FormField>
      <div className={styles.filterActions}>
        <Button type="submit">Apply</Button>
        <ButtonLink href={`${INTEGRATIONS_PATH}/logs`} variant="secondary">
          Clear
        </ButtonLink>
      </div>
    </form>
  );
}
export function IntegrationLogs({
  attempts,
  filters,
}: {
  attempts: IntegrationAttempt[];
  filters: LogFilters;
}) {
  const visible = attempts.slice(0, 50);
  return (
    <>
      {visible.length ? (
        <DataTable
          label="Integration attempts"
          mobileLayout="stack"
          className={styles.responsiveTable}
        >
          <table>
            <thead>
              <tr>
                <th scope="col">Provider / Data Set</th>
                <th scope="col">Status</th>
                <th scope="col">Trigger</th>
                <th scope="col">Attempt</th>
                <th scope="col">Completed</th>
                <th scope="col">Seen / Written / Rejected</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((attempt) => (
                <tr key={attempt.id}>
                  <td data-label="Provider / Data Set">
                    <strong>{DATASETS[attempt.dataset].provider}</strong>
                    <span className={styles.block}>{DATASETS[attempt.dataset].endpoint}</span>
                  </td>
                  <td data-label="Status">
                    <IntegrationBadge status={attempt.status} unchanged={attempt.unchanged} />
                  </td>
                  <td data-label="Trigger" className={styles.capitalize}>
                    {attempt.trigger === "live" ? "CLI" : attempt.trigger}
                  </td>
                  <td data-label="Attempt">
                    <IntegrationTime value={attempt.started_at ?? attempt.created_at} />
                  </td>
                  <td data-label="Completed">
                    <IntegrationTime value={attempt.completed_at} />
                  </td>
                  <td data-label="Seen / Written / Rejected" className={styles.counts}>
                    {[attempt.records_seen, attempt.records_written, attempt.records_rejected]
                      .map((value) => value.toLocaleString("en-US"))
                      .join(" / ")}
                  </td>
                  <td data-label="Details">
                    <details className={styles.details}>
                      <summary>{attempt.error_code ?? attempt.id.slice(0, 8)}</summary>
                      {attempt.error_summary ? <p>{attempt.error_summary}</p> : null}
                      <dl>
                        <div>
                          <dt>Run</dt>
                          <dd>
                            <code>{attempt.id}</code>
                          </dd>
                        </div>
                        <div>
                          <dt>Queued</dt>
                          <dd>
                            <IntegrationTime value={attempt.created_at} />
                          </dd>
                        </div>
                        <div>
                          <dt>Worker</dt>
                          <dd>{attempt.worker_version ?? "—"}</dd>
                        </div>
                        {attempt.catalog_version ? (
                          <div>
                            <dt>Catalog</dt>
                            <dd>
                              <code>{attempt.catalog_version}</code>
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTable>
      ) : (
        <Panel>No integration attempts match these filters.</Panel>
      )}
      {filters.before || attempts.length > 50 ? (
        <nav className={styles.pagination} aria-label="Log pagination">
          {filters.before ? (
            <ButtonLink href={logsHref(filters)} variant="secondary">
              Latest
            </ButtonLink>
          ) : null}
          {attempts.length > 50 ? (
            <ButtonLink href={logsHref(filters, visible[49].id)} variant="secondary">
              Older
            </ButtonLink>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
