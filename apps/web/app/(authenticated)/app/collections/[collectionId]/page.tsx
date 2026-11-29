import { notFound } from "next/navigation";

import { ButtonLink, InlineAlert } from "@talence/ui";

import {
  CollectionDates,
  CollectionHeaderActions,
} from "@/components/collections/collection-detail-header";
import {
  CollectionReadErrorState,
  CollectionStatusNotice,
  PreviewBadge,
} from "@/components/collections/collection-shared";
import { InventoryBrowser } from "@/components/collections/inventory-browser";
import { CollectionSettings } from "@/components/collections/collection-settings";
import { PageFrame } from "@/components/shell/page-frame";
import {
  loadCollectionDetail,
  loadCollectionInventoryPage,
  loadCollectionList,
  loadCollectionViewPreference,
} from "@/features/collections/data";
import {
  collectionInventoryHref,
  parseCollectionInventoryQuery,
} from "@/features/collections/query";
import { validateUuid } from "@/lib/auth/validation";

export const metadata = {
  title: "Collection",
};

export default async function CollectionPage({
  params,
  searchParams = Promise.resolve({}),
}: {
  params: Promise<{ collectionId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ collectionId }, parameters, preferredView] = await Promise.all([
    params,
    searchParams,
    loadCollectionViewPreference(),
  ]);
  const validated = validateUuid(collectionId);
  if (!validated.ok) notFound();
  const parsed = parseCollectionInventoryQuery(parameters, preferredView);
  const [inventory, detail, collections] = await Promise.all([
    loadCollectionInventoryPage(validated.value, parsed.query),
    loadCollectionDetail(validated.value),
    loadCollectionList(false),
  ]);
  if (
    (!inventory.ok && inventory.reason === "not_found") ||
    (!detail.ok && detail.reason === "not_found")
  ) {
    notFound();
  }
  const title = detail.ok ? detail.data.collection.name : "Collection";
  const returnTo = collectionInventoryHref(validated.value, parsed.query);
  const failure = !detail.ok ? detail : !inventory.ok ? inventory : null;

  return (
    <PageFrame
      title={title}
      fullWidth
      titleAction={detail.ok ? <CollectionSettings detail={detail.data} /> : undefined}
      titleMeta={detail.ok ? <CollectionDates detail={detail.data} /> : undefined}
      action={detail.ok ? <CollectionHeaderActions detail={detail.data} /> : undefined}
    >
      <CollectionStatusNotice status={parameters.status} requestId={parameters.request_id} />
      {inventory.ok && detail.ok ? (
        <div>
          {inventory.preview ? <PreviewBadge /> : null}
          {parsed.notices.map((notice) => (
            <InlineAlert title="Filter adjusted" tone="warning" key={notice}>
              {notice}
            </InlineAlert>
          ))}
          <InventoryBrowser
            key={validated.value}
            items={inventory.data.balances}
            query={parsed.query}
            resultCount={inventory.data.totalCount}
            view={parsed.query.view === "gallery" ? "gallery" : "structured"}
            collections={collections.ok ? collections.data.items : []}
            collectionId={validated.value}
            returnTo={returnTo}
            occurredAt={new Date().toISOString()}
            canMutate={
              detail.data.collection.status === "active" && detail.data.permissions.canEdit
            }
          />
          {inventory.data.nextCursor ? (
            <ButtonLink
              href={collectionInventoryHref(validated.value, parsed.query, {
                cursor: inventory.data.nextCursor,
              })}
              variant="secondary"
            >
              Load more inventory
            </ButtonLink>
          ) : null}
        </div>
      ) : failure ? (
        <CollectionReadErrorState
          reason={failure.reason}
          requestId={failure.requestId}
          subject="collection inventory"
          genericTitle="Collection inventory could not be loaded"
          retryHref={`/app/collections/${validated.value}`}
        />
      ) : null}
    </PageFrame>
  );
}
