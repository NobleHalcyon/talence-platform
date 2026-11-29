"use client";

import { useState } from "react";
import { Button, Checkbox, FormField, Panel, Select, TextInput } from "@talence/ui";
import {
  saveIntegrationScheduleAction,
  deleteIntegrationScheduleAction,
} from "@/features/integrations/actions";
import { DATASETS, type Dataset, type Schedule } from "@/features/integrations/types";
import styles from "./integrations.module.css";
export function IntegrationScheduleForm({
  schedule,
  disabled = false,
  firstRun,
}: {
  schedule?: Schedule;
  disabled?: boolean;
  firstRun: string;
}) {
  const id = schedule?.id ?? "new";
  const [dataset, setDataset] = useState(schedule?.dataset ?? "all_cards");
  const [interval, setInterval] = useState(schedule?.interval_hours ?? 24);
  return (
    <Panel className={styles.schedulePanel}>
      <form
        action={saveIntegrationScheduleAction}
        aria-label={
          schedule
            ? `Edit ${DATASETS[schedule.dataset as keyof typeof DATASETS].label} schedule`
            : "New schedule"
        }
      >
        {schedule ? (
          <>
            <input type="hidden" name="scheduleId" value={schedule.id} />
            <input type="hidden" name="revision" value={schedule.revision} />
          </>
        ) : null}
        <div className={styles.scheduleFields}>
          <FormField inputId={`${id}-dataset`} label="Scope">
            <Select
              name="dataset"
              value={dataset}
              onChange={(event) => {
                const value = event.target.value as Dataset;
                setDataset(value);
                setInterval((current) => Math.max(current, DATASETS[value].minimumHours));
              }}
              disabled={disabled}
            >
              {Object.entries(DATASETS)
                .filter(([, item]) => item.schedulable)
                .map(([value, item]) => (
                  <option key={value} value={value}>
                    {item.provider} · {item.label}
                  </option>
                ))}
            </Select>
          </FormField>
          <FormField inputId={`${id}-interval`} label="Repeat">
            <Select
              name="intervalHours"
              value={interval}
              onChange={(event) => setInterval(Number(event.target.value))}
              disabled={disabled}
            >
              {DATASETS[dataset as Dataset].minimumHours <= 12 ? (
                <option value={12}>Every 12 hours</option>
              ) : null}
              <option value={24}>Daily</option>
              <option value={168}>Weekly</option>
            </Select>
          </FormField>
          <FormField inputId={`${id}-next`} label={schedule ? "Next run (UTC)" : "First run (UTC)"}>
            <TextInput
              name="nextRunAt"
              type="datetime-local"
              required
              disabled={disabled}
              defaultValue={
                schedule ? new Date(schedule.next_run_at).toISOString().slice(0, 16) : firstRun
              }
            />
          </FormField>
        </div>
        <div className={styles.scheduleActions}>
          <Checkbox
            name="enabled"
            label="Enabled"
            defaultChecked={schedule?.enabled ?? true}
            disabled={disabled}
          />
          {dataset === "all_cards" ? (
            <Checkbox
              name="force"
              label="Reimport unchanged data"
              defaultChecked={schedule?.force ?? false}
              disabled={disabled}
            />
          ) : null}
          <Button type="submit" size="small" disabled={disabled}>
            {schedule ? "Save" : "Create schedule"}
          </Button>
        </div>
      </form>
      {schedule ? (
        <form action={deleteIntegrationScheduleAction} className={styles.deleteSchedule}>
          <input type="hidden" name="scheduleId" value={schedule.id} />
          <input type="hidden" name="revision" value={schedule.revision} />
          <Button type="submit" variant="danger" size="small" disabled={disabled}>
            Delete schedule
          </Button>
        </form>
      ) : null}
    </Panel>
  );
}
