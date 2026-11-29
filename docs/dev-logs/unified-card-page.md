# Unified card page — 2026-11-26

Oracle and exact-printing routes now share one card page. The existing Oracle
URL resolves a representative and redirects to `/app/catalog/printings/[id]`.
Catalog images, links, and displayed prices now describe that same printing.
No iconic-printing ranking is available in the imported sources.

## Behavior and files

- Routes: `apps/web/app/(authenticated)/app/catalog/cards/[cardId]/page.tsx`
  and `printings/[printingId]/page.tsx`; the retained `/prices` route links
  back to the card. Removed the old separate detail views from
  `components/catalog/catalog-detail.tsx`.
- `components/catalog/unified-card.tsx` and its CSS module: Back above the
  name; initialized set/collector/language pills; icon-only prices; image
  and synchronized face text; Printed/Oracle columns at 1280px and a toggle
  below; legalities, rulings, price chart, and English-first finish rows.
- `provider-price.tsx`, `card-price-chart.tsx`: accessible source/type/date
  tooltips, real comparison arrows, three independently selectable chart
  series, 30/90/365-day ranges, foil/nonfoil/etched controls, and a concise
  English-history caveat for foreign selections. Mobile chart coordinates
  keep labels readable. Shared `packages/ui/src/overlays.tsx` and
  `primitives.module.css` add tooltip alignment to keep prices near edges usable.
- `features/catalog/card-detail.ts`, `card-detail-data.ts`, and
  `card-detail-preview.ts`: bounded response parsing, admitted server reads,
  source mappings, WUBRG gradients, language labels, and explicit static
  preview fixtures. `data.ts`, `preview.ts`, and `catalog-results.tsx` use
  exact-printing display prices/links instead of grouped price floors.
- `public/providers/`: official site favicons and source attribution.
  `public/textures/stone.svg`: native SVG texture. Enchantment starfield is CSS.
  The existing mana asset route now supports numeric, tap/untap, hybrid, and
  Phyrexian symbols needed by card text.
- Worker `card_details.py`, `price_importer.py`, and `integrations.py` stage
  MTGJSON original wording/rulings with pricing. Worker version is 0.2.12.
  Five-part split cards and million-mana cards are covered.
- Updated generated `database.types.ts`, root/worker READMEs, catalog-filter
  documentation, and canon 1.0.9 (03/06/07/09/13/15, changelog, combined copy,
  and manifest). Device contracts and SQLite snapshot schema are unchanged.

## Migration and invariants

`20261126030000_unified_card_details.sql` adds:

- `public.catalog_printed_faces`, its admitted-reader RLS policy, and private
  `card_details_stage`; no direct human/service-role table writes.
- Worker-only `stage_card_details` and the `publish_card_details` trigger.
  Exact printing/face IDs are required; metadata publishes atomically with
  successfully validated prices. Failure/cancellation removes staging.
- Private `card_market_prices` and a supporting price-series index.
- Admitted-only `catalog_unified_detail`, `catalog_card_market_data`, and
  `catalog_card_all_prices` RPCs, with bounded ranges, payloads, and pagination.

TCGplayer uses TCGCSV Market, Card Kingdom uses MTGJSON retail, and Scryfall
uses its USD estimate. Buylist and other TCGplayer metrics are never substituted.
The comparison baseline is the latest observation at or before the older of
the previous distinct observation and 24 hours before the latest observation.
Missing baselines/unchanged values have no arrow; missing prices remain absent.
Foreign history uses only the same Oracle/set/collector-number English
counterpart with the selected finish. Current header prices stay exact.

## Local data verification

The migration is applied to local Supabase. A bounded MTGJSON daily refresh
succeeded with run `38fa7fb2-cd6e-472d-81b4-ed47d26a43e0`, publishing:

- **489,575** exact printed-face records;
- **444,334** records with original wording;
- **318,127** records with rulings.

The source yielded 490,065 metadata rows; only known exact catalog faces enter
publication. Existing prices deduplicated: 766,840 normalized price rows seen,
zero new observations. The successful import took approximately 4m21s.
The two earlier attempts failed safely on the five-part face and million-mana
cases; fixes and regression tests are included. Their attempts remain in Logs.

Real admitted-role calls passed through the TypeScript parsers for +2 Mace,
Doubling Season, and Lightning Bolt. All three provider quotes were returned
for their applicable finishes. Doubling Season has original text and five
rulings; +2 Mace has no original wording in this feed and displays that honestly.
The three bounded detail/market/all-prices calls took 17–22 ms per sampled card
on warm local reads (initial uncached reads were 419–725 ms).

## Validation

- Focused Supabase suites 700/710/720: **151 assertions passed**, including
  RLS/admission, private writes, stage cleanup, publication, high mana values,
  exact source/type/finish mapping, baseline selection, English fallback,
  missing-versus-zero, pagination, and inactive/suspended access.
- Web Vitest: full 52-file run plus focused reruns after fixes; **308 tests
  covered and passing**. The final affected-file run passed 37 tests.
- Shared UI: **11 passed**. Contract tests: **7 passed**; schema/OpenAPI/SQLite
  validation and canonical contract drift checks passed.
- Offline worker: **141 passed**, three disposable-database integration tests
  deselected; inherited hosted database URL cleared. Network tests use fixtures.
- Playwright: **8 desktop/mobile scenarios passed across the runs**, covering
  catalog filtering, detailed observations, unified selectors, face/text layout,
  foil/English history, navigation, viewport width, and axe checks. The final
  unified-page run passed all four scenarios after the heading-order fix.
- Production Next build in isolated `.next/preview` passed, including TypeScript.
  Web/UI lint, UI types, Ruff check/format, and mypy passed.
- Local database lint and generated type comparison passed. Canon manifest,
  architecture guard, secret scan, and built-browser secret scan (40 assets) passed.

Screenshots were inspected under `apps/web/test-results/unified-card-*/`:
`card.png`, `history.png`, `all-prices.png`, and `language-finish.png` on desktop
and Pixel 7. These use the explicit static preview; real ingestion and RPCs were
verified separately. The in-app browser was unavailable, so repository browser
tests supplied visual/accessibility verification.

## Setup and limitations

The existing development server is left running. Hosted environments still need
the migration, web/worker deployment, and a MTGJSON daily refresh to populate
printed fields/rulings. No hosted deployment or persistent worker was started.
Existing schedule/worker setup is documented in the root README.

Original wording depends on provider coverage and is not synthesized from Oracle
text. There is no imported iconic-printing rank. History charts display retained
observations only; the optional 90-day backfill has not been run. A single known
observation produces a point and no invented trend. Collection/deck valuation
continues to use Scryfall estimates.

The full older database suite assumes a disposable catalog and was not rerun
against this populated local database. Focused invariants, offline worker tests,
and real admitted-role reads cover the change without resetting user data.
