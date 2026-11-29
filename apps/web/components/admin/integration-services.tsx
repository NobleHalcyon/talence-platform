"use client";
import { useEffect, useState } from "react";
import { ServiceIndicator } from "@talence/ui";
import type { LocalServiceStatus } from "../../../../scripts/lib/local-service-status.mjs";
import styles from "./integrations.module.css";

export function IntegrationServices({
  initial,
  preview = false,
}: {
  initial: LocalServiceStatus | null;
  preview?: boolean;
}) {
  const [status, setStatus] = useState(initial);
  useEffect(() => {
    if (preview) return;
    let disposed = false;
    let controller: AbortController | undefined;
    async function refresh() {
      if (document.visibilityState !== "visible" || controller) return;
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 6_000);
      try {
        const response = await fetch("/api/admin/integrations/services", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("unavailable");
        const value = await response.json();
        if (
          typeof value?.docker !== "boolean" ||
          typeof value?.supabase !== "boolean" ||
          typeof value?.worker !== "boolean" ||
          !Number.isFinite(Date.parse(value.checked_at)) ||
          Math.abs(Date.now() - Date.parse(value.checked_at)) > 30_000
        )
          throw new Error("invalid");
        if (!disposed) setStatus(value);
      } catch {
        if (!disposed) setStatus(null);
      } finally {
        window.clearTimeout(timeout);
        controller = undefined;
      }
    }
    const timer = window.setInterval(() => void refresh(), 10_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      disposed = true;
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [preview]);
  return (
    <div className={styles.serviceIndicators} aria-label="Local service statuses">
      <ServiceIndicator label="Docker" online={status?.docker ?? null} />
      <ServiceIndicator label="Supabase" online={status?.supabase ?? null} />
      <ServiceIndicator label="Integration Worker" online={status?.worker ?? null} />
    </div>
  );
}
