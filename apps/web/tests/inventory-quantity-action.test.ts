import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { saveInventoryQuantityAction } from "@/features/collections/actions";
import { getAppContextState, type AppContextState } from "@/lib/auth/app-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { QuantitySaveInput } from "@/features/collections/inventory-autosave";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth/app-context", () => ({ getAppContextState: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: vi.fn() }));
vi.mock("@/lib/observability/security-log", () => ({ writeSecurityLog: vi.fn() }));
vi.mock("@/features/collections/config", () => ({ staticCollectionPreviewEnabled: () => false }));

const workspaceId = "77000000-0000-4000-8000-000000000002";
const input: QuantitySaveInput = {
  collectionId: "77000000-0000-4000-8000-000000000001",
  printingId: "77000000-0000-4000-8000-000000000011",
  finish: "nonfoil",
  condition: "near_mint",
  expectedQuantityBefore: 2,
  quantity: 3,
  lineId: "quantity-line",
  idempotencyKey: "quantity:attempt-1",
  occurredAt: "2026-11-28T18:00:00.000Z",
};
const rpc = vi.fn();
const maybeSingle = vi.fn();
const eq = vi.fn();
const query = { select: vi.fn(), eq, maybeSingle };
beforeEach(() => {
  vi.clearAllMocks();
  query.select.mockReturnValue(query);
  eq.mockReturnValue(query);
  maybeSingle.mockResolvedValue({ data: { id: input.collectionId }, error: null });
  vi.mocked(getAppContextState).mockResolvedValue({
    status: "ready",
    context: { workspace: { id: workspaceId, role: "editor" } },
  } as AppContextState);
  vi.mocked(createServerSupabaseClient).mockResolvedValue({
    from: () => query,
    rpc,
  } as unknown as NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>);
  rpc.mockResolvedValue({
    error: null,
    data: {
      transaction_id: "transaction-1",
      committed_at: input.occurredAt,
      replayed: false,
      lines: [
        {
          printing_id: input.printingId,
          finish: input.finish,
          condition: input.condition,
          quantity_before: 2,
          quantity_after: 3,
        },
      ],
    },
  });
});

describe("quantity autosave action", () => {
  it("checks the active workspace and uses only an expected-quantity ledger mutation", async () => {
    expect(await saveInventoryQuantityAction(input)).toEqual({
      ok: true,
      quantity: 3,
      transactionId: "transaction-1",
      committedAt: input.occurredAt,
    });
    expect(eq).toHaveBeenCalledWith("workspace_id", workspaceId);
    expect(eq).toHaveBeenCalledWith("status", "active");
    expect(rpc).toHaveBeenCalledWith(
      "apply_inventory_transaction",
      expect.objectContaining({
        p_collection_id: input.collectionId,
        p_idempotency_key: input.idempotencyKey,
        p_occurred_at: input.occurredAt,
        p_lines: [
          {
            line_id: input.lineId,
            printing_id: input.printingId,
            finish: "nonfoil",
            condition: "near_mint",
            quantity_delta: 1,
            expected_quantity_before: 2,
          },
        ],
      }),
    );
    expect(revalidatePath).toHaveBeenCalledWith(`/app/collections/${input.collectionId}`, "layout");
  });
  it.each(["viewer", "unauthenticated"])("rejects %s", async (role) => {
    vi.mocked(getAppContextState).mockResolvedValue(
      role === "viewer"
        ? ({
            status: "ready",
            context: { workspace: { id: workspaceId, role } },
          } as AppContextState)
        : { status: "unauthenticated" },
    );
    expect(await saveInventoryQuantityAction(input)).toMatchObject({ ok: false, retryable: false });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("rejects archived, missing, and other-workspace collections", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await saveInventoryQuantityAction(input)).toMatchObject({ ok: false, retryable: false });
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([
    { quantity: -1 },
    { quantity: 1.5 },
    { quantity: 10_001 },
    { quantity: 2 },
    { expectedQuantityBefore: -1 },
    { idempotencyKey: "" },
    { occurredAt: "invalid" },
    { printingId: "invalid" },
    { finish: "unknown" },
  ])("rejects malformed requests before accessing the database: %j", async (fields) => {
    expect(
      await saveInventoryQuantityAction({ ...input, ...fields } as QuantitySaveInput),
    ).toMatchObject({ ok: false, retryable: false });
    expect(rpc).not.toHaveBeenCalled();
    expect(eq).not.toHaveBeenCalled();
  });
  it("requires reload after a quantity conflict and hides internal error detail", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "40001", message: "talence_quantity_conflict internal secret" },
    });
    expect(await saveInventoryQuantityAction(input)).toEqual({
      ok: false,
      retryable: false,
      message:
        "This quantity changed elsewhere. Reload to see the latest quantity before editing again.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("allows the exact same request to be retried after an uncertain response", async () => {
    rpc.mockRejectedValueOnce(new Error("private address"));
    expect(await saveInventoryQuantityAction(input)).toMatchObject({ ok: false, retryable: true });
    expect(await saveInventoryQuantityAction(input)).toMatchObject({ ok: true, quantity: 3 });
    expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
  });
});
