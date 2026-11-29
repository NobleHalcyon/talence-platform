# Collection artwork and inventory browsing — 2026-11-28

## Result

Artwork search now searches card/printing/face names rather than the general catalog
query that also matched Jace-themed set names. It requires every name token, ranks
exact/prefix matches first, prefers English representatives and groups known repeated
illustrations. Both faces and distinct alternate art remain selectable. Typing is
debounced, earlier requests are cancelled, and More artwork continues bounded results.
Two-letter prefixes avoid an expensive substring scan on the populated local catalog.

Saving a background applies the same selected image to collection routes and its card
on `/app/collections`. Both use the individual card view's shared 6px blur/overscan,
with readable scrims and unavailable-image fallback.

The collection settings gear now sits beside the name. Inventory search shares Catalog's
500ms typing behavior, Enter handling, filter UI and database text/metadata matching.
Sort applies immediately on the right beside table/grid/chart view icons. Select All
moved into the table header. Rows use uppercase Set and separate Collector number
columns, adjacent language/condition/foil-or-etched pills, and compact prices whose
observation time, source, ingestion, stale state and row total remain accessible on
hover/focus. Exact owned balance selection and immutable quantity/bulk actions remain.

## Files changed in this phase

- `apps/web/app/api/catalog/artwork/route.ts`; `features/catalog/artwork-model.ts`,
  `artwork-data.ts`, `preview.ts`: authenticated bounded artwork reads, parsing and previews.
- `apps/web/components/collections/collection-background-picker.tsx`,
  `collection-background.tsx`, `collection-artwork.module.css`, `collection-list.tsx`;
  `features/collections/types.ts`, `parse.ts`, `preview.ts`: search/selection, shared
  background rendering and overview background data.
- `apps/web/components/collections/collection-controls.tsx`, `inventory-browser.tsx`,
  `collection-detail-header.tsx`, `collection-detail.module.css`, `collections.module.css`;
  `app/(authenticated)/app/collections/[collectionId]/page.tsx`: header and inventory layout.
- `apps/web/components/filters/progressive-filter-controls.tsx` and catalog/collection
  preview evaluators: shared text interactions and metadata filter behavior.
- `apps/web/components/shell/page-frame.tsx`, `page-frame.module.css`;
  `packages/ui/src/icon.tsx`, `styles/tokens.css`;
  `apps/web/components/catalog/unified-card.module.css`: reusable title action, icons and blur tokens.
- `apps/web/lib/database/contracts.ts`, `lib/supabase/database.types.ts`: RPC name/type contract.
- Web tests: `catalog-artwork-route`, `collection-artwork-picker`,
  `collection-inventory-browse`, `progressive-filter-controls`; browser scenarios:
  `collection-settings.spec.ts`, `collections-preview.spec.ts`.
- Database tests: `330_phase_3_import_summary_export_retention.test.sql`,
  `770_collection_settings_backgrounds.test.sql`, `780_catalog_artwork_search.test.sql`.
- Canon 03, 06, 09, 13, changelog, combined copy and manifest updated to 1.0.21;
  `docs/collection-backgrounds.md` updated with current selection/save behavior.

The workspace already contained earlier implementation changes; they were preserved.

## Migrations, functions and policies

Applied locally:

- `20261128030000_collection_artwork_search_and_covers.sql`: adds authenticated/admitted
  `catalog_artwork_search`; extends the existing authorized `collection_list` response
  with the same resolved background used by detail. No anonymous or service-role bypass.
- `20261128040000_collection_browse_alignment.sql`: reuses Catalog's matcher in
  `collection_filtered_valued_rows` and its indexed metadata evaluator from the existing
  shared rule function. Finish, condition and quantity still evaluate actual owned rows;
  canonical-row fallback covers imports awaiting projection refresh.

No new tables or RLS policies. Existing workspace checks, cursor binding, save concurrency,
inventory transaction functions and device contracts remain authoritative.

## Verification

- Web typecheck and UI package typecheck passed.
- Focused web test runs passed: 99 assertions across 10 files, then 31 across four
  collection/shared-filter files (the shared-filter suite was intentionally repeated
  after adding explicit Catalog/collection interaction parity coverage).
- Six database suites passed, 204 assertions: 320, 330, 340, 760, 770 and 780.
  They cover workspace isolation, lifecycle/ledger safeguards, saved backgrounds on both
  surfaces, admission, query bounds, ranking, alternate art, face selection and pagination.
- Desktop/mobile Playwright: 9 passed, 1 intentionally skipped duplicate HTTP-only test.
  Covered settings, artwork selection, background readback/blur, sorting, eager search,
  selection, quantity edits, all views, history/import/export, focus and responsive layout.
- Accessibility checks passed for the collection/settings flows and for real catalog
  artwork on the overview and collection page. Screenshots were inspected visually.
- Local populated-catalog probe: Jace about 52 ms, Ja about 198 ms, and
  Jace mind sculptor about 23 ms; Jace results contained the relevant named artwork.
  These are local observations, not a hosted performance guarantee.
- Scoped ESLint/Prettier, generated database type check, canonical manifest,
  architecture and secret guards passed.

The existing import fixture creates two five-copy balances, so its filter assertions
were corrected from one ten-copy balance. Its retention assertion now finds its own
job within the returned batch rather than assuming a global first position. Foil
availability was added to the fixture to prove that nonfoil holdings do not match a
foil filter just because the printing supports foil.

## Routes and screenshots

- `/app/collections`: shared saved artwork on the overview card.
- `/app/collections/[collectionId]`: revised header, controls and inventory rows.
- Collection settings: name-only artwork search and atomic Save changes.
- `/api/catalog/artwork`: private, uncached, quota-protected artwork lookup.

Local review images:

- `.talence/previews/collection-inventory-desktop.png`
- `.talence/previews/collection-inventory-mobile.png`
- `.talence/previews/collection-artwork-page-desktop.png`
- `.talence/previews/collection-artwork-overview-desktop.png`

## Setup and limits

No additional local setup is required. Hosted environments need the two new migrations
with the normal application deployment. Curated site backgrounds remain an empty,
publishable list until assets are supplied; instructions are in `docs/collection-backgrounds.md`.
Illustration grouping uses known IDs and safe image URL fallback; provider records without
illustration metadata can still show repeated artwork. Inventory retains all owned
printings rather than applying Catalog's representative/supplemental browse defaults.

No open implementation blockers. Browser checks used an isolated static preview;
PostgreSQL tests verified persistence and permissions with rolled-back fixtures.
