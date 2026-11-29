import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  InventoryAutosave,
  type QuantitySaveInput,
  type QuantitySaveResult,
} from "@/features/collections/inventory-autosave";
import { previewCollectionInventory } from "@/features/collections/preview";
import { PREVIEW_COLLECTION_ID } from "@/features/collections/preview-constants";
import { balanceSelectionKey } from "@/features/collections/view-model";

const items = previewCollectionInventory(PREVIEW_COLLECTION_ID)!.balances;
const item = items[0]!;
const key = balanceSelectionKey(item);
const success = (input: QuantitySaveInput): QuantitySaveResult => ({
  ok: true,
  quantity: input.quantity,
  transactionId: input.idempotencyKey,
  committedAt: new Date().toISOString(),
});
const deferred = () => {
  let resolve!: (result: QuantitySaveResult) => void;
  const promise = new Promise<QuantitySaveResult>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-28T18:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("inventory quantity autosave", () => {
  it("sends immediately, serializes rapid clicks, and guards the next request with the acknowledged quantity", async () => {
    const first = deferred();
    const save = vi
      .fn<(input: QuantitySaveInput) => Promise<QuantitySaveResult>>()
      .mockImplementationOnce(() => first.promise)
      .mockImplementation(async (input) => success(input));
    const store = new InventoryAutosave(items, save);
    store.setQuantity(key, 2);
    store.setQuantity(key, 3);
    store.setQuantity(key, 4);
    expect(save).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().get(key)?.quantity).toBe(4);
    first.resolve(success(save.mock.calls[0]![0]));
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]![0]).toMatchObject({ expectedQuantityBefore: 2, quantity: 4 });
    expect(save.mock.calls[1]![0].idempotencyKey).not.toBe(save.mock.calls[0]![0].idempotencyKey);
    expect(store.getSnapshot().get(key)).toMatchObject({
      quantity: 4,
      confirmedQuantity: 4,
      status: "saved",
    });
  });

  it("waits three seconds at zero and keeps the balance until the server acknowledges removal", async () => {
    const response = deferred();
    const save = vi.fn(() => response.promise);
    const store = new InventoryAutosave(items, save);
    store.setQuantity(key, 0);
    await vi.advanceTimersByTimeAsync(2_999);
    expect(save).not.toHaveBeenCalled();
    expect(store.getSnapshot().get(key)?.status).toBe("removing");
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().get(key)).toMatchObject({
      status: "saving",
      confirmedQuantity: item.quantity,
    });
    response.resolve({
      ok: true,
      quantity: 0,
      transactionId: "removed",
      committedAt: new Date().toISOString(),
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getSnapshot().get(key)).toMatchObject({
      quantity: 0,
      confirmedQuantity: 0,
      status: "saved",
    });
  });

  it("cancels zero removal when increased within the grace period", async () => {
    const save = vi.fn(async (input: QuantitySaveInput) => success(input));
    const store = new InventoryAutosave(items, save);
    store.setQuantity(key, 0);
    await vi.advanceTimersByTimeAsync(2_000);
    store.setQuantity(key, item.quantity);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(save).not.toHaveBeenCalled();
    expect(store.getSnapshot().get(key)?.status).toBe("saved");
  });

  it("preserves an increase made while a zero write is already in flight", async () => {
    const response = deferred();
    const save = vi
      .fn<(input: QuantitySaveInput) => Promise<QuantitySaveResult>>()
      .mockImplementationOnce(() => response.promise)
      .mockImplementation(async (input) => success(input));
    const store = new InventoryAutosave(items, save);
    store.setQuantity(key, 0);
    await vi.advanceTimersByTimeAsync(3_000);
    store.setQuantity(key, 1);
    response.resolve(success(save.mock.calls[0]![0]));
    await vi.advanceTimersByTimeAsync(0);
    expect(save.mock.calls[1]![0]).toMatchObject({ expectedQuantityBefore: 0, quantity: 1 });
    expect(store.getSnapshot().get(key)).toMatchObject({ quantity: 1, status: "saved" });
  });

  it("retries an uncertain response with the exact payload, even after another desired quantity was queued", async () => {
    const response = deferred();
    const save = vi
      .fn<(input: QuantitySaveInput) => Promise<QuantitySaveResult>>()
      .mockImplementationOnce(() => response.promise)
      .mockImplementation(async (input) => success(input));
    const store = new InventoryAutosave(items, save);
    store.setQuantity(key, 2);
    store.setQuantity(key, 3);
    response.resolve({ ok: false, retryable: true, message: "Network failure" });
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getSnapshot().get(key)?.status).toBe("error");
    await vi.advanceTimersByTimeAsync(5_000);
    expect(save).toHaveBeenCalledTimes(1);
    store.retry(key);
    await vi.advanceTimersByTimeAsync(0);
    expect(save.mock.calls[1]![0]).toEqual(save.mock.calls[0]![0]);
    expect(save.mock.calls[2]![0]).toMatchObject({ expectedQuantityBefore: 2, quantity: 3 });
  });

  it("does not overwrite a concurrent edit or hide an unconfirmed zero", async () => {
    const save = vi.fn(async () => ({
      ok: false as const,
      retryable: false,
      message: "Changed elsewhere",
    }));
    const store = new InventoryAutosave(items, save);
    store.setQuantity(key, 0);
    await vi.advanceTimersByTimeAsync(3_000);
    store.retry(key);
    store.setQuantity(key, 3);
    expect(save).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().get(key)).toMatchObject({
      quantity: 0,
      confirmedQuantity: item.quantity,
      status: "error",
    });
  });

  it("ignores stale server refreshes during edits and after acknowledgment", async () => {
    const save = vi.fn(async (input: QuantitySaveInput) => success(input));
    const store = new InventoryAutosave(items, save);
    store.setQuantity(key, 2);
    store.reconcile(items);
    expect(store.getSnapshot().get(key)?.quantity).toBe(2);
    await vi.advanceTimersByTimeAsync(0);
    store.reconcile(items);
    expect(store.getSnapshot().get(key)?.quantity).toBe(2);
  });

  it("finishes a requested removal after the view unsubscribes and keeps balances independent", async () => {
    const save = vi.fn(async (input: QuantitySaveInput) => success(input));
    const store = new InventoryAutosave(items, save);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.setQuantity(key, 0);
    unsubscribe();
    listener.mockClear();
    store.setQuantity(balanceSelectionKey(items[1]!), 5);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(listener).not.toHaveBeenCalled();
    expect(store.getSnapshot().get(key)?.confirmedQuantity).toBe(0);
  });
});
