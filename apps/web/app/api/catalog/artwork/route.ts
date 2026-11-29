import { NextResponse } from "next/server";
import { searchCatalogArtwork } from "@/features/catalog/artwork-data";
import { normalizeArtworkQuery } from "@/features/catalog/artwork-model";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const parameters = new URL(request.url).searchParams;
  const query = (parameters.get("q") ?? "").trim();
  const rawOffset = parameters.get("offset") ?? "0";
  if (
    query.length > 120 ||
    normalizeArtworkQuery(query).length < 2 ||
    !/^\d{1,3}$/.test(rawOffset) ||
    Number(rawOffset) > 480
  ) {
    return NextResponse.json({ ok: false, reason: "invalid_request" }, { status: 400, headers });
  }
  const result = await searchCatalogArtwork(query, Number(rawOffset));
  const status = result.ok
    ? 200
    : result.reason === "access_denied"
      ? 403
      : result.reason === "rate_limited"
        ? 429
        : 503;
  return NextResponse.json(result, { status, headers });
}
