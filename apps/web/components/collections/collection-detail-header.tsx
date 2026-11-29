"use client";

import { Icon, Tooltip } from "@talence/ui";
import { collectionLastUpdated, collectionValueDirection } from "@/features/collections/overview";
import type { CollectionDetail } from "@/features/collections/types";
import { formatInstant, formatMoney, formatPriceProviders } from "./collection-shared";
import styles from "./collection-detail.module.css";

export function CollectionDates({ detail }: { detail: CollectionDetail }) {
  const updatedAt = collectionLastUpdated({
    updatedAt: detail.collection.updatedAt,
    latestTransactionAt: detail.summary.latestTransactionAt,
  });
  return (
    <p className={styles.dates}>
      <span className={styles.dateItem}>
        Created -{" "}
        <time dateTime={detail.collection.createdAt}>
          {formatInstant(detail.collection.createdAt)} UTC
        </time>
      </span>
      {" · "}
      <span className={styles.dateItem}>
        Updated - <time dateTime={updatedAt}>{formatInstant(updatedAt)} UTC</time>
      </span>
    </p>
  );
}

export function CollectionHeaderActions({ detail }: { detail: CollectionDetail }) {
  const { summary } = detail;
  const value = summary.estimatedValues[0] ?? null;
  const direction = collectionValueDirection({
    estimatedValue: value,
    unpricedQuantity: summary.unpricedQuantity,
    valueYesterday: detail.valueYesterday,
  });
  const description = [
    formatPriceProviders(summary.priceProviders),
    `Prices observed ${formatInstant(summary.oldestPriceObservedAt)} to ${formatInstant(summary.latestPriceObservedAt)} UTC.`,
    summary.unpricedQuantity
      ? `${summary.unpricedQuantity.toLocaleString("en-US")} cards unpriced.`
      : "",
    summary.stalePricedQuantity
      ? `${summary.stalePricedQuantity.toLocaleString("en-US")} cards use stale prices.`
      : "",
    direction && detail.valueYesterday
      ? `Value ${direction} since yesterday. Previous estimate ${formatMoney(detail.valueYesterday.value.amount, detail.valueYesterday.value.currency)} at ${formatInstant(detail.valueYesterday.asOf)} UTC. ${detail.valueYesterday.oldestPriceObservedAt ? `Historical prices observed ${formatInstant(detail.valueYesterday.oldestPriceObservedAt)} to ${formatInstant(detail.valueYesterday.latestPriceObservedAt)} UTC.` : "The collection was empty at that boundary."} Includes inventory changes.`
      : "Daily comparison unavailable without complete current and historical prices.",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={styles.headerActions}>
      <dl className={styles.metrics} aria-label="Collection totals">
        <div>
          <dt>Cards</dt>
          <dd>{summary.totalQuantity.toLocaleString("en-US")}</dd>
        </div>
        <div>
          <dt>
            {summary.unpricedQuantity && value ? "Partial estimated value" : "Estimated value"}
          </dt>
          <dd>
            <Tooltip content={description}>
              <span tabIndex={0} aria-label="Collection estimated value">
                {value ? formatMoney(value.amount, value.currency) : "Unavailable"}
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
          </dd>
        </div>
      </dl>
    </div>
  );
}
