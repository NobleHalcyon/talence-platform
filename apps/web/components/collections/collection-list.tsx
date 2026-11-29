"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import {
  Button,
  ButtonLink,
  Dialog,
  DropdownMenu,
  DropdownMenuItem,
  EmptyState,
  FormField,
  Icon,
  Panel,
  Select,
  TextInput,
  Tooltip,
  VisuallyHidden,
} from "@talence/ui";

import { createCollectionAction, setDefaultCollectionAction } from "@/features/collections/actions";
import { collectionLastUpdated, collectionValueDirection } from "@/features/collections/overview";
import type { CollectionListPage, CollectionStatusFilter } from "@/features/collections/types";

import { formatInstant, formatMoney, formatPriceProviders } from "./collection-shared";
import { CollectionLifecycleDialog } from "./lifecycle-control";
import { CollectionArtwork } from "./collection-background";
import styles from "./collections.module.css";

export function CollectionCreateForm() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" className={styles.overviewControl} onClick={() => setOpen(true)}>
        <Icon name="plus" /> Add New
      </Button>
      <Dialog title="Create collection" open={open} onOpenChange={setOpen}>
        <form className={styles.createForm} action={createCollectionAction}>
          <FormField inputId="collection-name" label="Collection name">
            <TextInput name="name" maxLength={120} required autoComplete="off" />
          </FormField>
          <FormField
            inputId="collection-description"
            label="Description"
            hint="Optional plain-text context, up to 4,000 characters."
          >
            <textarea className={styles.textarea} name="description" maxLength={4_000} rows={4} />
          </FormField>
          <FormField
            inputId="collection-cover"
            label="Cover printing ID"
            hint="Optional exact active printing UUID."
          >
            <TextInput name="coverPrintingId" inputMode="text" />
          </FormField>
          <Button type="submit">Create private collection</Button>
        </form>
      </Dialog>
    </>
  );
}

export function CollectionListToolbar({
  filter,
  canCreate,
}: {
  filter: CollectionStatusFilter;
  canCreate: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className={styles.overviewToolbar} aria-busy={pending}>
      <Select
        className={styles.overviewControl}
        aria-label="Collection status"
        value={filter}
        disabled={pending}
        onChange={(event) => {
          const value = event.target.value;
          startTransition(() => router.push(`/app/collections?status_filter=${value}`));
        }}
      >
        <option value="active">Active</option>
        <option value="archived">Archived</option>
        <option value="all">All</option>
      </Select>
      {canCreate ? <CollectionCreateForm /> : null}
    </div>
  );
}

function CollectionCardActions({ item }: { item: CollectionListPage["items"][number] }) {
  const [operation, setOperation] = useState<"archive" | "restore" | "delete" | null>(null);
  const defaultForm = useRef<HTMLFormElement>(null);
  return (
    <div className={styles.collectionMenu}>
      <DropdownMenu
        label={`Actions for ${item.name}`}
        align="end"
        icon={<Icon name="more-vertical" />}
      >
        <DropdownMenuItem
          disabled={item.isDefault || item.status !== "active"}
          onClick={() => defaultForm.current?.requestSubmit()}
        >
          Set as Default
        </DropdownMenuItem>
        {item.status === "active" ? (
          <DropdownMenuItem
            disabled={!item.permissions.canArchive}
            onClick={() => setOperation("archive")}
          >
            Archive
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            disabled={!item.permissions.canEdit}
            onClick={() => setOperation("restore")}
          >
            Restore
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          disabled={!item.permissions.canDelete}
          className={styles.deleteAction}
          onClick={() => setOperation("delete")}
        >
          Delete
        </DropdownMenuItem>
      </DropdownMenu>
      <form ref={defaultForm} action={setDefaultCollectionAction} hidden>
        <input type="hidden" name="collectionId" value={item.id} />
      </form>
      <CollectionLifecycleDialog
        collection={item}
        operation={operation ?? "archive"}
        open={operation !== null}
        onClose={() => setOperation(null)}
      />
    </div>
  );
}

function priceObservationRange(oldest: string | null, latest: string | null): string {
  if (!oldest) return "Price date unavailable";
  const end = latest && latest !== oldest ? ` to ${formatInstant(latest)}` : "";
  return `Prices observed ${formatInstant(oldest)}${end} UTC`;
}

function CollectionCard({ item }: { item: CollectionListPage["items"][number] }) {
  const nameId = useId();
  const valueId = useId();
  const priceDetailsId = useId();
  const direction = collectionValueDirection(item);
  const updatedAt = collectionLastUpdated(item);
  const comparison = item.valueYesterday;
  const trendDescription =
    direction && comparison
      ? [
          `Value ${direction} since yesterday.`,
          `Previous estimate: ${formatMoney(comparison.value.amount, comparison.value.currency)} at ${formatInstant(comparison.asOf)} UTC.`,
          comparison.oldestPriceObservedAt
            ? `Source: Scryfall. ${priceObservationRange(comparison.oldestPriceObservedAt, comparison.latestPriceObservedAt)}.`
            : /^0(?:\.0+)?$/.test(comparison.value.amount)
              ? "The collection was empty at that time."
              : "Historical price date unavailable.",
          "Includes inventory changes.",
        ].join(" ")
      : "Daily value comparison unavailable: complete current and historical prices are required.";
  const freshness = priceObservationRange(item.oldestPriceObservedAt, item.latestPriceObservedAt);
  const priceDescription = [
    item.estimatedValue ? `${formatPriceProviders(item.priceProviders)}. ${freshness}.` : "",
    item.unpricedQuantity > 0
      ? `Partial estimate: ${item.unpricedQuantity.toLocaleString("en-US")} cards unpriced.`
      : "",
    trendDescription,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <Panel
      className={`${styles.collectionCard} ${item.background.imageUrl ? styles.withArtwork : ""}`}
    >
      <CollectionArtwork background={item.background} surface="tile" />
      <Link
        className={styles.collectionCardLink}
        href={`/app/collections/${item.id}`}
        aria-labelledby={nameId}
        aria-describedby={`${valueId} ${priceDetailsId}`}
      >
        <div className={styles.collectionIdentity}>
          {item.isDefault ? (
            <span
              role="img"
              aria-label="Default collection"
              title="Default collection"
              className={styles.defaultIcon}
            >
              <Icon name="star" />
            </span>
          ) : null}
          <h2 id={nameId}>{item.name}</h2>
          <span
            role="img"
            aria-label="Private collection"
            title="Private collection"
            className={styles.privacyIcon}
          >
            <Icon name="lock" />
          </span>
        </div>
        <Tooltip content={priceDescription}>
          <span id={valueId} className={styles.collectionValue}>
            {item.totalQuantity.toLocaleString("en-US")}{" "}
            {item.totalQuantity === 1 ? "Card" : "Cards"} -{" "}
            {item.estimatedValue
              ? `${formatMoney(item.estimatedValue.amount, item.estimatedValue.currency)} ${item.unpricedQuantity > 0 ? "Partial Estimated Value" : "Estimated Value"}`
              : "Estimated Value Unavailable"}
            {direction === "up" || direction === "down" ? (
              <span
                role="img"
                aria-label={`Value ${direction} since yesterday`}
                className={direction === "up" ? styles.valueUp : styles.valueDown}
              >
                <Icon name={direction === "up" ? "caret-up" : "caret-down"} />
              </span>
            ) : null}
          </span>
        </Tooltip>
        <VisuallyHidden id={priceDetailsId}>{priceDescription}</VisuallyHidden>
        {item.description ? (
          <p className={styles.collectionDescription}>{item.description}</p>
        ) : null}
        <div className={styles.collectionFooter}>
          {item.status === "archived" ? (
            <span className={styles.archivedLabel}>Archived</span>
          ) : null}
          <span className={styles.lastUpdated}>
            Last Updated - <time dateTime={updatedAt}>{formatInstant(updatedAt)} UTC</time>
          </span>
        </div>
      </Link>
      <CollectionCardActions item={item} />
    </Panel>
  );
}

export function CollectionListView({
  page,
  filter,
}: {
  page: CollectionListPage;
  filter: CollectionStatusFilter;
}) {
  return (
    <div className={styles.sectionStack}>
      {page.items.length ? (
        <div className={styles.collectionGrid}>
          {page.items.map((item) => (
            <CollectionCard item={item} key={item.id} />
          ))}
        </div>
      ) : (
        <EmptyState
          title={filter === "archived" ? "No archived collections" : "No collections yet"}
          message={
            filter === "archived"
              ? "Archived collections remain here when you pause an inventory container."
              : "Create a private collection, then add exact printings from the catalog."
          }
          action={
            filter === "archived" ? (
              <ButtonLink href="/app/collections" variant="secondary">
                View active collections
              </ButtonLink>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
