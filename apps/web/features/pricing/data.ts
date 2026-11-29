import "server-only";
import { randomUUID } from "node:crypto";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAppContextState } from "@/lib/auth/app-context";
import { writeSecurityLog } from "@/lib/observability/security-log";
import { parseHistoricalPrices, type HistoricalPrice, type PriceHistoryFilters } from "./history";

export async function loadPriceHistory(
  printingId: string,
  filters: PriceHistoryFilters,
): Promise<{ ok: true; data: HistoricalPrice[] } | { ok: false; requestId: string }> {
  const requestId = randomUUID();
  try {
    const state = await getAppContextState();
    if (
      state.status === "unconfigured" &&
      process.env.NODE_ENV !== "production" &&
      process.env.TALENCE_ENABLE_STATIC_APP_PREVIEW === "true"
    ) {
      const rows: HistoricalPrice[] = [
        {
          id: "3",
          feed: "tcgcsv",
          market: "tcgplayer",
          price_kind: "market",
          currency: "USD",
          finish: "nonfoil",
          amount: "1.2300",
          observed_at: "2026-11-25T20:06:00Z",
          date_only: false,
          ingested_at: "2026-11-26T00:00:00Z",
          stale_after: "2026-11-27T08:06:00Z",
        },
        {
          id: "2",
          feed: "mtgjson",
          market: "cardkingdom",
          price_kind: "retail",
          currency: "USD",
          finish: "nonfoil",
          amount: "1.9900",
          observed_at: "2026-11-25T00:00:00Z",
          date_only: true,
          ingested_at: "2026-11-26T00:00:00Z",
          stale_after: "2026-11-26T12:00:00Z",
        },
        {
          id: "1",
          feed: "mtgjson",
          market: "cardkingdom",
          price_kind: "buylist",
          currency: "USD",
          finish: "nonfoil",
          amount: "0.5000",
          observed_at: "2026-11-24T00:00:00Z",
          date_only: true,
          ingested_at: "2026-11-26T00:00:00Z",
          stale_after: "2026-11-25T12:00:00Z",
        },
      ];
      return {
        ok: true,
        data: rows.filter(
          (r) =>
            (!filters.feed || r.feed === filters.feed) &&
            (!filters.market || r.market === filters.market) &&
            (!filters.currency || r.currency === filters.currency) &&
            (!filters.finish || r.finish === filters.finish) &&
            (!filters.kind || r.price_kind === filters.kind) &&
            (!filters.from || r.observed_at.slice(0, 10) >= filters.from) &&
            (!filters.before || Number(r.id) < Number(filters.before)),
        ),
      };
    }
    if (state.status !== "ready") throw new Error("denied");
    const client = await createServerSupabaseClient();
    if (!client) throw new Error("unconfigured");
    const result = await client.rpc("catalog_price_history", {
      p_printing_id: printingId,
      p_limit: 50,
      ...(filters.feed ? { p_feed: filters.feed } : {}),
      ...(filters.currency ? { p_currency: filters.currency } : {}),
      ...(filters.finish ? { p_finish: filters.finish } : {}),
      ...(filters.market ? { p_market: filters.market } : {}),
      ...(filters.kind ? { p_price_kind: filters.kind } : {}),
      ...(filters.from ? { p_from: `${filters.from}T00:00:00Z` } : {}),
      ...(filters.before ? { p_before: Number(filters.before) } : {}),
    });
    if (result.error) throw result.error;
    return { ok: true, data: parseHistoricalPrices(result.data) };
  } catch {
    writeSecurityLog("warn", "pricing.history_read_failed", {
      code: "read_failed",
      request_id: requestId,
    });
    return { ok: false, requestId };
  }
}
