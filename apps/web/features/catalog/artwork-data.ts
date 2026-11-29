import "server-only";
import { randomUUID } from "node:crypto";
import { getAppContextState } from "@/lib/auth/app-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DATABASE_FUNCTIONS } from "@/lib/database/contracts";
import { writeSecurityLog } from "@/lib/observability/security-log";
import { staticCatalogPreviewEnabled } from "./config";
import { previewCatalogArtwork } from "./preview";
import {
  ARTWORK_PAGE_SIZE,
  parseCatalogArtworkResult,
  type CatalogArtworkResult,
} from "./artwork-model";
import type { CatalogRpcClient } from "./types";

type ArtworkLoadResult =
  | { ok: true; data: CatalogArtworkResult }
  | { ok: false; reason: "access_denied" | "rate_limited" | "unavailable" };

export async function searchCatalogArtwork(
  query: string,
  offset: number,
): Promise<ArtworkLoadResult> {
  const requestId = randomUUID();
  try {
    const state = await getAppContextState();
    if (state.status === "unconfigured" && staticCatalogPreviewEnabled())
      return { ok: true, data: previewCatalogArtwork(query, offset) };
    if (state.status !== "ready") return { ok: false, reason: "access_denied" };
    const client = (await createServerSupabaseClient()) as unknown as CatalogRpcClient | null;
    if (!client) return { ok: false, reason: "unavailable" };
    const quota = await client.rpc(DATABASE_FUNCTIONS.consumeApplicationFeatureQuota, {
      p_feature_key: "catalog_search",
      p_workspace_id: state.context.workspace.id,
      p_units: ARTWORK_PAGE_SIZE,
      p_correlation_id: requestId,
    });
    if (quota.error)
      return {
        ok: false,
        reason: quota.error.message?.includes("quota_exceeded") ? "rate_limited" : "unavailable",
      };
    const result = await client.rpc(DATABASE_FUNCTIONS.catalogArtworkSearch, {
      p_query: query,
      p_offset: offset,
      p_limit: ARTWORK_PAGE_SIZE,
    });
    const data = !result.error && parseCatalogArtworkResult(result.data);
    if (data) return { ok: true, data };
    writeSecurityLog("warn", "catalog.artwork.failed", {
      code: "artwork_read_failed",
      request_id: requestId,
    });
    return { ok: false, reason: result.error?.code === "42501" ? "access_denied" : "unavailable" };
  } catch {
    writeSecurityLog("warn", "catalog.artwork.failed", {
      code: "artwork_unavailable",
      request_id: requestId,
    });
    return { ok: false, reason: "unavailable" };
  }
}
