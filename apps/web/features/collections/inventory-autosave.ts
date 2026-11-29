import type { InventoryBalanceItem } from "./types";
import { balanceSelectionKey } from "./view-model";

export interface QuantitySaveInput {
  collectionId: string;
  printingId: string;
  finish: InventoryBalanceItem["finish"];
  condition: InventoryBalanceItem["condition"];
  expectedQuantityBefore: number;
  quantity: number;
  idempotencyKey: string;
  lineId: string;
  occurredAt: string;
}

export type QuantitySaveResult =
  | { ok: true; quantity: number; transactionId: string; committedAt: string }
  | { ok: false; message: string; retryable: boolean };

export interface QuantitySaveState {
  quantity: number;
  confirmedQuantity: number;
  transactionId: string;
  updatedAt: string;
  status: "saved" | "saving" | "removing" | "error";
  error: Extract<QuantitySaveResult, { ok: false }> | null;
}

interface Entry {
  item: InventoryBalanceItem;
  state: QuantitySaveState;
  attempt: QuantitySaveInput | null;
  inFlight: boolean;
  removeAt: number;
  timer?: ReturnType<typeof setTimeout>;
}

/** One queue per exact balance. Pending requests survive a view change or unmount. */
export class InventoryAutosave {
  private entries = new Map<string, Entry>();
  private listeners = new Set<() => void>();
  private snapshot = new Map<string, QuantitySaveState>();

  constructor(
    items: InventoryBalanceItem[],
    private save: (input: QuantitySaveInput) => Promise<QuantitySaveResult>,
  ) {
    this.reconcile(items);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;

  pendingItems = () =>
    [...this.entries.values()]
      .filter((entry) => entry.state.status !== "saved")
      .map((entry) => entry.item);

  private publish() {
    this.snapshot = new Map([...this.entries].map(([key, entry]) => [key, { ...entry.state }]));
    this.listeners.forEach((listener) => listener());
  }

  reconcile(items: InventoryBalanceItem[]) {
    let changed = false;
    for (const item of items) {
      const key = balanceSelectionKey(item);
      const entry = this.entries.get(key);
      // A refreshed server tree must not overwrite an edit or an unacknowledged request.
      if (
        entry &&
        (entry.state.status !== "saved" ||
          item.updatedAt < entry.state.updatedAt ||
          item.lastTransactionId === entry.state.transactionId)
      )
        continue;
      this.entries.set(key, {
        item,
        attempt: null,
        inFlight: false,
        removeAt: 0,
        state: {
          quantity: item.quantity,
          confirmedQuantity: item.quantity,
          transactionId: item.lastTransactionId,
          updatedAt: item.updatedAt,
          status: "saved",
          error: null,
        },
      });
      changed = true;
    }
    if (changed) this.publish();
  }

  setQuantity = (key: string, quantity: number) => {
    const entry = this.entries.get(key);
    if (
      !entry ||
      entry.state.error ||
      !Number.isSafeInteger(quantity) ||
      quantity < 0 ||
      quantity > 10_000
    )
      return;
    clearTimeout(entry.timer);
    entry.state.quantity = quantity;
    entry.removeAt = quantity === 0 ? Date.now() + 3_000 : 0;
    entry.state.status = quantity === 0 ? "removing" : "saving";
    this.publish();
    void this.flush(entry);
  };

  retry = (key: string) => {
    const entry = this.entries.get(key);
    if (!entry?.state.error?.retryable) return;
    entry.state.error = null;
    void this.flush(entry);
  };

  private async flush(entry: Entry): Promise<void> {
    if (entry.inFlight || entry.state.error) return;
    if (!entry.attempt && entry.state.quantity === entry.state.confirmedQuantity) {
      entry.state.status = "saved";
      this.publish();
      return;
    }
    if (!entry.attempt && entry.state.quantity === 0 && entry.removeAt > Date.now()) {
      entry.timer = setTimeout(() => {
        void this.flush(entry);
      }, entry.removeAt - Date.now());
      return;
    }
    // Keep every field unchanged on uncertain retries: the ledger deduplicates this payload.
    entry.attempt ??= {
      collectionId: entry.item.collectionId,
      printingId: entry.item.printing.printingId,
      finish: entry.item.finish,
      condition: entry.item.condition,
      expectedQuantityBefore: entry.state.confirmedQuantity,
      quantity: entry.state.quantity,
      idempotencyKey: `quantity:${crypto.randomUUID()}`,
      lineId: crypto.randomUUID(),
      occurredAt: new Date().toISOString(),
    };
    entry.inFlight = true;
    entry.state.status = "saving";
    this.publish();
    let result: QuantitySaveResult;
    try {
      result = await this.save(entry.attempt);
    } catch {
      result = {
        ok: false,
        retryable: true,
        message: "Could not confirm the save. Retry to check it safely.",
      };
    }
    entry.inFlight = false;
    if (!result.ok) {
      entry.state.error = result;
      entry.state.status = "error";
      this.publish();
      return;
    }
    entry.state.confirmedQuantity = result.quantity;
    entry.state.transactionId = result.transactionId;
    entry.state.updatedAt = result.committedAt;
    entry.attempt = null;
    entry.state.status =
      entry.state.quantity === result.quantity
        ? "saved"
        : entry.state.quantity === 0
          ? "removing"
          : "saving";
    this.publish();
    // Changes made while this request was running use its acknowledged quantity as the next guard.
    await this.flush(entry);
  }
}
