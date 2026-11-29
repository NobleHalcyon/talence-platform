# Compact collection inventory and autosave - 2026-11-28

## Result

Inventory is now the default collection page, with no Inventory/History/Import CSV
tabs. History is linked from collection settings. The inventory toolbar puts sort,
table/grid selection, Import and Export together; Gallery Select All shares that row
on wide screens. Analytical view is retired, including a safe Structured fallback
for old URLs and stored analytical preferences.

Gallery cards put selection, linked name and set/collector context above the image.
Long names truncate visually with a full-name title and accessible link. Price,
language, abbreviated condition and applicable foil/etched pills share the footer.
A vertical plus/value/minus control sits at the image's middle-right on desktop and
mobile. The redundant quantity badge and quantity Save buttons are removed. The
mobile layout wraps the toolbar and fits two compact cards where space permits.

Quantity changes save through the existing immutable inventory transaction function.
The server action validates input, editor access, active workspace and active collection,
then submits a guarded delta. Each balance serializes requests and coalesces queued
edits against the last acknowledged quantity. New attempts get unique keys; retries
after an uncertain response reuse every original payload field. Concurrent conflicts
require reloading current state instead of silently overwriting another writer.

Zero waits three seconds before sending the removal. Increasing during that grace
period cancels it. Entries stay visible until acknowledgment, including a server-tree
refresh before the action response; failures retain feedback and safe retry/reload.
An increase during an in-flight zero write is queued against its acknowledged zero.
Bulk mutations wait for outstanding edits to settle. Audit history is never deleted.

History retains its title, Back to inventory link, transactions and reversal actions;
its eyebrow and explanatory subtitle are removed.

## Files changed in this phase

- `apps/web/components/collections/inventory-browser.tsx`, `collection-controls.tsx`,
  `collections.module.css`: compact cards, shared toolbar, saving/error feedback,
  exact-balance selection and bulk-action coordination.
- `apps/web/components/collections/collection-settings.tsx`, `collection-shared.tsx`:
  History in settings and removal of the shared section tabs.
- `apps/web/features/collections/inventory-autosave.ts`, `actions.ts`: serialized
  client queues and the non-redirecting guarded server action.
- `apps/web/features/collections/types.ts`, `query.ts`, `data.ts`: two-view model and
  legacy analytical preference/URL handling. Existing aggregate RPC helpers remain.
- Collection inventory, history, transaction-detail and import page routes under
  `apps/web/app/(authenticated)/app/collections/[collectionId]/`.
- `packages/ui/src/quantity-stepper.tsx`, `primitives.module.css`: reusable vertical
  stepper with accessible labels, preserved horizontal defaults and mobile touch targets.
- Web tests: `inventory-autosave`, `inventory-quantity-action`,
  `collection-inventory-browse`, `collections-data`; browser scenarios:
  `collections-preview.spec.ts`, `collection-settings.spec.ts`.
- Canon 03, 09, 12, 13, changelog, combined reading copy and manifest: version 1.0.22.

Pre-existing workspace changes were preserved.

## Migrations, functions and policies

No database migrations, functions or policies were added. Autosave calls the existing
`apply_inventory_transaction` function and retains its expected-quantity checks,
idempotency, immutable ledger and RLS protections. There are no direct balance writes.

## Verification

- Focused web tests cover rapid edits, serialization, zero delay/cancellation,
  acknowledgment, failure visibility, unchanged retry payloads, conflicts, workspace
  authorization and legacy URLs. Existing collection data/action/UI tests also pass.
- Shared UI tests and web/UI TypeScript checks pass; web ESLint passes.
- Local database suites 310, 320 and 340 pass: 76 ledger, idempotency, lifecycle,
  reversal, transfer and workspace-isolation assertions. Tests roll back fixture data.
- Desktop/mobile Playwright collection/settings/history/import/export checks:
  7 passed, 1 intentionally skipped duplicate HTTP-only scenario. The gallery flow
  was rerun after mobile refinement with explicit vertical-stepper geometry assertions.
- Desktop/mobile gallery accessibility checks report no violations; no horizontal
  overflow or page errors were found in the isolated preview. Screenshots reviewed.
- Canonical manifest, architecture guard and formatting checked.

## Routes and screenshots

- `/app/collections/[collectionId]`: compact Structured and Gallery inventory.
- Collection settings: History link alongside metadata/background/lifecycle controls.
- `/app/collections/[collectionId]/history`: simplified history header.
- Existing `/import`, `/export` and `/history/[transactionId]` routes remain available.

Local screenshots are in `.talence/previews/`:

- `collection-compact-gallery-desktop.png`
- `collection-compact-gallery-mobile.png`
- `collection-autosave-table-desktop.png`
- `collection-history-simplified.png`

## Setup and limitations

No manual setup or migration is required. Refresh the running platform to load the
updated UI. Browser checks used the isolated fixture preview on port 3100, while the
database checks exercised the existing local ledger. No user inventory was edited.
Preview saves are local to the preview session; real saves use Supabase. Two fixture
card-image URLs are unavailable and correctly display the existing fallback.
The user's platform, Supabase and Integration Worker were left running unchanged.
