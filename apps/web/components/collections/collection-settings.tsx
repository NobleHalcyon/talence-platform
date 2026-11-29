"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  ButtonLink,
  Dialog,
  FormField,
  Icon,
  IconButton,
  InlineAlert,
  TextInput,
} from "@talence/ui";
import { updateCollectionSettingsAction } from "@/features/collections/actions";
import type { CollectionDetail } from "@/features/collections/types";
import { CollectionBackgroundPicker } from "./collection-background-picker";
import { CollectionLifecycleDialog } from "./lifecycle-control";
import sharedStyles from "./collections.module.css";
import styles from "./collection-detail.module.css";

function SettingsForm({
  detail,
  onSaved,
  onCancel,
}: {
  detail: CollectionDetail;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [background, setBackground] = useState(detail.background);
  const [result, action, pending] = useActionState(updateCollectionSettingsAction, null);
  const router = useRouter();
  const canEdit = detail.permissions.canEdit && detail.collection.status === "active";
  const validBackground =
    background.kind === "default" ||
    Boolean(background.imageUrl && (background.siteId || background.printingId));
  useEffect(() => {
    if (result?.ok) {
      onSaved();
      router.refresh();
    }
  }, [result, onSaved, router]);
  return (
    <form action={action} className={styles.settingsForm}>
      <input type="hidden" name="collectionId" value={detail.collection.id} />
      <input type="hidden" name="expectedUpdatedAt" value={detail.collection.updatedAt} />
      <fieldset disabled={!canEdit || pending} className={styles.formFields}>
        <FormField inputId="settings-collection-name" label="Collection name">
          <TextInput name="name" defaultValue={detail.collection.name} maxLength={120} required />
        </FormField>
        <FormField inputId="settings-collection-description" label="Description">
          <textarea
            className={sharedStyles.textarea}
            name="description"
            defaultValue={detail.collection.description ?? ""}
            maxLength={4000}
            rows={3}
          />
        </FormField>
        <CollectionBackgroundPicker
          value={background}
          onChange={setBackground}
          siteBackgrounds={detail.siteBackgrounds}
        />
      </fieldset>
      {!canEdit ? (
        <p className={styles.settingsNote}>
          {detail.collection.status === "active"
            ? "Your workspace role can view these settings."
            : "Restore this collection before editing its settings."}
        </p>
      ) : null}
      {result && !result.ok ? (
        <InlineAlert title="Settings not saved" tone="danger">
          {result.message}
        </InlineAlert>
      ) : null}
      <div className={styles.settingsFooter}>
        <Button variant="secondary" onClick={onCancel} disabled={pending}>
          {canEdit ? "Cancel" : "Close"}
        </Button>
        {canEdit ? (
          <Button type="submit" busy={pending} disabled={!validBackground}>
            Save changes
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function CollectionSettings({ detail }: { detail: CollectionDetail }) {
  const [open, setOpen] = useState(false);
  const [operation, setOperation] = useState<"archive" | "restore" | "delete" | null>(null);
  const active = detail.collection.status === "active";
  return (
    <>
      <IconButton
        label="Collection settings"
        className={styles.settingsTrigger}
        onClick={() => setOpen(true)}
      >
        <Icon name="settings" />
      </IconButton>
      <Dialog
        title="Collection settings"
        open={open}
        onOpenChange={setOpen}
        className={styles.settingsDialog}
      >
        {open ? (
          <>
            <SettingsForm
              detail={detail}
              onSaved={() => setOpen(false)}
              onCancel={() => setOpen(false)}
            />
            <div className={styles.settingsActions}>
              <ButtonLink
                href={`/app/collections/${detail.collection.id}/history`}
                variant="secondary"
                size="small"
              >
                History
              </ButtonLink>
              {active ? (
                <Button
                  variant="secondary"
                  size="small"
                  disabled={!detail.permissions.canArchive}
                  onClick={() => setOperation("archive")}
                >
                  Archive
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="small"
                  disabled={!detail.permissions.canEdit}
                  onClick={() => setOperation("restore")}
                >
                  Restore
                </Button>
              )}
              <Button
                variant="danger"
                size="small"
                disabled={!detail.permissions.canDelete}
                onClick={() => setOperation("delete")}
              >
                Delete
              </Button>
            </div>
          </>
        ) : null}
      </Dialog>
      <CollectionLifecycleDialog
        collection={detail.collection}
        operation={operation ?? "archive"}
        open={operation !== null}
        onClose={() => setOperation(null)}
      />
    </>
  );
}
