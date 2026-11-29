import { IntegrationStatusTable } from "@/components/admin/integration-status";
import { IntegrationServices } from "@/components/admin/integration-services";
import {
  loadLocalServiceStatus,
  localServiceChecksEnabled,
  previewServiceStatus,
} from "@/features/integrations/services";
import { IntegrationError, IntegrationNotice } from "@/components/admin/integration-shared";
import { integrationContext, loadIntegrationOverview } from "@/features/integrations/data";
import type { SearchParams } from "@/features/integrations/types";
import styles from "@/components/admin/integrations.module.css";
export const metadata = { title: "Integrations" };
export default async function IntegrationsPage({
  searchParams = Promise.resolve({}),
}: {
  searchParams?: Promise<SearchParams>;
}) {
  const [context, query] = await Promise.all([integrationContext(), searchParams]);
  const showServices = context.preview || localServiceChecksEnabled();
  const [result, services] = await Promise.all([
    loadIntegrationOverview(context),
    context.preview
      ? Promise.resolve(previewServiceStatus)
      : showServices
        ? loadLocalServiceStatus().catch(() => null)
        : Promise.resolve(null),
  ]);
  return (
    <div className={styles.page}>
      <IntegrationNotice query={query} />
      {showServices ? <IntegrationServices initial={services} preview={context.preview} /> : null}
      {result.ok ? (
        <IntegrationStatusTable overview={result.data} />
      ) : (
        <IntegrationError requestId={result.requestId} />
      )}
    </div>
  );
}
