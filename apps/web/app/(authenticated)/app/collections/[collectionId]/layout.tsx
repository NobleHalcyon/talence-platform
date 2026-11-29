import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { CollectionBackgroundSurface } from "@/components/collections/collection-background";
import { loadCollectionDetail } from "@/features/collections/data";
import { validateUuid } from "@/lib/auth/validation";

export default async function CollectionLayout({
  params,
  children,
}: {
  params: Promise<{ collectionId: string }>;
  children: ReactNode;
}) {
  const { collectionId } = await params;
  if (!validateUuid(collectionId).ok) notFound();
  const detail = await loadCollectionDetail(collectionId);
  return detail.ok ? (
    <CollectionBackgroundSurface background={detail.data.background}>
      {children}
    </CollectionBackgroundSurface>
  ) : (
    children
  );
}
