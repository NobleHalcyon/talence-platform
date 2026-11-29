import { getAppContextState } from "@/lib/auth/app-context";
import {
  loadLocalServiceStatus,
  localServiceChecksEnabled,
} from "@/features/integrations/services";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (!localServiceChecksEnabled()) return new Response(null, { status: 404, headers });
  try {
    const state = await getAppContextState();
    if (state.status !== "ready" || !state.context.isPlatformAdmin)
      return new Response(null, { status: 403, headers });
    return Response.json(await loadLocalServiceStatus(), { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
