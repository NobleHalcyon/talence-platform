"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { getPriceState } from "@talence/domain";

import {
  Badge,
  Button,
  CardImage,
  Checkbox,
  ConfirmDialog,
  DataTable,
  EmptyState,
  QuantityStepper,
  Select,
  TextInput,
  Tooltip,
} from "@talence/ui";

import {
  saveInventoryQuantityAction,
  bulkInventoryAction,
  type InventoryLineInput,
  type TransferLineInput,
} from "@/features/collections/actions";
import { useOptionalWorkspaceContext } from "@/components/workspace/workspace-context";
import type {
  CollectionListItem,
  CollectionView,
  CollectionInventoryQuery,
  InventoryBalanceItem,
} from "@/features/collections/types";
import { bulkAttemptIdempotencyKey } from "@/features/collections/idempotency";
import { InventoryAutosave } from "@/features/collections/inventory-autosave";
import { CollectionInventoryControls } from "./collection-controls";
import {
  balanceSelectionKey,
  collectionMoveDestinations,
  type CollectionMoveDestination,
} from "@/features/collections/view-model";

import { formatInstant, formatMoney, label } from "./collection-shared";
import styles from "./collections.module.css";

function QuantityEditor({
  item,
  canMutate,
  autosave,
  vertical = false,
}: {
  item: InventoryBalanceItem;
  canMutate: boolean;
  autosave: InventoryAutosave;
  vertical?: boolean;
}) {
  const key = balanceSelectionKey(item);
  const state = autosave.getSnapshot().get(key);
  if (!canMutate) return <span>{item.quantity.toLocaleString("en-US")}</span>;
  return (
    <div className={styles.quantityEditor}>
      <QuantityStepper
        value={state?.quantity ?? item.quantity}
        onChange={(quantity) => autosave.setQuantity(key, quantity)}
        min={0}
        max={10_000}
        label={`${item.printing.name} quantity`}
        orientation={vertical ? "vertical" : "horizontal"}
        disabled={Boolean(state?.error)}
      />
    </div>
  );
}

function QuantityFeedback({
  item,
  autosave,
}: {
  item: InventoryBalanceItem;
  autosave: InventoryAutosave;
}) {
  const key = balanceSelectionKey(item);
  const state = autosave.getSnapshot().get(key);
  const pending = [...autosave.getSnapshot().values()].some(
    (value) => value.status === "saving" || value.status === "removing",
  );
  return (
    <div className={styles.quantityFeedback}>
      <span
        role="status"
        className={state?.status === "saved" ? styles.screenReaderOnly : undefined}
      >
        {state?.status === "error"
          ? state.error?.message
          : state?.status === "removing"
            ? "Removing in 3 seconds..."
            : state?.status === "saving"
              ? "Saving..."
              : ""}
      </span>
      {state?.error ? (
        state.error.retryable ? (
          <Button size="small" variant="secondary" onClick={() => autosave.retry(key)}>
            Retry
          </Button>
        ) : (
          <Button
            size="small"
            variant="secondary"
            disabled={pending}
            onClick={() => window.location.reload()}
          >
            Reload collection
          </Button>
        )
      ) : null}
    </div>
  );
}

function PriceCell({ item }: { item: InventoryBalanceItem }) {
  const state = getPriceState(item.price.unit);
  if (state.kind === "unavailable")
    return <span className={styles.secondaryText}>Price unavailable</span>;
  const price = state.observation;
  const amount = formatMoney(price.amount, price.currency);
  const description = [
    `Last updated ${formatInstant(price.observedAt)} UTC`,
    `Source: ${price.provider}`,
    `Ingested ${formatInstant(price.ingestedAt)} UTC`,
    state.stale ? "Estimate may be stale" : "",
    item.price.total
      ? `Total ${formatMoney(item.price.total.amount, item.price.total.currency)}`
      : "",
  ]
    .filter(Boolean)
    .join(". ");
  return (
    <Tooltip content={description}>
      <span
        tabIndex={0}
        className={styles.priceEstimate}
        aria-label={`${item.printing.name} estimated unit price: ${amount}`}
      >
        {amount}
      </span>
    </Tooltip>
  );
}

const CONDITION_ABBREVIATIONS: Record<InventoryBalanceItem["condition"], string> = {
  unknown: "Unknown",
  near_mint: "NM",
  lightly_played: "LP",
  moderately_played: "MP",
  heavily_played: "HP",
  damaged: "DMG",
};

function InventoryBadges({ item }: { item: InventoryBalanceItem }) {
  return (
    <div className={styles.badgeRow}>
      <Badge title={`Language: ${item.printing.language.toUpperCase()}`}>
        {item.printing.language.toUpperCase()}
      </Badge>
      <Badge title={label(item.condition)} aria-label={label(item.condition)}>
        {CONDITION_ABBREVIATIONS[item.condition]}
      </Badge>
      {item.finish !== "nonfoil" ? <Badge>{label(item.finish)}</Badge> : null}
    </div>
  );
}

function InventoryIdentity({
  item,
  imageClass,
}: {
  item: InventoryBalanceItem;
  imageClass: string;
}) {
  return (
    <div className={styles.inventoryIdentity}>
      <CardImage
        className={imageClass}
        src={item.printing.imageNormalUri ?? item.printing.imageSmallUri}
        alt={`${item.printing.name} card image`}
        fallbackLabel={`${item.printing.name} image unavailable`}
      />
      <div>
        <Link
          className={styles.primaryLink}
          href={`/app/catalog/printings/${item.printing.printingId}?from=${encodeURIComponent(
            `/app/collections/${item.collectionId}`,
          )}`}
        >
          {item.printing.name}
        </Link>
        {item.printing.printedName && item.printing.printedName !== item.printing.name ? (
          <span className={styles.secondaryText}>{item.printing.printedName}</span>
        ) : null}
        <InventoryBadges item={item} />
      </div>
    </div>
  );
}

function StructuredInventory({
  items,
  selected,
  toggle,
  autosave,
  canMutate,
  toggleAll,
}: {
  items: InventoryBalanceItem[];
  selected: Set<string>;
  toggle: (item: InventoryBalanceItem, checked: boolean) => void;
  autosave: InventoryAutosave;
  canMutate: boolean;
  toggleAll: (checked: boolean) => void;
}) {
  return (
    <DataTable className={styles.inventoryTableRegion} label="Collection inventory">
      <table className={styles.inventoryTable}>
        <thead>
          <tr>
            <th scope="col">
              <Checkbox
                label="Select All"
                checked={items.every((item) => selected.has(balanceSelectionKey(item)))}
                disabled={!canMutate}
                onChange={(event) => toggleAll(event.currentTarget.checked)}
              />
            </th>
            <th scope="col">Card</th>
            <th scope="col">Set</th>
            <th scope="col">Collector number</th>
            <th scope="col">Quantity</th>
            <th scope="col">Estimate</th>
            <th scope="col">Updated</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const key = balanceSelectionKey(item);
            return (
              <tr key={key}>
                <td>
                  <Checkbox
                    label={item.printing.name}
                    aria-label={`${item.printing.name}, ${item.printing.setCode.toUpperCase()} ${item.printing.collectorNumber}, ${label(item.finish)}, ${label(item.condition)}`}
                    checked={selected.has(key)}
                    disabled={!canMutate}
                    onChange={(event) => toggle(item, event.currentTarget.checked)}
                  />
                </td>
                <td data-label="Card">
                  <InventoryIdentity item={item} imageClass={styles.tableCardImage} />
                </td>
                <td data-label="Set">
                  <span title={item.printing.setName}>{item.printing.setCode.toUpperCase()}</span>
                </td>
                <td data-label="Collector number">{item.printing.collectorNumber}</td>
                <td data-label="Quantity">
                  <QuantityEditor item={item} autosave={autosave} canMutate={canMutate} />
                  <QuantityFeedback item={item} autosave={autosave} />
                </td>
                <td data-label="Estimate">
                  <PriceCell item={item} />
                </td>
                <td data-label="Updated">
                  <time dateTime={item.updatedAt}>{formatInstant(item.updatedAt)} UTC</time>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </DataTable>
  );
}

function GalleryInventory({
  items,
  selected,
  toggle,
  autosave,
  canMutate,
}: {
  items: InventoryBalanceItem[];
  selected: Set<string>;
  toggle: (item: InventoryBalanceItem, checked: boolean) => void;
  autosave: InventoryAutosave;
  canMutate: boolean;
}) {
  return (
    <div className={styles.inventoryGallery} aria-label="Collection inventory gallery">
      {items.map((item) => {
        const key = balanceSelectionKey(item);
        return (
          <article className={styles.inventoryCard} key={key}>
            <header className={styles.inventoryCardHeader}>
              <div className={styles.inventoryCardSelect}>
                <Checkbox
                  label={item.printing.name}
                  aria-label={`${item.printing.name}, ${item.printing.setCode.toUpperCase()} ${item.printing.collectorNumber}, ${label(item.finish)}, ${label(item.condition)}`}
                  checked={selected.has(key)}
                  disabled={!canMutate}
                  onChange={(event) => toggle(item, event.currentTarget.checked)}
                />
              </div>
              <div>
                <h2>
                  <Link
                    title={item.printing.name}
                    href={`/app/catalog/printings/${item.printing.printingId}?from=${encodeURIComponent(`/app/collections/${item.collectionId}`)}`}
                  >
                    {item.printing.name}
                  </Link>
                </h2>
                <span title={item.printing.setName}>
                  {item.printing.setCode.toUpperCase()} #{item.printing.collectorNumber}
                </span>
              </div>
            </header>
            <div className={styles.inventoryCardArt}>
              <CardImage
                className={styles.galleryCardImage}
                src={item.printing.imageNormalUri ?? item.printing.imageSmallUri}
                alt={`${item.printing.name} card image`}
              />
              <div className={styles.galleryQuantity}>
                <QuantityEditor item={item} autosave={autosave} canMutate={canMutate} vertical />
              </div>
            </div>
            <div className={styles.inventoryCardFooter}>
              <PriceCell item={item} />
              <InventoryBadges item={item} />
            </div>
            <QuantityFeedback item={item} autosave={autosave} />
          </article>
        );
      })}
    </div>
  );
}

function buildMutationLines(
  selectedItems: InventoryBalanceItem[],
  operation: string,
  targetFinish: string,
  targetCondition: string,
): InventoryLineInput[] {
  return selectedItems.flatMap((item, index) => {
    if (operation === "remove") {
      return [
        {
          lineId: `remove-${index}-${item.printing.printingId}`,
          printingId: item.printing.printingId,
          finish: item.finish as InventoryLineInput["finish"],
          condition: item.condition as InventoryLineInput["condition"],
          quantityDelta: -item.quantity,
          expectedQuantityBefore: item.quantity,
        },
      ];
    }
    if (operation === "condition" && targetCondition && targetCondition !== item.condition) {
      return [
        {
          lineId: `condition-out-${index}-${item.printing.printingId}`,
          printingId: item.printing.printingId,
          finish: item.finish as InventoryLineInput["finish"],
          condition: item.condition as InventoryLineInput["condition"],
          quantityDelta: -item.quantity,
          expectedQuantityBefore: item.quantity,
        },
        {
          lineId: `condition-in-${index}-${item.printing.printingId}`,
          printingId: item.printing.printingId,
          finish: item.finish as InventoryLineInput["finish"],
          condition: targetCondition as InventoryLineInput["condition"],
          quantityDelta: item.quantity,
        },
      ];
    }
    if (operation === "finish" && targetFinish && targetFinish !== item.finish) {
      return [
        {
          lineId: `finish-out-${index}-${item.printing.printingId}`,
          printingId: item.printing.printingId,
          finish: item.finish as InventoryLineInput["finish"],
          condition: item.condition as InventoryLineInput["condition"],
          quantityDelta: -item.quantity,
          expectedQuantityBefore: item.quantity,
        },
        {
          lineId: `finish-in-${index}-${item.printing.printingId}`,
          printingId: item.printing.printingId,
          finish: targetFinish as InventoryLineInput["finish"],
          condition: item.condition as InventoryLineInput["condition"],
          quantityDelta: item.quantity,
        },
      ];
    }
    return [];
  });
}

function buildTransferLines(selectedItems: InventoryBalanceItem[]): TransferLineInput[] {
  return selectedItems.map((item, index) => ({
    lineId: `move-${index}-${item.printing.printingId}`,
    printingId: item.printing.printingId,
    finish: item.finish as TransferLineInput["finish"],
    condition: item.condition as TransferLineInput["condition"],
    quantity: item.quantity,
    expectedSourceQuantityBefore: item.quantity,
  }));
}

function BulkControls({
  collectionId,
  selectedItems,
  collections,
  returnTo,
  occurredAt,
  clear,
  busy,
}: {
  collectionId: string;
  selectedItems: InventoryBalanceItem[];
  collections: CollectionMoveDestination[];
  returnTo: string;
  occurredAt: string;
  clear: () => void;
  busy: boolean;
}) {
  const [operation, setOperation] = useState("condition");
  const [targetCondition, setTargetCondition] = useState("near_mint");
  const [targetFinish, setTargetFinish] = useState("nonfoil");
  const [destinationCollectionId, setDestinationCollectionId] = useState("");
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const moveLines = buildTransferLines(selectedItems);
  const mutationLines = buildMutationLines(selectedItems, operation, targetFinish, targetCondition);
  const finishSupported =
    operation !== "finish" ||
    selectedItems.every((item) =>
      item.printing.availableFinishes.includes(targetFinish as InventoryBalanceItem["finish"]),
    );
  const canSubmit =
    !busy &&
    selectedItems.length > 0 &&
    finishSupported &&
    (operation === "move"
      ? Boolean(destinationCollectionId && moveLines.length)
      : mutationLines.length > 0);
  const serializedLines = JSON.stringify(operation === "move" ? moveLines : mutationLines);
  const idempotencyKey = bulkAttemptIdempotencyKey({
    collectionId,
    destinationCollectionId,
    operation,
    occurredAt,
    note,
    lines: serializedLines,
    selected: selectedItems.map((item) => ({
      printingId: item.printing.printingId,
      finish: item.finish,
      condition: item.condition,
      lastTransactionId: item.lastTransactionId,
    })),
  });
  const confirmation =
    operation === "move"
      ? `Move all quantities for ${selectedItems.length} selected balances as one paired transfer?`
      : operation === "remove"
        ? `Remove all quantities for ${selectedItems.length} selected balances?`
        : `Apply this ${operation} change to ${selectedItems.length} selected balances atomically?`;

  return (
    <aside className={styles.bulkBar} aria-label="Bulk inventory actions">
      <div>
        <strong>{selectedItems.length} selected</strong>
        <Button size="small" variant="quiet" onClick={clear}>
          Clear
        </Button>
      </div>
      <form ref={formRef} className={styles.bulkForm} action={bulkInventoryAction}>
        <input type="hidden" name="collectionId" value={collectionId} />
        <input type="hidden" name="operation" value={operation} />
        <input type="hidden" name="lines" value={serializedLines} />
        <input type="hidden" name="destinationCollectionId" value={destinationCollectionId} />
        <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
        <input type="hidden" name="occurredAt" value={occurredAt} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <Select
          aria-label="Bulk operation"
          value={operation}
          onChange={(event) => setOperation(event.currentTarget.value)}
        >
          <option value="condition">Change condition</option>
          <option value="finish">Change finish</option>
          <option value="move">Move collection</option>
          <option value="remove">Remove all selected</option>
        </Select>
        {operation === "condition" ? (
          <Select
            aria-label="Target condition"
            value={targetCondition}
            onChange={(event) => setTargetCondition(event.currentTarget.value)}
          >
            <option value="near_mint">Near mint</option>
            <option value="lightly_played">Lightly played</option>
            <option value="moderately_played">Moderately played</option>
            <option value="heavily_played">Heavily played</option>
            <option value="damaged">Damaged</option>
          </Select>
        ) : null}
        {operation === "finish" ? (
          <Select
            aria-label="Target finish"
            value={targetFinish}
            onChange={(event) => setTargetFinish(event.currentTarget.value)}
          >
            <option value="nonfoil">Nonfoil</option>
            <option value="foil">Foil</option>
            <option value="etched">Etched</option>
          </Select>
        ) : null}
        {operation === "move" ? (
          <Select
            aria-label="Destination collection"
            required
            value={destinationCollectionId}
            onChange={(event) => setDestinationCollectionId(event.currentTarget.value)}
          >
            <option value="">Choose destination</option>
            {collections.map((collection) => (
              <option key={collection.id} value={collection.id}>
                {collection.name}
              </option>
            ))}
          </Select>
        ) : null}
        <TextInput
          name="note"
          maxLength={1_000}
          placeholder="Optional transaction note"
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
        {!finishSupported ? (
          <span className={styles.bulkError} role="alert">
            At least one selected printing does not support that finish.
          </span>
        ) : null}
        <Button
          type="submit"
          variant={operation === "remove" ? "danger" : "primary"}
          disabled={!canSubmit}
          onClick={(event) => {
            if (selectedItems.length > 1 || operation === "remove") {
              event.preventDefault();
              setOpen(true);
            }
          }}
        >
          Apply bulk action
        </Button>
      </form>
      <ConfirmDialog
        open={open}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          if (canSubmit) formRef.current?.requestSubmit();
        }}
        title="Confirm atomic bulk change"
        description={confirmation}
        confirmLabel="Apply change"
        dangerous={operation === "remove"}
      >
        <p>
          This creates immutable transaction lines. Transfers create paired headers and can only be
          reversed as a full pair.
        </p>
      </ConfirmDialog>
    </aside>
  );
}

export function InventoryBrowser({
  items,
  view,
  collections,
  collectionId,
  returnTo,
  occurredAt,
  canMutate,
  query,
  resultCount,
}: {
  items: InventoryBalanceItem[];
  view: CollectionView;
  collections: CollectionListItem[];
  collectionId: string;
  returnTo: string;
  occurredAt: string;
  canMutate: boolean;
  query: CollectionInventoryQuery;
  resultCount?: number | null;
}) {
  const workspaceContext = useOptionalWorkspaceContext();
  const destinations = collectionMoveDestinations(
    workspaceContext?.collections ?? null,
    collections,
    collectionId,
  );
  const [autosave] = useState(() => new InventoryAutosave(items, saveInventoryQuantityAction));
  const states = useSyncExternalStore(
    autosave.subscribe,
    autosave.getSnapshot,
    autosave.getSnapshot,
  );
  useEffect(() => {
    autosave.reconcile(items);
  }, [items, autosave, states]);
  // A zero response can refresh server props before the action resolves. Keep pending
  // balances mounted so an intervening increase or an unconfirmed save remains visible.
  const displayedItems = new Map(items.map((item) => [balanceSelectionKey(item), item]));
  for (const item of autosave.pendingItems()) {
    if (!displayedItems.has(balanceSelectionKey(item)))
      displayedItems.set(balanceSelectionKey(item), item);
  }
  const visibleItems = [...displayedItems.values()].flatMap((item) => {
    const state = states.get(balanceSelectionKey(item));
    if (state?.status === "saved" && state.quantity === 0) return [];
    return [
      {
        ...item,
        quantity: state?.confirmedQuantity ?? item.quantity,
        updatedAt: state?.updatedAt ?? item.updatedAt,
        lastTransactionId: state?.transactionId ?? item.lastTransactionId,
        price: {
          ...item.price,
          total:
            item.price.unit && state
              ? {
                  amount: (Number(item.price.unit.amount) * state.confirmedQuantity).toFixed(2),
                  currency: item.price.unit.currency,
                }
              : item.price.total,
        },
      },
    ];
  });
  const busy = [...states.values()].some((state) => state.status !== "saved");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const selectedItems = visibleItems.filter((item) => selected.has(balanceSelectionKey(item)));
  function toggle(item: InventoryBalanceItem, checked: boolean) {
    const key = balanceSelectionKey(item);
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }
  function toggleAll(checked: boolean) {
    setSelected(checked ? new Set(visibleItems.map(balanceSelectionKey)) : new Set());
  }
  return (
    <div className={styles.inventoryBrowser}>
      <CollectionInventoryControls
        collectionId={collectionId}
        query={query}
        resultCount={resultCount}
        canImport={canMutate}
        selection={
          view === "gallery" ? (
            <Checkbox
              label="Select All"
              checked={visibleItems.length > 0 && selectedItems.length === visibleItems.length}
              disabled={!canMutate || !visibleItems.length}
              onChange={(event) => toggleAll(event.currentTarget.checked)}
            />
          ) : undefined
        }
      />
      {!visibleItems.length ? (
        <EmptyState
          title="No balances match"
          message="Adjust the filters, browse the catalog to add an exact printing, or stage a CSV import."
          action={
            <Link className={styles.inlineLink} href="/app/catalog">
              Browse catalog
            </Link>
          }
        />
      ) : view === "structured" ? (
        <StructuredInventory
          items={visibleItems}
          selected={selected}
          toggle={toggle}
          autosave={autosave}
          canMutate={canMutate}
          toggleAll={toggleAll}
        />
      ) : (
        <GalleryInventory
          items={visibleItems}
          selected={selected}
          toggle={toggle}
          autosave={autosave}
          canMutate={canMutate}
        />
      )}
      {canMutate && selectedItems.length ? (
        <BulkControls
          collectionId={collectionId}
          selectedItems={selectedItems}
          collections={destinations}
          returnTo={returnTo}
          occurredAt={occurredAt}
          clear={() => setSelected(new Set())}
          busy={busy}
        />
      ) : null}
    </div>
  );
}
