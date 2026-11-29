import "server-only";
import { randomUUID } from "node:crypto";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAppContextState } from "@/lib/auth/app-context";
import { writeSecurityLog } from "@/lib/observability/security-log";
import { staticCatalogPreviewEnabled } from "./config";
import {
  previewUnifiedCard,
  previewCardMarkets,
  previewAllCardPrices,
} from "./card-detail-preview";
import {
  parseUnifiedCardDetail,
  parseCardMarketData,
  parseCardPriceRows,
  type CardFinish,
} from "./card-detail";

async function read<T>(
  name: string,
  args: Record<string, unknown>,
  parse: (raw: unknown) => T,
  preview: () => T,
): Promise<{ ok: true; data: T } | { ok: false; requestId: string }> {
  const requestId = randomUUID();
  try {
    const state = await getAppContextState();
    if (state.status === "unconfigured" && staticCatalogPreviewEnabled())
      return { ok: true, data: preview() };
    if (state.status !== "ready") throw new Error("denied");
    const client = await createServerSupabaseClient();
    if (!client) throw new Error("unconfigured");
    const { data, error } = await client.rpc(name as "catalog_unified_detail", args);
    if (error) throw error;
    return { ok: true, data: parse(data) };
  } catch {
    writeSecurityLog("warn", "catalog.detail_failed", {
      request_id: requestId,
      code: "read_failed",
    });
    return { ok: false, requestId };
  }
}
export function loadUnifiedCard(input: {
  printingId?: string;
  cardId?: string;
  set?: string;
  language?: string;
}) {
  return read(
    "catalog_unified_detail",
    {
      ...(input.printingId ? { p_printing_id: input.printingId } : {}),
      ...(input.cardId ? { p_card_id: input.cardId } : {}),
      ...(input.set ? { p_set_code: input.set } : {}),
      ...(input.language ? { p_language: input.language } : {}),
    },
    parseUnifiedCardDetail,
    () => previewUnifiedCard(input),
  );
}
export function loadCardMarkets(id: string, finish: CardFinish, days: number) {
  return read(
    "catalog_card_market_data",
    { p_printing_id: id, p_finish: finish, p_days: days },
    parseCardMarketData,
    () => previewCardMarkets(id, finish),
  );
}
export function loadAllCardPrices(id: string, offset: number) {
  return read(
    "catalog_card_all_prices",
    { p_printing_id: id, p_offset: offset, p_limit: 50 },
    parseCardPriceRows,
    () => previewAllCardPrices(id).slice(offset, offset + 51),
  );
}
