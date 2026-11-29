import type { CollectionListItem, CollectionRecord } from "./types";

/** Compare decimal strings exactly; aggregate inventory values can exceed safe float precision. */
export function collectionValueDirection(
  item: Pick<CollectionListItem, "estimatedValue" | "valueYesterday" | "unpricedQuantity">,
): "up" | "down" | "unchanged" | null {
  const current = item.estimatedValue;
  const previous = item.valueYesterday?.value;
  if (!current || !previous || item.unpricedQuantity > 0 || current.currency !== previous.currency)
    return null;
  if (!/^\d+(\.\d+)?$/.test(current.amount) || !/^\d+(\.\d+)?$/.test(previous.amount)) return null;
  const [currentWhole = "0", currentFraction = ""] = current.amount.split(".");
  const [previousWhole = "0", previousFraction = ""] = previous.amount.split(".");
  const places = Math.max(currentFraction.length, previousFraction.length);
  const currentUnits = BigInt(currentWhole + currentFraction.padEnd(places, "0"));
  const previousUnits = BigInt(previousWhole + previousFraction.padEnd(places, "0"));
  return currentUnits > previousUnits ? "up" : currentUnits < previousUnits ? "down" : "unchanged";
}

export function collectionLastUpdated(
  item: Pick<CollectionRecord, "updatedAt"> & { latestTransactionAt: string | null },
): string {
  return item.latestTransactionAt &&
    Date.parse(item.latestTransactionAt) > Date.parse(item.updatedAt)
    ? item.latestTransactionAt
    : item.updatedAt;
}
