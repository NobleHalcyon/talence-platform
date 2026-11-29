"use client";

import Link from "next/link";
import { Badge, CardImage, DataTable, PriceDisplay } from "@talence/ui";
import { AddToCollection } from "@/components/collections/add-to-collection";
import type { CatalogSearchItem, CatalogDeckOption } from "@/features/catalog/types";
import { CatalogAddToDeck } from "./catalog-add-to-deck";
import styles from "./catalog.module.css";

function faceImages(item: CatalogSearchItem) {
  return item.faces.map((face, index) => ({
    src: face.imageNormalUri ?? face.imageLargeUri ?? face.imageSmallUri,
    alt:
      item.faces.length > 1
        ? `${face.name}, face ${index + 1} of ${item.name}`
        : `${face.name} from ${item.set.name}`,
    label: face.name,
  }));
}

function detailsHref(item: CatalogSearchItem, from: string): string {
  return printingHref(item, from);
}

function printingHref(item: CatalogSearchItem, from: string): string {
  return `/app/catalog/printings/${item.printingId}?${new URLSearchParams({ from })}`;
}

function FinishBadges({ item }: { item: CatalogSearchItem }) {
  return (
    <span className={styles.finishList} aria-label="Available finishes">
      {item.finishes.length ? (
        item.finishes.map((finish) => <Badge key={finish}>{finish}</Badge>)
      ) : (
        <span>Not supplied</span>
      )}
    </span>
  );
}

function compactPrices(item: CatalogSearchItem): string[] {
  return (
    [
      ["Nonfoil", item.displayPrices.nonfoil],
      ["Foil", item.displayPrices.foil],
    ] as const
  ).flatMap(([label, price]) => {
    if (!price) return [];
    if (price.currency === "TIX") return [`${label} ${price.amount} TIX`];
    const amount = Number(price.amount);
    const formatted = Number.isFinite(amount)
      ? new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: price.currency,
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(amount)
      : `${price.amount} ${price.currency}`;
    return [`${label} ${formatted}`];
  });
}

function CatalogGrid({
  items,
  from,
  decks,
  attemptSeed,
  occurredAt,
}: {
  items: CatalogSearchItem[];
  from: string;
  decks: CatalogDeckOption[];
  attemptSeed: string;
  occurredAt: string;
}) {
  return (
    <div className={styles.cardGrid} aria-label="Catalog results">
      {items.map((item) => {
        const addAttemptId = `${attemptSeed}-${item.printingId}`;
        const addOccurredAt = occurredAt;
        const prices = compactPrices(item);
        return (
          <article className={styles.catalogCard} key={item.printingId}>
            <p className={styles.gridOracleName}>{item.oracleName}</p>
            <CardImage
              className={styles.gridImage}
              alt={`${item.name} card image`}
              faces={faceImages(item).slice(0, 1)}
            />
            <Link
              className={styles.gridCardLink}
              href={detailsHref(item, from)}
              aria-label={`View ${item.oracleName}`}
            />
            <div className={styles.gridQuickActions}>
              <AddToCollection
                printingId={item.printingId}
                name={item.name}
                finishes={item.finishes}
                attemptId={addAttemptId}
                occurredAt={addOccurredAt}
                iconOnly
              />
              <CatalogAddToDeck cardId={item.cardId} name={item.oracleName} decks={decks} />
            </div>
            <p className={styles.gridPrices}>
              {prices.length ? prices.join(" · ") : "Price unavailable"}
            </p>
          </article>
        );
      })}
    </div>
  );
}

function CatalogTable({
  items,
  from,
  attemptSeed,
  occurredAt,
}: {
  items: CatalogSearchItem[];
  from: string;
  attemptSeed: string;
  occurredAt: string;
}) {
  return (
    <DataTable className={styles.catalogTable} label="Catalog results">
      <table>
        <thead>
          <tr>
            <th scope="col">Card</th>
            <th scope="col">Printing</th>
            <th scope="col">Language</th>
            <th scope="col">Rarity</th>
            <th scope="col">Finishes</th>
            <th scope="col">Estimate</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const addAttemptId = `${attemptSeed}-${item.printingId}`;
            const addOccurredAt = occurredAt;
            return (
              <tr key={item.printingId}>
                <td data-label="Card">
                  <div className={styles.tableIdentity}>
                    <CardImage
                      className={styles.tableImage}
                      alt={`${item.name} card image`}
                      faces={faceImages(item).slice(0, 1)}
                    />
                    <span>
                      <Link className={styles.primaryLink} href={detailsHref(item, from)}>
                        {item.name}
                      </Link>
                      <span className={styles.secondaryText}>
                        {item.typeLine ?? "Type unavailable"}
                      </span>
                    </span>
                  </div>
                </td>
                <td data-label="Printing">
                  <Link className={styles.primaryLink} href={printingHref(item, from)}>
                    {item.set.code} #{item.collectorNumber}
                  </Link>
                  <span className={styles.secondaryText}>{item.set.name}</span>
                </td>
                <td data-label="Language">{item.language.toUpperCase()}</td>
                <td data-label="Rarity">{item.rarity ?? "Unavailable"}</td>
                <td data-label="Finishes">
                  <FinishBadges item={item} />
                </td>
                <td data-label="Estimate">
                  <PriceDisplay observation={item.bestPrice} />
                  <AddToCollection
                    printingId={item.printingId}
                    name={item.name}
                    finishes={item.finishes}
                    attemptId={addAttemptId}
                    occurredAt={addOccurredAt}
                    compact
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </DataTable>
  );
}

export function CatalogResultItems(props: {
  items: CatalogSearchItem[];
  from: string;
  decks: CatalogDeckOption[];
  view: "grid" | "table";
  attemptSeed: string;
  occurredAt: string;
}) {
  return props.view === "grid" ? <CatalogGrid {...props} /> : <CatalogTable {...props} />;
}
