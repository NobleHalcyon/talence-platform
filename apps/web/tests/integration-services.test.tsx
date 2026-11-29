import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IntegrationServices } from "@/components/admin/integration-services";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("local service indicators", () => {
  it("refreshes worker presence while idle and drops stale online claims on failure", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockImplementation(async () =>
      Response.json({
        checked_at: new Date().toISOString(),
        docker: true,
        supabase: true,
        worker: true,
      }),
    );
    vi.stubGlobal("fetch", fetcher);
    render(
      <IntegrationServices
        initial={{
          checked_at: new Date().toISOString(),
          docker: true,
          supabase: true,
          worker: false,
        }}
      />,
    );
    expect(screen.getByRole("status", { name: "Integration Worker: Offline" })).toBeVisible();
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(screen.getByRole("status", { name: "Integration Worker: Online" })).toBeVisible();
    fetcher.mockRejectedValue(new Error("unavailable"));
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(
      screen.getByRole("status", { name: "Integration Worker: Status unavailable" }),
    ).toBeVisible();
    expect(screen.queryByRole("status", { name: "Docker: Online" })).toBeNull();
  });

  it("keeps fixture previews isolated from local services", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    render(
      <IntegrationServices
        initial={{
          checked_at: new Date().toISOString(),
          docker: false,
          supabase: false,
          worker: false,
        }}
        preview
      />,
    );
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(fetcher).not.toHaveBeenCalled();
    expect(screen.getAllByRole("status")).toHaveLength(3);
  });
});
