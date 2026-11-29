import { notFound } from "next/navigation";
import { ButtonLink, ErrorState } from "@talence/ui";
import { PageFrame } from "@/components/shell/page-frame";
import { PriceHistory } from "@/components/catalog/price-history";
import { loadCatalogPrinting } from "@/features/catalog/data";
import { loadPriceHistory } from "@/features/pricing/data";
import { parsePriceHistoryFilters } from "@/features/pricing/history";
import { validateUuid } from "@/lib/auth/validation";

export const metadata = { title: "Prices & history" };
export default async function PriceHistoryPage({
  params,
  searchParams = Promise.resolve({}),
}: {
  params: Promise<{ printingId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ printingId }, query] = await Promise.all([params, searchParams]);
  if (!validateUuid(printingId).ok) notFound();
  const filters = parsePriceHistoryFilters(query);
  const [printing, prices] = await Promise.all([
    loadCatalogPrinting(printingId),
    loadPriceHistory(printingId, filters),
  ]);
  if (printing.ok && !printing.data) notFound();
  return (
    <PageFrame
      title={
        printing.ok && printing.data
          ? `${printing.data.printing.name} — Prices & history`
          : "Prices & history"
      }
      action={
        <ButtonLink variant="secondary" href={`/app/catalog/printings/${printingId}`}>
          Back to card
        </ButtonLink>
      }
    >
      {prices.ok ? (
        <PriceHistory printingId={printingId} rows={prices.data} filters={filters} />
      ) : (
        <ErrorState title="Price history unavailable" message={`Request ID: ${prices.requestId}`} />
      )}
    </PageFrame>
  );
}
