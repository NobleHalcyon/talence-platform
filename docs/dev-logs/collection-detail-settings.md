# Collection detail and background settings

Date: 2026-11-28

## Result and routes

`/app/collections/[collectionId]` now uses the available content width with the name
at the top left and the settings gear at the top right. Created/Updated dates sit
below the name; Updated includes the latest committed inventory change. The header
has two large totals: card quantity and estimated value. Daily direction uses the
same complete Scryfall/UTC-boundary comparison as the overview. Missing/partial
comparisons never invent a trend. Provider, observation times and missing/stale
coverage remain available on value focus/hover.

Removed the introductory copy, old summary and observation panels, header CSV
buttons, and inline editing/lifecycle controls. The existing inventory/history/import
navigation, filters, structured/gallery editing and analytical groups remain.

The settings dialog contains name/description editing, a background picker, CSV
actions and confirmed Archive/Restore/Delete. It respects collection capabilities;
archived collections must be restored before editing. Cancel discards drafts, errors
keep them available, and keyboard focus returns to the appropriate trigger after
dismissal or nested confirmation.

Backgrounds are shared collection metadata. Choose the default, a curated site asset,
or a searched catalog printing/face with a preview. The curated list starts empty.
Catalog search uses the existing authenticated bounded endpoint with cancellation,
pagination, a 120-choice UI ceiling and safe original image URLs. Exact face selection
prefers art crop, with normal image fallback. The saved backdrop also applies to
history and import. Retired/withdrawn/broken images fall back to the default; a scrim
keeps content readable. Existing cover-printing data is preserved.

## Files changed

- Collection detail `page.tsx` and new `[collectionId]/layout.tsx`.
- New `components/collections/collection-detail-header.tsx`, `collection-settings.tsx`,
  `collection-background-picker.tsx`, `collection-background.tsx` and
  `collection-detail.module.css`; removed the obsolete inline editor from `collection-list.tsx`.
- Shared `components/shell/page-frame.tsx`/CSS adds full-width and title-metadata slots;
  `packages/ui/src/icon.tsx` adds the settings gear.
- Collection `actions.ts`, `backgrounds.ts`, `data.ts`, `overview.ts`, `parse.ts`,
  `preview.ts`, and `types.ts`. Detail reads are deduplicated per React server request.
  The Trade Binder static fixture demonstrates a saved catalog background.
- Database function constants and regenerated `lib/supabase/database.types.ts`.
- New settings action/UI tests, `e2e/collection-settings.spec.ts`, and database suite
  `770_collection_settings_backgrounds.test.sql`. Updated preview assertions for the
  new header and added detail valuation assertions to database suite 760.
- Canon 1.0.20: numbered sources 03, 06, 09 and 13, changelog, combined copy and manifest.
- `docs/collection-backgrounds.md` documents future curated-image publication.

## Database migration and authorization

Applied `20261128020000_collection_settings_backgrounds.sql` to local Supabase.
No reset or inventory mutation was performed.

- Adds four background fields to workspace-scoped `public.collections`, source-shape
  constraints and foreign keys.
- Adds private `app_private.collection_backgrounds` publication configuration with
  RLS enabled and all client/service-role privileges revoked. No permissive policy.
- Adds private `collection_background_json(uuid)`, denied to client roles.
- Adds authenticated-only `collection_settings_update(...)`. It locks an active
  collection, verifies admitted editor access, the explicit workspace and exact
  `updated_at`, validates an available background, then updates metadata and selection
  atomically. Failure leaves the previous settings intact.
- Extends `collection_detail` with the resolved selection, at most 100 published
  options and nullable daily value. Its authorization and deck-source deletion guard
  are retained. Inventory, device and public API contracts remain unchanged.

## Validation

- `supabase migration up --local`: applied the new migration.
- `npm.cmd run db:types` and `db:types:check`: generated and verified against local
  Supabase with the inherited alternate `TALENCE_DATABASE_URL` removed for those commands.
- Web and UI TypeScript checks passed. Scoped ESLint and Prettier passed.
- Focused web Vitest: 64 tests passed across settings actions/UI and existing
  collections overview/data/actions/UI. A test initially mutated a shared static
  fixture; the test now clones it and its complete file passes.
- Database suites 760 and 770: 68 assertions passed. Coverage includes workspace and
  viewer denial, editor permission, default/site/exact-face persistence, publication
  visibility, unsafe URLs, stale edits, atomic failures, cover preservation, archived
  state, withdrawn/retired fallback and detail daily valuation.
- Existing database suites 300, 320, 340 and 420: 114 assertions passed, covering
  schema/surface, lifecycle/ledger, two-workspace RLS and deck-source guards.
- Desktop/mobile Playwright checks passed for the new header/settings, artwork search,
  cancel/save, background on inventory/history, nested lifecycle confirmation, keyboard
  focus, overflow and Axe accessibility. Overview and existing inventory/history/CSV
  scenarios also passed; one duplicate mobile HTTP-only test is intentionally skipped.
- Canon manifest, architecture guard, secret scan and `git diff --check` passed.

Preview screenshots (deterministic fixtures, external card images stubbed):

- `.talence/previews/collection-detail-desktop.png`
- `.talence/previews/collection-detail-mobile.png`
- `.talence/previews/collection-settings-desktop.png`
- `.talence/previews/collection-settings-mobile.png`

Static preview saves exercise UI interaction only. PostgreSQL tests verify real
persistence, readback and authorization without leaving test data behind.

## Setup and open issues

No further local setup is required. Curated assets can be added later using the
publication guide; catalog backgrounds are usable now. Hosted deployment requires
the normal application/migration release process and was not performed in this task.

The broader existing `330_phase_3_import_summary_export_retention.test.sql` suite has
three open failures (51/54 assertions passed): filtered inventory count expected 1
but returned 2; an owned-quantity range returned no first item; and retention expected
its fixture to be the first global candidate but received another due job from the
populated database. These assertions are outside the new settings/background path.
The suite and its production filter/retention functions were not changed in this task.
The settings/background checks have no open failures.
