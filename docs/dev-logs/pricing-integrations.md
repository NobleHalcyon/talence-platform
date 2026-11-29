# MTGJSON, TCGCSV, and price history

Date: 2026-11-26 (America/Chicago)

## Delivered

- Admin Integrations now includes MTGJSON daily prices, an optional MTGJSON
  90-day history backfill, and TCGCSV Magic prices, each with manual Sync and
  attempt logs. Daily price scopes support daily/weekly schedules; the backfill
  stays manual.
- Successful Scryfall, MTGJSON, and TCGCSV refreshes retain immutable price
  observations with feed, marketplace, price type, currency, finish, original
  observation date/time, ingestion time, and import provenance. Missing values
  remain absent, actual zero remains zero, and repeats deduplicate. Provider
  corrections append without overwriting the earlier amount.
- Printing detail links to `/app/catalog/printings/[printingId]/prices`, with
  source/type/currency/finish/date filters and bounded pagination. Shared table
  primitives stack records on mobile so prices remain visible.
- MTGJSON retail/buylist and TCGCSV market/low/mid/high/direct-low metrics are
  separate. Scryfall remains the source for current collection/deck estimates,
  sorting, and robot snapshots. No condition adjustment or currency conversion
  is inferred.

## Files changed in this phase

- `supabase/migrations/20261126020000_pricing_integrations_and_history.sql`;
  `710_pricing_integrations.test.sql`; the status-row expectation in
  `700_integration_administration.test.sql`.
- Worker `provider/pricing.py`, `price_importer.py`, `integrations.py`,
  `tests/test_pricing.py`, and README.
- Web `features/pricing/`, printing `prices/page.tsx`, catalog
  `price-history.tsx`/CSS, the printing-detail link, and optional PageFrame copy.
- Integration dataset metadata/parsing/previews, Status, Scheduler, and Logs;
  generated `lib/supabase/database.types.ts`.
- Shared `packages/ui/src/data-layout.tsx` and `primitives.module.css`: extract
  the existing admin stacked-table layout into an optional shared mode used
  by both admin and pricing tables.
- Web `tests/price-history.test.ts`, `e2e/price-history.spec.ts`, and updated
  `e2e/admin-integrations.spec.ts`.
- Root/worker README, production setup, numbered canon 03/06/07/09/13/15,
  changelog, combined copy, manifest (1.0.8), and this log.

Existing unrelated working-tree changes were preserved. No commit or hosted
deployment was made.

## Database and worker behavior

The migration adds `public.price_observations`, with default-deny grants, RLS
policy `price_observations_admitted_read`, and a mutation-rejection trigger.
Human reads go through the admitted-user `catalog_price_history` RPC, restricted
to active printings and at most 100 rows plus a pagination lookahead. Both human
and service roles lack direct history writes.

Worker ingestion uses private `price_import_stage` and `begin_price_import`,
`prepare_price_import`, `stage_price_import`, and `finish_price_import`.
Publication is one transaction after complete source validation; terminal
attempts purge staging through `cleanup_price_import_stage`. Scryfall inserts
and replacements capture history in their existing transaction through
`capture_scryfall_price_history`. `price_observations_immutable` rejects changes
to published observations. Schedules/queue/status/log functions accept the new
scopes; schedule RLS and authorization remain workspace-scoped.

MTGJSON gzip downloads verify published SHA-256 checksums, metadata generation,
and final source markers. Streaming parsing and a temporary SQLite exact-ID
crosswalk keep memory bounded. Shared product IDs and etched/alternative-foil
identifiers retain their cardinality; names never establish price identity.
TCGCSV checks its build marker before accessing Magic category 1 groups and
prices, then rechecks it before publication. Both adapters use allowlisted
HTTPS redirects, a contact-bearing User-Agent, at least 110 ms spacing, bounded
retries/downloads/batches, and verified per-build file caching. Ordinary browsing
reads the database; provider calls never run in browser code or web requests.

## Local import results

Applied the migration to the verified local Supabase instance, seeded existing
Scryfall observations, then queued and completed one real import from each new
daily feed using a finite `work-queue --limit 2` pass:

| Feed                    | New observations | Distinct printings | Provider observation          |
| ----------------------- | ---------------: | -----------------: | ----------------------------- |
| Scryfall migration seed |          369,775 |            115,252 | Nov 25, 2026 22:22:43.605 UTC |
| MTGJSON                 |          749,402 |            111,779 | Nov 25, 2026 (day precision)  |
| TCGCSV                  |          700,652 |            102,583 | Nov 26, 2026 20:05:59 UTC     |

Total retained: **1,819,829 observations**, approximately **640 MB including
indexes**. MTGJSON offered 766,840 normalized observations; 8,203 did not match
the catalog's exact printing/finish, and 9,235 were duplicates. TCGCSV offered
and wrote 700,652. Unmapped source products never enter normalization counts.
MTGJSON's retained values include 83,396 buylist observations, kept separate
from retail and valuation.

Both attempts succeeded, staging is empty, and an admitted-role RPC read for
printing `f6555d1f-d4cf-41f7-99d3-88fd53e75457` returned 11 observations spanning
all three feeds. The active catalog remains
`mtg-20261125T222243Z-372850a4-s1`, with 369,775 default current prices.

## Validation

- `npx supabase migration up --local`: applied successfully.
- `npx supabase test db supabase/tests/database/700_integration_administration.test.sql supabase/tests/database/710_pricing_integrations.test.sql --local`:
  **91 passed**. Covers admission/RLS, schedule limits, immutable history,
  exact identity, null rejection, mixed-batch rollback, sync switches, atomic
  publication, failed-stage cleanup, overlapping backfill/correction behavior,
  estimate preservation, filters, pagination, and suspended readers.
- Web Vitest with `--pool=forks --maxWorkers=1 --no-file-parallelism`:
  **290 passed / 51 files**. Shared UI suite: **11 passed**.
- Offline worker pytest (`-m "not integration"`, inherited database URL cleared):
  **133 passed**, three destructive/disposable-database integration tests
  deselected. Network tests use fixtures/mocks, including both providers,
  changed builds, cache integrity, invalid JSON, retries, and identity mapping.
- Playwright `admin-integrations.spec.ts price-history.spec.ts`:
  **6 passed**, desktop/Pixel 7, including source/type filtering, navigation,
  responsive width, mobile price visibility, and axe accessibility checks.
- Production build (isolated `.next/preview`), workspace/admin TypeScript,
  web/UI ESLint, Ruff check/format, and mypy passed.
- Database lint and generated type comparison against local Supabase passed.
- Contract schema/OpenAPI/SQLite validation and **7 contract tests** passed.
- Canon manifest, architecture guard, secret scan, browser-bundle secret scan
  (39 built assets), production security-header smoke test, and whitespace
  checks passed.

Visually inspected desktop/mobile screenshots under `apps/web/test-results/`:
`price-history-*/price-history.png` and `admin-integrations-*/status.png`;
Scheduler/Logs captures are alongside the admin results. Screenshots use the
explicit read-only static preview. Real ingestion and admitted RPC reads were
verified separately against local PostgreSQL. The existing development server
was left running; the generated Next route import was restored to its dev path.

## Remaining setup and limits

No schedules were automatically created and no persistent worker was started.
Run the worker in a terminal using the local instructions in the root README,
then create daily MTGJSON/TCGCSV schedules. Hosted operation still requires the
migration, updated web/worker deployment, and protected runner configuration
described in `docs/operations/production-setup.md`.

The optional MTGJSON 90-day backfill is implemented but **has not been run**.
It may add tens of millions of observations; provision database, WAL, and
backup storage before running it. Daily observations also grow storage, with
no automatic history purge. Existing Scryfall values were preserved, but old
overwritten values cannot be recovered. TCGCSV archive backfills, condition
pricing, and changing the collection valuation provider remain outside this
phase. Device contracts and snapshot schema remain unchanged.

The older full database suite assumes a disposable/empty catalog and was not
rerun against this populated development database; the focused invariants and
real feed imports cover this phase without resetting user data.
