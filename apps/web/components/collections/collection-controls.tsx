"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Button, ButtonLink, Icon, Select } from "@talence/ui";

import { ProgressiveFilterControls } from "@/components/filters/progressive-filter-controls";
import { persistCollectionViewAction } from "@/features/collections/actions";
import { collectionInventoryHref } from "@/features/collections/query";
import type { CollectionInventoryQuery } from "@/features/collections/types";

import styles from "./collections.module.css";

export function CollectionInventoryControls({
  collectionId,
  query,
  resultCount,
  selection,
  canImport = false,
}: {
  collectionId: string;
  query: CollectionInventoryQuery;
  resultCount?: number | null;
  selection?: ReactNode;
  canImport?: boolean;
}) {
  const router = useRouter();
  const action = `/app/collections/${collectionId}`;
  return (
    <div className={styles.controlStack}>
      <ProgressiveFilterControls
        action={action}
        query={query.query}
        filters={query.filters}
        scope="collection"
        preservedParameters={{
          sort: query.sort === "name" ? null : query.sort,
          view: query.view,
        }}
        resultCount={resultCount}
      />
      <div className={styles.inventoryToolbar}>
        {selection ? <div className={styles.toolbarSelection}>{selection}</div> : null}
        <div className={styles.inventoryTools}>
          <div className={styles.sortControl}>
            <label htmlFor="collection-sort">Sort</label>
            <Select
              id="collection-sort"
              name="sort"
              value={query.sort}
              onChange={(event) =>
                router.push(
                  collectionInventoryHref(collectionId, query, {
                    sort: event.currentTarget.value as CollectionInventoryQuery["sort"],
                    cursor: null,
                  }),
                  { scroll: false },
                )
              }
            >
              <option value="name">Name</option>
              <option value="quantity_desc">Quantity, high to low</option>
              <option value="value_desc">Value, high to low</option>
              <option value="updated_desc">Recently updated</option>
            </Select>
          </div>
          <div role="group" aria-label="Inventory view" className={styles.viewSelector}>
            {(["structured", "gallery"] as const).map((view) => (
              <form action={persistCollectionViewAction} key={view}>
                <input type="hidden" name="view" value={view} />
                <input
                  type="hidden"
                  name="returnTo"
                  value={collectionInventoryHref(collectionId, query, { view, cursor: null })}
                />
                <Button
                  type="submit"
                  size="small"
                  variant={query.view === view ? "primary" : "secondary"}
                  aria-pressed={query.view === view}
                  aria-label={view === "structured" ? "Structured" : "Gallery"}
                  title={view === "structured" ? "Structured" : "Gallery"}
                >
                  <Icon name={view === "structured" ? "table" : "grid"} />
                </Button>
              </form>
            ))}
          </div>
          {canImport ? (
            <ButtonLink href={`${action}/import`} variant="secondary" size="small">
              Import
            </ButtonLink>
          ) : null}
          <ButtonLink href={`${action}/export`} variant="secondary" size="small">
            Export
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
