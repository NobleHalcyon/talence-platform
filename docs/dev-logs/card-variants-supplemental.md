# Card variants and supplemental catalog scope - 2026-11-26

## Result

Collector-number selectors grow to fit their number and treatment label. Provider
metadata distinguishes Galaxy foil, Surge foil, Etched, Thick stock, borderless,
showcase, and other supported treatments. The Printed/Oracle toggle is aligned
with the main heading above the image/text row. Missing originals disable Printed
and leave Oracle available. A Real Handful #373 now resolves its original type and
wording from MTGJSON's explicitly linked, same-art #87 printing; its Oracle text
remains separate. The source is disclosed on the Printed control.

Two/three-color backgrounds use richer midtones; four/five-color backgrounds use
a quieter palette. Colors blend horizontally without diagonal bands or solid
plateaus, then fade smoothly into the fixed card art within the existing 48% of
viewport height. White remains ivory and black remains near-black purple.

The catalog now has a **Show supplemental cards** checkbox beside its quick
filters, off by default. It uses the existing `nondefault=1` query parameter and
persists through search, filtering, reload, and browser navigation. Advanced
filters and the removable active chip operate the same setting. The sort-control
row also wraps on narrow screens.

Default browse excludes art inserts, pack-front layouts, silver/acorn cards,
nonplayable funny-set cards, per-printing playtest tags, memorabilia, and the
existing token/emblem/oversized exclusions. Digital inclusion stays separate.
This does not remove records, direct detail links, prices, or collection holdings.
Playable funny-set cards and playable Secret Lair Artist Series cards remain
ordinary results.

Verified against the populated local catalog:

| Query               | Default count | Supplemental enabled |
| ------------------- | ------------: | -------------------: |
| 17-Year Cicadas     |             0 |                    1 |
| 1996 World Champion |             0 |                    1 |
| A Girl and Her Dogs |             0 |                    1 |
| Saw in Half         |             1 |                    1 |

The two reported exceptions had different provider classifications: Celebration
Cards uses `set_type=memorabilia`; Mystery Booster 2 uses `set_type=masters` but
A Girl and Her Dogs has `promo_types=[playtest]`. Classification uses metadata,
not name exceptions. The latter tag was also verified against the
[Scryfall card endpoint](https://api.scryfall.com/cards/40a5e12b-9fe9-40ee-8114-08241668765c).
Original-text and treatment fields follow the
[MTGJSON card model](https://mtgjson.com/data-models/card/card-set/).

## Files

- Card UI/data: `apps/web/components/catalog/unified-card.tsx`,
  `unified-card.module.css`, `catalog.module.css`;
  `apps/web/features/catalog/card-detail.ts`, `card-detail-preview.ts`,
  `fixtures/card-variants.json`; shared `packages/ui/src/segmented-control.tsx`.
- Catalog filters: `apps/web/components/filters/progressive-filter-controls.tsx`
  and its CSS module; `apps/web/features/catalog/preview.ts`.
- Worker: `services/catalog-worker/src/talence_catalog/card_details.py`,
  `price_importer.py`, and `normalize/card.py`.
- Regression checks: worker `test_card_details.py`, `test_normalize.py`; web
  `card-detail.test.ts`, `progressive-filter-controls.test.tsx`; Playwright
  `unified-card.spec.ts`, `catalog-filtering.spec.ts`; database tests 740 and 750.
- Generated database types, `docs/catalog-filtering.md`, and canon 1.0.13 sources
  03/06/07/09/13, changelog, combined reading copy, and manifest.

## Database and ingestion

- `20261126060000_card_variant_metadata.sql`: adds bounded MTGJSON variation,
  illustration, treatment, full-art, and textless metadata to printed faces;
  replaces `stage_card_details`, `publish_card_details`, and
  `catalog_unified_detail`. Existing admission, grants, RLS, and atomic publication
  remain in force. There are no new tables, policies, or public RPC signatures.
- Missing originals resolve only through reciprocal provider variation IDs,
  matching non-null illustration ID, face/name, set, language, and Oracle identity.
  All candidate original fields must agree; exact fields take priority. Inactive,
  foreign, different-art, conflicting, or textless candidates cannot supply text.
  Exact stored originals remain unchanged; the response includes provenance.
- `20261126070000_catalog_supplemental_defaults.sql` backfills funny, art, pack
  front, and silver-border exclusions.
- `20261126080000_catalog_playtest_memorabilia_defaults.sql` backfills playtest
  tags inside ordinary sets and memorabilia. Both scope migrations refresh the
  derived printing-filter projection and invalidate derived count caches.
- The Scryfall normalizer maintains the same exclusions on later imports,
  including per-printing `promo_types=playtest` and `security_stamp=acorn`.
- `20261126090000_publish_playtest_scope.sql` applies newly published MTGJSON
  playtest tags atomically to default browse and refreshes derived filters only
  when classification changes. Failed or skipped older metadata cannot hide cards.
- The MTGJSON source key advances to `details-v2`. A real local MTGJSON refresh
  completed and populated the variant metadata; existing price observations
  deduplicate. All four migrations were applied to the validated local Supabase
  database, without resetting the populated catalog.

## Verification

- 70 focused web unit tests passed across card detail, query/data/filter routing,
  catalog UI, and progressive controls.
- 69 fixture-backed worker tests passed for normalization, printed metadata,
  and pricing; Ruff and mypy passed.
- 91 pgTAP checks passed across tests 720, 740, and 750, including admission,
  atomic publication, original-text recovery guards, and default/opt-in counts.
- 20 Playwright checks passed across desktop and mobile card/catalog flows.
  Screenshots were reviewed for Abaddon, Reaper King, A Real Handful, and the
  supplemental control. An external image load exceeded the original five-second
  image assertion once; the bounded image wait was increased and the suite passed.
  Screenshots wait for hydration/images to avoid capturing loading or caret-hiding
  artifacts.
- TypeScript, web/UI ESLint, production build, generated database types, formatting,
  canonical manifest, architecture, secret, and release-hygiene checks passed.
  Typechecking was rerun successfully after the build finished replacing generated
  Next route types.

Commands include `npm run build`, `npm run typecheck`, focused web Vitest and
Playwright commands, `node scripts/python.mjs -m pytest ...`, Ruff/mypy,
`npx supabase test db ...`, `node scripts/generate-database-types.mjs --check`,
and the repository's canon/architecture/secrets/release guards. Database-dependent
commands explicitly used local Supabase; the inherited hosted database URL was
not used for these changes.

## Routes and remaining setup

- `/app/catalog`: supplemental records hidden; enable the checkbox or use
  `?nondefault=1` to include them. Search and other filters still apply.
- `/app/catalog/printings/1bc45d25-b74e-4a59-a00d-0db53651386c`: A Real Handful #373,
  labeled Galaxy foil, with original text available.
- `/app/catalog/printings/a78ab8fe-4499-4860-87d3-f8707398c00c`: Abaddon #171 and its
  distinct foil-treatment choices; smooth blue/near-black/red background.

No local manual setup remains. Hosted deployment requires the migrations, updated
worker, and one MTGJSON daily/history refresh to populate variant metadata.
No hosted database changes or deployment were performed. No open blockers.
