import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { ButtonLink, ErrorState } from "@talence/ui";
import { PageFrame } from "@/components/shell/page-frame";
import { UnifiedCardView } from "@/components/catalog/unified-card";
import {
  loadUnifiedCard,
  loadCardMarkets,
  loadAllCardPrices,
} from "@/features/catalog/card-detail-data";
import type { CardFinish } from "@/features/catalog/card-detail";
import { safeCatalogReturnPath } from "@/features/catalog/query";
import { validateUuid } from "@/lib/auth/validation";
export const metadata = { title: "Card" };
type Query = Record<string, string | string[] | undefined>;
const first = (v: Query[string]) => (Array.isArray(v) ? v[0] : v) ?? "";
export default async function CardPage({
  params,
  searchParams = Promise.resolve({}),
}: {
  params: Promise<{ printingId: string }>;
  searchParams?: Promise<Query>;
}) {
  const [{ printingId }, query] = await Promise.all([params, searchParams]);
  if (!validateUuid(printingId).ok) notFound();
  const backHref = safeCatalogReturnPath(query.from),
    result = await loadUnifiedCard({ printingId });
  if (!result.ok)
    return (
      <PageFrame title="Card">
        <ErrorState
          title="Card details are unavailable"
          message={`Request ID: ${result.requestId}`}
          action={<ButtonLink href={backHref}>Back to catalog</ButtonLink>}
        />
      </PageFrame>
    );
  if (!result.data) notFound();
  const available = result.data.printing.finishes;
  const finish = (
    available.includes(first(query.finish))
      ? first(query.finish)
      : available.includes("nonfoil")
        ? "nonfoil"
        : (available[0] ?? "nonfoil")
  ) as CardFinish;
  const days = [30, 90, 365].includes(Number(first(query.days))) ? Number(first(query.days)) : 90;
  const page = Number(first(query.pricesPage));
  const offset = Number.isInteger(page) && page >= 1 && page <= 2001 ? (page - 1) * 50 : 0;
  const [market, prices] = await Promise.all([
    loadCardMarkets(printingId, finish, days),
    loadAllCardPrices(printingId, offset),
  ]);
  return (
    <UnifiedCardView
      key={printingId}
      detail={result.data}
      market={market.ok ? market.data : null}
      priceRows={prices.ok ? prices.data : []}
      marketError={!market.ok}
      pricesError={!prices.ok}
      backHref={backHref}
      finish={finish}
      days={days}
      offset={offset}
      attemptId={randomUUID()}
      occurredAt={new Date().toISOString()}
    />
  );
}
