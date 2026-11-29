import { describe, expect, it } from "vitest";
import { logsHref, parseLogFilters, parseScheduleForm } from "@/features/integrations/query";
import { parseAttempts, parseOverview } from "@/features/integrations/parse";
import { previewAttempts, previewOverview } from "@/features/integrations/preview";

describe("integration contracts", () => {
  it("keeps only supported log filters and real calendar dates", () => {
    expect(
      parseLogFilters({
        dataset: "arbitrary-url",
        result: "running",
        trigger: "script",
        from: "2026-02-30",
        before: "invalid",
      }),
    ).toEqual({ dataset: "", status: "", trigger: "", from: "", to: "", before: "" });
    const filters = parseLogFilters({
      dataset: "sets",
      result: "failed",
      trigger: "scheduled",
      from: "2026-11-01",
      to: "2026-11-26",
    });
    expect(logsHref(filters, previewAttempts[0].id)).toContain("result=failed");
    expect(logsHref(filters, previewAttempts[0].id)).toContain("dataset=sets");
    expect(logsHref(filters, previewAttempts[0].id)).toContain("before=ac4cf009");
  });
  it("interprets schedule dates as UTC and validates revision and cadence", () => {
    const form = new FormData();
    form.set("dataset", "all_cards");
    form.set("intervalHours", "24");
    form.set("nextRunAt", "2026-11-27T02:00");
    form.set("enabled", "on");
    expect(parseScheduleForm(form)).toMatchObject({
      nextRunAt: "2026-11-27T02:00:00Z",
      interval: 24,
      enabled: true,
    });
    form.set("intervalHours", "1");
    expect(parseScheduleForm(form)).toBeNull();
    form.set("intervalHours", "24");
    form.set("nextRunAt", "2026-02-30T02:00");
    expect(parseScheduleForm(form)).toBeNull();
    form.set("nextRunAt", "2026-11-27T02:00");
    form.set("scheduleId", previewAttempts[0].id);
    expect(parseScheduleForm(form)).toBeNull();
  });
  it("rejects malformed operational responses instead of showing false success", () => {
    expect(parseOverview(previewOverview)).toEqual(previewOverview);
    expect(parseAttempts({ attempts: previewAttempts })).toEqual(previewAttempts);
    expect(() => parseOverview({ ...previewOverview, counts: { sets: -1 } })).toThrow();
    expect(() =>
      parseAttempts({ attempts: [{ ...previewAttempts[0], status: "fake-success" }] }),
    ).toThrow();
    expect(() =>
      parseAttempts({ attempts: [{ ...previewAttempts[0], completed_at: "yesterday" }] }),
    ).toThrow();
  });
});
