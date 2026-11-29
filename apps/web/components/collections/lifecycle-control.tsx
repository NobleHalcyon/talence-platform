"use client";

import { useRef, useState } from "react";

import { Button, ConfirmDialog } from "@talence/ui";

import { useOptionalWorkspaceContext } from "@/components/workspace/workspace-context";
import { collectionLifecycleAction } from "@/features/collections/actions";
import type { CollectionRecord } from "@/features/collections/types";
import { canEditWorkspace, canOwnWorkspace } from "@/features/collections/view-model";

type LifecycleOperation = "archive" | "restore" | "delete";
const labels = { archive: "Archive", restore: "Restore", delete: "Delete" };
const descriptions = {
  archive:
    "Inventory and immutable history remain intact. Choose another default before archiving a default collection.",
  restore: "The collection becomes active and editable again.",
  delete: "Only an empty, non-default collection can be soft-deleted. Audit history is retained.",
};

export function CollectionLifecycleControl({
  collection,
  operation,
  disabled = false,
}: {
  collection: CollectionRecord;
  operation: LifecycleOperation;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const context = useOptionalWorkspaceContext();
  const permissionDisabled =
    context !== null &&
    (operation === "delete"
      ? !canOwnWorkspace(context.workspace.role)
      : !canEditWorkspace(context.workspace.role));
  return (
    <>
      <Button
        size="small"
        variant={operation === "delete" ? "danger" : "secondary"}
        disabled={disabled || permissionDisabled}
        onClick={(event) => {
          event.preventDefault();
          setOpen(true);
        }}
      >
        {labels[operation]}
      </Button>
      <CollectionLifecycleDialog
        collection={collection}
        operation={operation}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

export function CollectionLifecycleDialog({
  collection,
  operation,
  open,
  onClose,
}: {
  collection: CollectionRecord;
  operation: LifecycleOperation;
  open: boolean;
  onClose: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <>
      <form ref={formRef} action={collectionLifecycleAction} hidden>
        <input type="hidden" name="collectionId" value={collection.id} />
        <input type="hidden" name="expectedUpdatedAt" value={collection.updatedAt} />
        <input type="hidden" name="operation" value={operation} />
      </form>
      <ConfirmDialog
        open={open}
        onCancel={onClose}
        onConfirm={() => {
          onClose();
          formRef.current?.requestSubmit();
        }}
        title={`${labels[operation]} ${collection.name}?`}
        description={descriptions[operation]}
        confirmLabel={labels[operation]}
        dangerous={operation === "delete"}
      >
        <p>
          {operation === "delete"
            ? "This removes the collection from ordinary active views without editing any committed inventory history."
            : descriptions[operation]}
        </p>
      </ConfirmDialog>
    </>
  );
}
