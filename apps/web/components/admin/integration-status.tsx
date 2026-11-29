import { Button, DataTable, Panel } from "@talence/ui";
import { queueIntegrationAction } from "@/features/integrations/actions";
import { DATASETS, type IntegrationOverview } from "@/features/integrations/types";
import { IntegrationBadge, IntegrationTime } from "./integration-shared";
import { IntegrationRefresh } from "./integration-refresh";
import styles from "./integrations.module.css";

export function IntegrationStatusTable({ overview }: { overview: IntegrationOverview }) {
  const active = overview.integrations.some((r) => r.status === "running" || r.status === "queued");
  return (
    <div className={styles.statusLayout}>
      <section className={styles.statusSection} aria-labelledby="integration-statuses">
        <h1 id="integration-statuses" className={styles.title}>
          Integration Statuses
        </h1>
        <IntegrationRefresh active={active} />
        <DataTable
          label="Integration statuses"
          mobileLayout="stack"
          className={styles.responsiveTable}
        >
          <table>
            <thead>
              <tr>
                <th scope="col">Provider</th>
                <th scope="col">Data Set</th>
                <th scope="col">Last Updated</th>
                <th scope="col">Last Sync Attempt</th>
                <th scope="col">Sync Status</th>
                <th scope="col">Next Scheduled Sync</th>
                <th scope="col">
                  <span className={styles.srOnly}>Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {overview.integrations.map((integration) => {
                const inProgress =
                  integration.status === "queued" || integration.status === "running";
                return (
                  <tr key={integration.dataset}>
                    <td data-label="Provider">{DATASETS[integration.dataset].provider}</td>
                    <td data-label="Data Set">
                      <span className={styles.dataset}>
                        {DATASETS[integration.dataset].endpoint}
                      </span>
                    </td>
                    <td data-label="Last Updated">
                      <IntegrationTime value={integration.last_updated} />
                    </td>
                    <td data-label="Last Sync Attempt">
                      <IntegrationTime value={integration.last_attempt} />
                    </td>
                    <td data-label="Sync Status">
                      <IntegrationBadge status={integration.status} />
                    </td>
                    <td data-label="Next Scheduled Sync">
                      <IntegrationTime value={integration.next_sync} empty="Not scheduled" />
                    </td>
                    <td data-label="Actions">
                      <form action={queueIntegrationAction}>
                        <input name="dataset" type="hidden" value={integration.dataset} />
                        <Button
                          type="submit"
                          size="small"
                          variant="secondary"
                          disabled={!overview.sync_enabled || inProgress}
                          aria-label={`Sync ${DATASETS[integration.dataset].label}`}
                          title={
                            !overview.sync_enabled
                              ? "Sync is disabled"
                              : inProgress
                                ? "Sync in progress"
                                : undefined
                          }
                        >
                          Sync
                        </Button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </DataTable>
        {!overview.sync_enabled ? <span className={styles.muted}>Sync disabled</span> : null}
      </section>
      <aside aria-label="Catalog statistics" className={styles.stats}>
        <Panel className={styles.statsPanel}>
          <dl>
            {Object.entries(overview.counts).map(([name, count]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{count.toLocaleString("en-US")}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </aside>
    </div>
  );
}
