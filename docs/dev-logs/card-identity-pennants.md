# Card identity pennants and header layout

Date: 2026-11-26

## Changes

- Imported the six original SVGs from the supplied `talence-mana-identity-pennants.zip`
  into `apps/web/public/mana-identity/`. The archive README was treated as asset
  documentation, not as an additional implementation request.
- Added `apps/web/components/catalog/color-identity-pennants.tsx`: an accessible
  color-identity list in WUBRG order, with the supplied colorless pennant for an
  empty identity. Selection uses the full card identity rather than the current
  face's colors. Assets are 40 by 55px on desktop and 32 by 44px on phones.
- Updated `unified-card.tsx` and `unified-card.module.css`: pennants extend 6px over
  the panel's top-right edge, use 5px gaps, and leave a 5px trailing inset inside
  its border. The layout reserves space for five pennants and long names.
- Provider prices align right on the same row as the printing selectors on wide
  screens. They wrap below only when space is limited. The Printed/Oracle toggle
  sits in the information column, aligned with its name, mana, text, and legality
  fields. The card image starts alongside it without the old full-width toggle row.
- Card-page surfaces are 85% opaque. Structural borders/lines and legality
  outlines/slashes mix 10% black into their previous colors. Text, controls,
  provider icons, supplied pennant artwork, and the fixed art background retain
  their existing opacity.
- Updated existing assertions in `apps/web/e2e/unified-card.spec.ts`, canon
  03/09/13, changelog, combined copy, and manifest to version 1.0.15.

## Verification

- `npm run test:e2e --workspace @talence/web -- unified-card.spec.ts --workers=2`:
  14 checks passed across desktop and mobile. Verified WUBRG/colorless banners,
  spacing, edge placement, price-row alignment, image/toggle alignment, opacity,
  no horizontal overflow, existing selector/price behavior, and accessibility.
- Reviewed desktop and mobile screenshots of the five-color Reaper King header.
  Screenshots are in the ignored `apps/web/test-results/unified-card-muted-multico-*/`
  folders; other existing cases cover monocolor, two/three-color, and colorless cards.
- `npm run build` passed, including TypeScript checking and static generation.
- Web ESLint, changed-file formatting, canonical manifest, architecture, secret,
  release-hygiene, browser-bundle checks, and `git diff --check` passed.

## Database, routes, and setup

No migrations, database functions, policies, grants, APIs, or device contracts
changed. No database writes or external ingestion were needed.

Both Oracle entry links and `/app/catalog/printings/[printingId]` use the updated
unified view. Representative preview routes include Reaper King
`/app/catalog/printings/e960ff2c-1863-40cb-9ebf-49e2ea5480dc` and Doubling Season
`/app/catalog/printings/c7e71299-98f6-494e-b187-8d22ce5f50af`.

No manual setup or environment changes are required. No deployment was performed.
No deviations or open blockers.
