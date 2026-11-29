import type { Database } from "@/lib/supabase/database.types";

export const DATASETS = {
  all_cards: {
    provider: "Scryfall",
    label: "Full catalog + prices",
    endpoint: "/bulk-data → all_cards",
    schedulable: true,
    minimumHours: 12,
  },
  sets: {
    provider: "Scryfall",
    label: "Set metadata",
    endpoint: "/sets",
    schedulable: true,
    minimumHours: 12,
  },
  mtgjson_prices: {
    provider: "MTGJSON",
    label: "Daily prices",
    endpoint: "AllPricesToday",
    schedulable: true,
    minimumHours: 24,
  },
  mtgjson_history: {
    provider: "MTGJSON",
    label: "90-day price history",
    endpoint: "AllPrices · 90 days",
    schedulable: false,
    minimumHours: 24,
  },
  tcgcsv_prices: {
    provider: "TCGCSV",
    label: "TCGplayer prices",
    endpoint: "/tcgplayer/1/{group}/prices",
    schedulable: true,
    minimumHours: 24,
  },
} as const;
export type Dataset = keyof typeof DATASETS;
export type AttemptStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";
export type Schedule = Database["public"]["Tables"]["integration_schedules"]["Row"];
export interface IntegrationStatus {
  dataset: Dataset;
  last_updated: string | null;
  last_attempt: string | null;
  next_sync: string | null;
  status: AttemptStatus | null;
}
export interface IntegrationOverview {
  counts: Record<"sets" | "cards" | "printings" | "faces" | "prices", number>;
  sync_enabled: boolean;
  integrations: IntegrationStatus[];
}
export interface IntegrationAttempt {
  id: string;
  dataset: Dataset;
  status: AttemptStatus;
  trigger: string;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  records_seen: number;
  records_written: number;
  records_rejected: number;
  error_code: string | null;
  error_summary: string | null;
  unchanged: boolean;
  worker_version: string | null;
  catalog_version: string | null;
}
export type LoadResult<T> = { ok: true; data: T } | { ok: false; requestId: string };
export type SearchParams = Record<string, string | string[] | undefined>;
export type LogFilters = {
  dataset: string;
  status: string;
  trigger: string;
  from: string;
  to: string;
  before: string;
};
