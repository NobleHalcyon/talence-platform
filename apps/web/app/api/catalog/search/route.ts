import { NextResponse } from "next/server";

import { searchCatalog } from "@/features/catalog/data";
import { parseCatalogQuery } from "@/features/catalog/query";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const parameters = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = parseCatalogQuery(parameters);
  if (parsed.notices.length) {
    return NextResponse.json({ ok: false, reason: "invalid_request" }, { status: 400, headers });
  }
  // Uses the same current-admission, quota, parser and bounded cursor path as the page.
  const result = await searchCatalog(parsed.query);
  const status = result.ok
    ? 200
    : result.reason === "rate_limited"
      ? 429
      : result.reason === "timeout"
        ? 504
        : 503;
  return NextResponse.json(result, { status, headers });
}
