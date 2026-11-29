# Card-page visual refinement — 2026-11-26

## Changes and files

- `apps/web/components/catalog/unified-card.tsx` and its CSS module: vivid
  top-centered WUBRG sunburst, fading into the regular canvas near 20% of page
  height (bounded to 20–44rem). The effect scrolls with the page. Artifact
  texture and the new `public/textures/constellations.svg` share its mask.
- Back is outside the 50%-white name header. Smaller set/language pills keep
  full option names while truncating long closed selections. The finish slider
  is alongside them; the three provider prices retain their placement.
- The image and information share a surface. Transparent-corner PNGs have no
  added image frame. Printed/Oracle is a toggle on desktop as well as mobile.
- `card-legalities.tsx`: format-name pills replace the table. Legal is green,
  banned/not legal red with a slash behind the readable label, and restricted
  amber. Hover/focus exposes the exact status.
- `printing-price-row.tsx`: hovering a row or focusing its link opens a bounded
  image preview. The row, link, and preview navigate to the same exact printing
  and finish. Escape and scrolling dismiss previews; touch opens the link
  directly. Image URLs load on demand rather than fetching every row's image.
- `packages/ui/src/segmented-control.tsx`, `index.ts`, and
  `primitives.module.css`: reusable sliding radio control with arrow/Home/End
  navigation, unavailable options, roving focus, and reduced-motion support.
  `card-image.tsx` adds an optional unframed presentation.
- Catalog `types.ts`, `parse.ts`, and `card-detail.ts` expose retained PNG and
  art-crop URLs, parse price-row images, and define vivid ordered gradients.
  `preview.ts` / `card-detail-preview.ts` extend explicit local preview data.
- Updated affected UI/browser/database tests, root README, and canon 1.0.10
  (03/06/09/13, changelog, combined copy, manifest).

## Migration and access

`20261126040000_printing_price_previews.sql` updates the existing
`catalog_card_all_prices` RPC with nullable `imageUri` from the exact printing's
first face. PNG is preferred, followed by normal/large/small images. Admission,
active-record checks, English-first grouping, finish rows, bounds, and grants
are preserved. No tables, policies, or mutation functions were added. Device
contracts and generated database signatures are unchanged.

The migration is applied to local Supabase. The existing development server
uses this local database and remains running. Hosted environments require
this migration and a normal web deployment; none was performed here.

## Data verification

Local admitted-role calls, parsed through the application's TypeScript parsers,
confirmed Ravnica Doubling Season (`c7e71299-98f6-494e-b187-8d22ce5f50af`) has:

- Original printed type and wording, distinct from current Oracle wording.
- A transparent-corner PNG and an art-only Scryfall crop.
- 30 English-first price rows with exact-printing preview images.

The local catalog retains **557,554 art-crop URLs**. Original wording still
depends on provider coverage; it is never fabricated from Oracle text. The
existing MTGJSON refresh supplies these fields; no worker change or additional
bulk refresh was needed in this phase.

## Verification

- Supabase suite 720: **62 assertions passed**, including admission, metadata
  publication, price/history invariants, exact preview image selection, and
  missing images. Generated database types are current.
- Full web suite: **308 passed** (52 files). Shared UI: **12 passed**, including keyboard
  selection/focus and unavailable finish options.
- Playwright: **8 passed** across desktop and Pixel 7, including printing/finish
  navigation, hover and keyboard previews, touch, original text, legality pills,
  gradient bounds, overflow, and axe accessibility checks.
- Production Next build, TypeScript, web/shared-UI lint, database lint, schema
  and generated-contract checks, and **7 contract tests** passed. Canon manifest,
  architecture, repository secret scan, and production browser-bundle scan
  (40 assets), Prettier, and `git diff --check` passed.

Commands included `npx supabase migration up --local`, `npx supabase test db
supabase/tests/database/720_unified_card_details.test.sql --local`,
`npm run db:types:check`, `npm run db:lint`, web Vitest with the forks pool,
`npm run test --workspace @talence/ui`, `npx playwright test
e2e/unified-card.spec.ts --workers=2`, web/UI lint, `tsc --noEmit`, an isolated
Next production build, `npm run test:contracts`, and the repository guards.
Database commands explicitly used local Supabase with the inherited hosted
worker connection removed. Build/test artifacts used `.next/preview`; the
normal development route-type import was restored afterward.

Screenshots were visually inspected under `apps/web/test-results/unified-card-*/`:
`constellation-header.png`, `legality-pills.png`, `printing-preview.png`, and
the card/history/price views. They use the explicitly labeled static preview;
actual database metadata was checked separately. The in-app browser had no
connection, so repository Playwright supplied browser verification.

The route remains `/app/catalog/printings/[printingId]`; legacy Oracle links
continue to resolve into it. No local manual setup remains. Restricted formats
use amber to distinguish their actual status from both legal and banned; very
long mobile tables do not stretch the decorative effect beyond 44rem.
