# Card layout and catalog search - 2026-11-26

## Behavior

The back link is now inside the main panel, directly above the name: 12px text,
zero margin, no button background or border, and only 5px vertical padding.
Provider prices align with the top-right corner. Printing selectors and the
sliding finish control are about 30% smaller (26px tall on desktop, 32px on
coarse pointers). A centered 1px divider separates the header from the card
image and text. The image is 85% of its previous size. Legality pills follow
the text viewer inside the same main panel.

White is now ivory, black is near-black purple, and identities with three or
more colors use a muted WUBRG palette. Artifact stone has coarse relief and
fractures instead of fine linen-like grain. The fixed art background, 48%
viewport fade, constellation artwork, and 90% opaque panels remain in place.

Catalog search submits after 500ms without typing. Enter submits immediately;
clearing restores browse. It preserves filters, scope, sorting, view, and page
size and resets pagination. IME composition and one-character queries wait.
Older responses do not overwrite newer typing, and browser Back restores the
URL query. Automatic searches replace the history entry without scrolling or
losing focus. Collection search remains explicitly submitted.

The SQL full-text matcher already required both words, but its independent
trigram fallback admitted unrelated names. Trigram matching now applies only
to single-word queries; multiword queries retain full-text conjunction and
normalized name prefixes. The populated local catalog check for `Esper
Sentinel` dropped unrelated Sentinel/Esper matches. Matching still includes
rules text and faces, so a different card containing both words can qualify.

Price tooltip positioning also now respects viewport edges and can move below
the trigger when there is insufficient room above. Hidden tooltips no longer
widen mobile pages. Escape dismisses them.

## Files

- `apps/web/components/catalog/unified-card.tsx` and
  `unified-card.module.css`: compact continuous layout and inline legalities.
- `apps/web/features/catalog/card-detail.ts` and
  `apps/web/public/textures/stone.svg`: identity palette and stone texture.
- `packages/ui/src/segmented-control.tsx`, `overlays.tsx`, and
  `primitives.module.css`: shared compact segmented control and bounded tooltips.
- `apps/web/components/filters/progressive-filter-controls.tsx`: debounced
  catalog search with preserved input and navigation state.
- `apps/web/features/catalog/preview.ts` and `card-detail-preview.ts`:
  conjunctive preview matching and public Reaper King metadata for visual QA.
- Updated card-detail/filter unit tests and catalog/unified-card browser tests.
- Updated the existing catalog browse SQL regression and added
  `supabase/tests/database/730_catalog_conjunctive_search.test.sql`.
- Updated `docs/catalog-filtering.md`, canon 1.0.12 (03/09/13, changelog,
  combined reading copy, manifest), and this log.

## Database and setup

Migration `20261126050000_catalog_conjunctive_search.sql` replaces
`app_private.catalog_query_matching_printings(text)` and invalidates the
derived catalog count cache. Public RPC signatures, grants, tables, policies,
and device contracts are unchanged. It was applied to the validated local
Supabase database and recorded in migration history. Database fixtures roll
back; the populated catalog was not reset. Generated public types are current.

No manual local setup remains. Hosted rollout requires the new migration and
normal web deployment; this change did not deploy to hosting.

## Verification

- Focused web unit tests: 32 passed, including debounce timing, immediate
  submission, filters, composition, stale responses, clearing, and unmount.
- Shared UI tests: 12 passed.
- Database regression: 10 checks passed for Oracle/printing/face conjunction,
  reversed words, capitalization/spacing, prefixes, single-word typo tolerance,
  access restrictions, admitted browse, and cached counts.
- Browser tests: 14 desktop/mobile scenarios passed, including search without
  Enter, no partial-word results, browser Back, input focus, top-right prices,
  compact layout, inline legalities, tooltip bounds/Escape, printing navigation,
  fixed backgrounds, mobile overflow, and axe checks.
- Web ESLint, TypeScript, repository formatting, and the isolated production build passed. Canon
  validation (32 files), architecture checks, the repository secret scan,
  browser-bundle secret scan (40 assets), and `git diff --check` passed.

Commands include focused `npm run test --workspace @talence/web --
tests/progressive-filter-controls.test.tsx tests/card-detail.test.ts
tests/catalog-ui.test.tsx`, `npm run test --workspace @talence/ui`,
`npx playwright test e2e/unified-card.spec.ts e2e/catalog-filtering.spec.ts
--workers=2`, `npm run lint --workspace @talence/web`,
`npx tsc --noEmit -p apps/web/tsconfig.json`, and the isolated Next build.
Database validation used `pg` with `readLocalSupabaseStatus()` and the new
transactional pgTAP file. Database type checking explicitly cleared the
inherited database URL and selected local Supabase.

The full database suite was not run against the populated local catalog because
older browse fixtures assume an empty database. The dedicated regression is
isolated and does not depend on catalog size. Browser QA used repository
Playwright because the in-app Browser binding was unavailable.

## Screenshots and routes

Screenshots are under `apps/web/test-results/` in the corresponding desktop and
mobile test directories: `multicolor-artifact.png`, `constellation-header.png`,
`legality-pills.png`, `card.png`, `history.png`, and `all-prices.png`.

Visual checks covered `/app/catalog`, Reaper King at
`/app/catalog/printings/e960ff2c-1863-40cb-9ebf-49e2ea5480dc`, and Doubling Season
at `/app/catalog/printings/c7e71299-98f6-494e-b187-8d22ce5f50af`, with isolated
preview fixtures on port 3100. The user's development server on port 3000
remains running. No open implementation blockers remain.
