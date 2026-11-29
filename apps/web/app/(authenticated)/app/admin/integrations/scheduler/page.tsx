import { IntegrationScheduleForm } from "@/components/admin/integration-schedule-form";
import { IntegrationError, IntegrationNotice } from "@/components/admin/integration-shared";
import {
  defaultScheduleFirstRun,
  integrationContext,
  loadSchedules,
} from "@/features/integrations/data";
import type { SearchParams } from "@/features/integrations/types";
import styles from "@/components/admin/integrations.module.css";
export const metadata = { title: "Integration scheduler" };
export default async function SchedulerPage({
  searchParams = Promise.resolve({}),
}: {
  searchParams?: Promise<SearchParams>;
}) {
  const [context, query] = await Promise.all([integrationContext(), searchParams]);
  const result = await loadSchedules(context);
  const firstRun = defaultScheduleFirstRun();
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Scheduler</h1>
      <IntegrationNotice query={query} />
      {result.ok ? (
        <>
          <IntegrationScheduleForm
            disabled={context.preview || result.data.length >= 20}
            firstRun={firstRun}
          />
          <div className={styles.scheduleList}>
            {result.data.map((schedule) => (
              <IntegrationScheduleForm
                key={`${schedule.id}-${schedule.revision}`}
                schedule={schedule}
                disabled={context.preview}
                firstRun={firstRun}
              />
            ))}
          </div>
        </>
      ) : (
        <IntegrationError requestId={result.requestId} />
      )}
    </div>
  );
}
