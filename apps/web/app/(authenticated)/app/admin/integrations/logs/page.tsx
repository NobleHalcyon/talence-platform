import { IntegrationLogFilters, IntegrationLogs } from "@/components/admin/integration-logs";
import { IntegrationError } from "@/components/admin/integration-shared";
import { integrationContext, loadIntegrationLogs } from "@/features/integrations/data";
import { parseLogFilters } from "@/features/integrations/query";
import type { SearchParams } from "@/features/integrations/types";
import styles from "@/components/admin/integrations.module.css";
export const metadata = { title: "Integration logs" };
export default async function LogsPage({
  searchParams = Promise.resolve({}),
}: {
  searchParams?: Promise<SearchParams>;
}) {
  const [context, query] = await Promise.all([integrationContext(), searchParams]);
  const filters = parseLogFilters(query);
  const result = await loadIntegrationLogs(context, filters);
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Logs</h1>
      <IntegrationLogFilters filters={filters} />
      {result.ok ? (
        <IntegrationLogs attempts={result.data} filters={filters} />
      ) : (
        <IntegrationError requestId={result.requestId} />
      )}
    </div>
  );
}
