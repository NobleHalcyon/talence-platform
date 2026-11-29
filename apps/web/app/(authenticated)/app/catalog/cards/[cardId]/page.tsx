import { notFound, redirect } from "next/navigation";
import { ButtonLink, ErrorState } from "@talence/ui";
import { PageFrame } from "@/components/shell/page-frame";
import { loadUnifiedCard } from "@/features/catalog/card-detail-data";
import { cardDetailHref } from "@/features/catalog/card-detail";
import { safeCatalogReturnPath } from "@/features/catalog/query";
import { validateUuid } from "@/lib/auth/validation";
type Query = Record<string, string | string[] | undefined>;
const first = (v: Query[string]) => (Array.isArray(v) ? v[0] : v) ?? "";
export default async function LegacyCardPage({
  params,
  searchParams = Promise.resolve({}),
}: {
  params: Promise<{ cardId: string }>;
  searchParams?: Promise<Query>;
}) {
  const [{ cardId }, query] = await Promise.all([params, searchParams]);
  if (!validateUuid(cardId).ok) notFound();
  const backHref = safeCatalogReturnPath(query.from);
  const result = await loadUnifiedCard({
    cardId,
    set: first(query.set) || undefined,
    language: first(query.lang) || undefined,
  });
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
  redirect(
    cardDetailHref(
      result.data.printing.printingId,
      backHref,
      first(query.finish) ? { finish: first(query.finish) } : {},
    ),
  );
}
