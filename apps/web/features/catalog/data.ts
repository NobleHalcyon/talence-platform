import "server-only";

import { randomUUID } from "node:crypto";

import { getAppContextState } from "@/lib/auth/app-context";
import { DATABASE_FUNCTIONS, DATABASE_TABLES } from "@/lib/database/contracts";
import { writeSecurityLog } from "@/lib/observability/security-log";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

import { catalogSyncEnabled, staticCatalogPreviewEnabled } from "./config";
import { catalogSearchCache } from "./cache";
import { catalogPricePair } from "./prices";
import {
  parseAdminCatalogStatus,
  parseCatalogCardDetail,
  parseCatalogPrintingDetail,
  parseCatalogSearchResult,
  parseCatalogSetDetail,
  parseCatalogStatus,
} from "./parse";
import {
  previewCatalogCardDetail,
  previewCatalogPrintingDetail,
  previewCatalogSearch,
  previewCatalogSetDetail,
  previewCatalogStatus,
} from "./preview";
import {
  type AdminCatalogStatus,
  type CatalogCardDetail,
  type CatalogLoadFailureReason,
  type CatalogLoadResult,
  type CatalogPrintingDetail,
  type CatalogRpcClient,
  type CatalogRpcError,
  type CatalogSearchQuery,
  type CatalogSearchResult,
  type CatalogSetDetail,
  type CatalogStatus,
  type CatalogView,
} from "./types";

type Parser<T> = (value: unknown) => T | null;

function asCatalogRpcClient(client: unknown): CatalogRpcClient {
  return client as CatalogRpcClient;
}

function warnCatalogFailure(code: string, requestId: string, durationMs?: number): void {
  writeSecurityLog("warn", "catalog.read.failed", {
    code,
    duration_ms: durationMs,
    request_id: requestId,
  });
}

function catalogRpcFailureReason(error: CatalogRpcError): CatalogLoadFailureReason {
  const source = [error.code, error.message, error.details, error.hint]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (
    error.code === "57014" ||
    source.includes("statement timeout") ||
    source.includes("timed out")
  ) {
    return "timeout";
  }
  if (source.includes("quota_exceeded") || error.status === 429) {
    return "rate_limited";
  }
  if (
    error.status === 502 ||
    error.status === 503 ||
    error.status === 504 ||
    /^08/.test(error.code ?? "") ||
    ["57P01", "57P02", "57P03", "PGRST000", "PGRST001", "PGRST002"].includes(error.code ?? "") ||
    source.includes("connection refused") ||
    source.includes("fetch failed")
  ) {
    return "service_unavailable";
  }
  return "request_failed";
}

async function rpcLoad<T>(
  client: CatalogRpcClient,
  functionName: string,
  args: Record<string, unknown>,
  parser: Parser<T>,
  nullable = false,
): Promise<CatalogLoadResult<T | null>> {
  const requestId = randomUUID();
  const startedAt = Date.now();
  try {
    const result = await client.rpc(functionName, args);
    if (result.error) {
      const reason = catalogRpcFailureReason(result.error);
      warnCatalogFailure(result.error.code ?? `rpc_${reason}`, requestId, Date.now() - startedAt);
      return { ok: false, reason, requestId };
    }
    if (result.data === null && nullable) {
      return { ok: true, data: null, preview: false };
    }

    const parsed = parser(result.data);
    if (!parsed) {
      warnCatalogFailure("invalid_response", requestId, Date.now() - startedAt);
      return { ok: false, reason: "invalid_response", requestId };
    }
    return { ok: true, data: parsed, preview: false };
  } catch (error) {
    const reason = catalogRpcFailureReason(
      typeof error === "object" && error !== null ? (error as CatalogRpcError) : {},
    );
    const normalizedReason = reason === "request_failed" ? "service_unavailable" : reason;
    warnCatalogFailure("rpc_unavailable", requestId, Date.now() - startedAt);
    return { ok: false, reason: normalizedReason, requestId };
  }
}

function configurationFailure<T>(): CatalogLoadResult<T> {
  return {
    ok: false,
    reason: "configuration_required",
    requestId: randomUUID(),
  };
}

async function catalogServerClient(): Promise<
  { ok: true; client: CatalogRpcClient | null } | { ok: false; requestId: string }
> {
  const requestId = randomUUID();
  try {
    const client = await createServerSupabaseClient();
    return {
      ok: true,
      client: client ? asCatalogRpcClient(client) : null,
    };
  } catch {
    warnCatalogFailure("client_unavailable", requestId);
    return { ok: false, requestId };
  }
}

function nullable(value: string): string | null {
  return value || null;
}

export function catalogSearchRpcArgs(query: CatalogSearchQuery): Record<string, unknown> {
  return {
    p_query: nullable(query.query),
    p_filters: query.filters,
    p_game_code: "mtg",
    p_include_digital: query.includeDigital,
    p_include_nondefault: query.includeNondefault,
    p_return_all_variants: query.returnAllVariants,
    p_sort: `${query.sort}_${query.sortDirection}`,
    p_after: query.cursor,
    p_limit: query.pageSize,
  };
}

export async function searchCatalogWithClient(
  client: CatalogRpcClient,
  query: CatalogSearchQuery,
): Promise<CatalogLoadResult<CatalogSearchResult>> {
  return rpcLoad(
    client,
    DATABASE_FUNCTIONS.catalogFilterSearch,
    catalogSearchRpcArgs(query),
    parseCatalogSearchResult,
  ) as Promise<CatalogLoadResult<CatalogSearchResult>>;
}

export async function searchCatalog(
  query: CatalogSearchQuery,
): Promise<CatalogLoadResult<CatalogSearchResult>> {
  const clientState = await catalogServerClient();
  if (!clientState.ok) {
    return { ok: false, reason: "service_unavailable", requestId: clientState.requestId };
  }
  if (!clientState.client) {
    return staticCatalogPreviewEnabled()
      ? { ok: true, data: previewCatalogSearch(query), preview: true }
      : configurationFailure();
  }
  const requestId = randomUUID();
  let workspaceId: string;
  let userId: string;
  try {
    const context = await getAppContextState();
    if (context.status !== "ready") {
      return { ok: false, reason: "request_failed", requestId };
    }
    workspaceId = context.context.workspace.id;
    userId = context.context.userId;
  } catch {
    warnCatalogFailure("quota_context_unavailable", requestId);
    return { ok: false, reason: "request_failed", requestId };
  }
  const cacheKey = `${userId}:${JSON.stringify(catalogSearchRpcArgs(query))}`;
  const cached = catalogSearchCache.get(cacheKey);
  if (cached) {
    return { ok: true, data: cached, preview: false };
  }
  try {
    const reservation = await clientState.client.rpc(
      DATABASE_FUNCTIONS.consumeApplicationFeatureQuota,
      {
        p_feature_key: "catalog_search",
        p_workspace_id: workspaceId,
        p_units: query.pageSize,
        p_correlation_id: requestId,
      },
    );
    if (reservation.error) {
      const source =
        `${reservation.error.code ?? ""} ${reservation.error.message ?? ""}`.toLowerCase();
      warnCatalogFailure(
        source.includes("quota_exceeded")
          ? "catalog_search_rate_limited"
          : source.includes("feature_disabled")
            ? "catalog_search_disabled"
            : "catalog_search_quota_unavailable",
        requestId,
      );
      return {
        ok: false,
        reason: source.includes("quota_exceeded") ? "rate_limited" : "service_unavailable",
        requestId,
      };
    }
  } catch {
    warnCatalogFailure("catalog_search_quota_unavailable", requestId);
    return { ok: false, reason: "service_unavailable", requestId };
  }
  const search = await searchCatalogWithClient(clientState.client, query);
  if (!search.ok) return search;

  const data = {
    ...search.data,
    items: search.data.items.map((item) => ({
      ...item,
      displayPrices: catalogPricePair(item.prices, search.data.currency),
    })),
  };
  catalogSearchCache.set(cacheKey, data);
  return { ok: true, data, preview: false };
}

export async function loadCatalogCardWithClient(
  client: CatalogRpcClient,
  cardId: string,
): Promise<CatalogLoadResult<CatalogCardDetail | null>> {
  return rpcLoad(
    client,
    DATABASE_FUNCTIONS.catalogCardDetail,
    { p_card_id: cardId },
    parseCatalogCardDetail,
    true,
  );
}

export async function loadCatalogCard(
  cardId: string,
): Promise<CatalogLoadResult<CatalogCardDetail | null>> {
  const clientState = await catalogServerClient();
  if (!clientState.ok) {
    return { ok: false, reason: "service_unavailable", requestId: clientState.requestId };
  }
  if (!clientState.client) {
    return staticCatalogPreviewEnabled()
      ? { ok: true, data: previewCatalogCardDetail(cardId), preview: true }
      : configurationFailure();
  }
  return loadCatalogCardWithClient(clientState.client, cardId);
}

export async function loadCatalogPrintingWithClient(
  client: CatalogRpcClient,
  printingId: string,
): Promise<CatalogLoadResult<CatalogPrintingDetail | null>> {
  return rpcLoad(
    client,
    DATABASE_FUNCTIONS.catalogPrintingDetail,
    { p_printing_id: printingId },
    parseCatalogPrintingDetail,
    true,
  );
}

export async function loadCatalogPrinting(
  printingId: string,
): Promise<CatalogLoadResult<CatalogPrintingDetail | null>> {
  const clientState = await catalogServerClient();
  if (!clientState.ok) {
    return { ok: false, reason: "service_unavailable", requestId: clientState.requestId };
  }
  if (!clientState.client) {
    return staticCatalogPreviewEnabled()
      ? { ok: true, data: previewCatalogPrintingDetail(printingId), preview: true }
      : configurationFailure();
  }
  return loadCatalogPrintingWithClient(clientState.client, printingId);
}

export async function loadCatalogSetWithClient(
  client: CatalogRpcClient,
  setCode: string,
): Promise<CatalogLoadResult<CatalogSetDetail | null>> {
  return rpcLoad(
    client,
    DATABASE_FUNCTIONS.catalogSetDetail,
    { p_set_code: setCode },
    parseCatalogSetDetail,
    true,
  );
}

export async function loadCatalogSet(
  setCode: string,
): Promise<CatalogLoadResult<CatalogSetDetail | null>> {
  const clientState = await catalogServerClient();
  if (!clientState.ok) {
    return { ok: false, reason: "service_unavailable", requestId: clientState.requestId };
  }
  if (!clientState.client) {
    return staticCatalogPreviewEnabled()
      ? { ok: true, data: previewCatalogSetDetail(setCode), preview: true }
      : configurationFailure();
  }
  return loadCatalogSetWithClient(clientState.client, setCode);
}

export async function loadCatalogStatusWithClient(
  client: CatalogRpcClient,
): Promise<CatalogLoadResult<CatalogStatus>> {
  return rpcLoad(client, DATABASE_FUNCTIONS.catalogStatus, {}, parseCatalogStatus) as Promise<
    CatalogLoadResult<CatalogStatus>
  >;
}

export async function loadCatalogStatus(): Promise<CatalogLoadResult<CatalogStatus>> {
  const clientState = await catalogServerClient();
  if (!clientState.ok) {
    return { ok: false, reason: "service_unavailable", requestId: clientState.requestId };
  }
  if (!clientState.client) {
    return staticCatalogPreviewEnabled()
      ? { ok: true, data: previewCatalogStatus(), preview: true }
      : configurationFailure();
  }
  return loadCatalogStatusWithClient(clientState.client);
}

export async function loadAdminCatalogStatusWithClient(
  client: CatalogRpcClient,
  actorUserId: string,
): Promise<CatalogLoadResult<AdminCatalogStatus>> {
  const result = (await rpcLoad(
    client,
    DATABASE_FUNCTIONS.adminCatalogStatus,
    { p_actor_user_id: actorUserId },
    parseAdminCatalogStatus,
  )) as CatalogLoadResult<AdminCatalogStatus>;

  return result.ok
    ? {
        ...result,
        data: {
          ...result.data,
          syncEnabled: catalogSyncEnabled() && result.data.syncEnabled,
        },
      }
    : result;
}

export async function loadAdminCatalogStatus(
  actorUserId: string,
): Promise<CatalogLoadResult<AdminCatalogStatus>> {
  try {
    const client = createAdminSupabaseClient();
    return loadAdminCatalogStatusWithClient(asCatalogRpcClient(client), actorUserId);
  } catch {
    return configurationFailure();
  }
}

export async function loadCatalogViewPreference(): Promise<CatalogView> {
  const client = await createServerSupabaseClient();
  if (!client) {
    return "grid";
  }

  try {
    const result = await client
      .from(DATABASE_TABLES.userPreferences)
      .select("catalog_view")
      .maybeSingle();
    return !result.error && result.data?.catalog_view === "table" ? "table" : "grid";
  } catch {
    return "grid";
  }
}
