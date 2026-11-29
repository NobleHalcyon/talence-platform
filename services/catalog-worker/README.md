# Talence Catalog Worker

Python 3.13 worker for Talence's trusted Scryfall catalog and current-price
pipeline. Fixture and live imports share the same PostgreSQL staging,
validation, and atomic-promotion boundary. Phase 5 can export the active
generation into the canonical robot SQLite schema, upload the immutable
artifact, and atomically publish its manifest.

## Safety properties

- Live mode selects exactly Scryfall `all_cards`, prefers the provider's current
  gzip-compressed `jsonl_download_uri`, and separately reads authoritative set
  metadata.
- Fixture mode opens only the supplied local files; it cannot instantiate the
  Scryfall client or make a network request.
- Metadata and bulk requests require HTTPS, a descriptive contact-bearing
  `User-Agent`, and
  `Accept: application/json;q=0.9,*/*;q=0.8`.
- Metadata requests are paced below 10 requests/second. Transient retries use
  bounded exponential backoff; permanent HTTP failures are not retried.
- Raw bulk bytes stream through a size-bounded atomic temporary file while
  calculating the literal `all_cards` SHA-256. The worker verifies the
  descriptor byte size, approved response media type, and gzip signature before
  parsing a JSON Lines source.
- Bulk downloads are restricted to the official `data.scryfall.io` host.
  Redirect targets are validated before they are requested.
- Gzip JSON Lines are decompressed and parsed one object at a time; the legacy
  JSON-array source remains incrementally parsed with `ijson`. PostgreSQL writes
  are bounded by `TALENCE_CATALOG_BATCH_SIZE`.
- The stream keeps compact normalized identity indexes so stable Oracle-card,
  legality, and external-ID replays are validated but not written again. A
  legality is emitted again only when its precedence increases.
- Oracle keywords normalize to sorted, distinct values before identity checks.
  Different keyword ordering across printings is equivalent; different keyword
  membership still fails the candidate import.
- Scryfall reports legality on each printing while Talence stores it on the
  Oracle card. Printing observations reduce independently of source order using
  `banned > restricted > legal > not_legal`.
- The external-ID registry ingests only provider identifiers that resolve to one
  entity. The current source proves Scryfall's core IDs and MTGO IDs one-to-one;
  Cardmarket, TCGplayer, Arena, and Multiverse IDs are excluded because the live
  source reuses values across multiple printing records.
- Normalization and database validation are fail-fast. One rejected source
  record fails the whole candidate import; there is no rejection-tolerance
  setting.
- Set, oracle-card, printing, face, legality, external-ID, and non-null price
  rows are isolated by import ID until database validation succeeds.
- Running imports heartbeat through their database lease after each bounded
  batch. A new worker may recover a running lease only after its
  database-owned 30-minute heartbeat window expires.
- Worker-owned PostgreSQL sessions explicitly request read-write transactions;
  a proxy/backend default must not silently route mutating import RPCs through a
  read-only transaction.
- Promotion is one advisory-locked database transaction. A download, parse,
  validation, or promotion failure leaves the previously active catalog
  unchanged.
- Snapshot generation holds the same catalog advisory lock in a read-only,
  repeatable-read transaction and streams rows in primary-key order.
- Snapshot metadata uses the combined cards-and-sets catalog identity. A
  forced re-promotion of the same source therefore produces identical bytes.
- The generated SQLite file must pass `quick_check`, foreign-key validation,
  schema-version, record-count, FTS, and polymorphic external-ID checks before
  upload.
- Snapshot artifacts use the immutable
  `mtg/<catalog-version>/catalog.sqlite` path in the private
  `catalog-snapshots` bucket. An existing object is accepted only when its
  complete byte size and SHA-256 match.
- Artifact upload completes before the database publication RPC. A stale
  catalog generation or publication failure preserves the prior database
  pointer, while an exact retry reuses the uploaded bytes.
- The reference robot client verifies size, SHA-256, SQLite integrity,
  snapshot metadata, and a bounded cloud printing-ID sample before switching
  its local current pointer; it retains the prior compatible snapshot.
- Failures for admin-queued work are persisted even when discovery, set
  normalization, download, or source registration fails before the queue item
  can be claimed. Failure-recording errors are surfaced to the operator.
- Identical source replay is a successful no-op only when that source identity
  is already active, unless `--force` is supplied. Re-selecting a historical
  source promotes it again instead of reporting the different active catalog
  as unchanged.
- An unchanged admin-queued live import is completed as a successful,
  replay-safe no-op after provider metadata and set normalization, before the
  bulk card file is downloaded. A queue item marked `requested_force` continues
  through the full download and import path.
- Missing provider prices create no row and are never converted to zero.
- A price is emitted only when its mapped finish is advertised by the printing.
  An empty finish list remains invalid except for an Arena-only digital preview,
  which is retained as virtual `nonfoil` and excluded from default physical
  browse.
- Provider sets that mark both `foil_only` and `nonfoil_only` normalize both
  coarse flags to false; printing-level finishes such as `etched` remain exact.
- The atomic promotion transaction uses a bounded six-hour statement timeout;
  ordinary worker database operations retain the database session default.

The catalog input identity covers both sources without losing their
provenance:

1. `catalog_source_files.sha256` is the literal downloaded `all_cards` SHA-256.
2. `dependency_sha256` is a deterministic hash of the normalized set fields
   Talence consumes.
3. `catalog_identity_sha256` is
   `SHA-256(bytes(all_cards SHA) || bytes(sets SHA))`.
4. The canonical version is
   `mtg-<provider-observed-UTC>-<catalog-identity-prefix>-s1`.

Changing consumed set metadata therefore defeats unchanged-source detection
and produces a new catalog version even when `all_cards` is byte-identical.

## Windows setup

From `services\catalog-worker`:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m mypy src
```

From the repository root, the same checks can use the root virtual
environment:

```powershell
.\.venv\Scripts\python.exe -m ruff check services\catalog-worker
.\.venv\Scripts\python.exe -m ruff format --check services\catalog-worker
.\.venv\Scripts\python.exe -m mypy services\catalog-worker\src
.\.venv\Scripts\python.exe -m pytest services\catalog-worker\tests
```

## Commands

Offline validation, with no database and no network:

```powershell
talence-catalog validate
talence-catalog fixture-import --dry-run
```

Complete fixture promotion into local Supabase:

```powershell
$env:TALENCE_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
talence-catalog fixture-import
```

The fixture command defaults to `fixtures\scryfall\all_cards.json` and
`fixtures\scryfall\sets.json`; override them with `--cards` and `--sets`.

Live mode is an explicit operator action:

```powershell
$env:TALENCE_CATALOG_USER_AGENT = "Talence-Catalog-Worker/0.2.11 (+https://your-domain.example/contact)"
$env:TALENCE_DATABASE_URL = "<direct PostgreSQL worker URL>"
talence-catalog live-import
```

Use `--force` only for a deliberate replay. A queued admin request can be
claimed with `--queued-import-id <uuid>`. Do not put the database URL on the
command line, where it may be exposed through process inspection.

Status reports local capabilities and, when `TALENCE_DATABASE_URL` is set, the
database sync switch, active version, latest successful source metadata, and
next queued request:

```powershell
talence-catalog status
```

Publish the active catalog to a local immutable artifact root:

```powershell
$env:TALENCE_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
$env:TALENCE_SNAPSHOT_STORAGE_BACKEND = "local"
$env:TALENCE_SNAPSHOT_STORAGE_ROOT = "C:\talence-snapshots"
talence-catalog snapshot-publish
```

For the private production bucket, use the server-only Supabase project URL
and secret key:

```powershell
$env:TALENCE_SNAPSHOT_STORAGE_BACKEND = "supabase"
$env:SUPABASE_URL = "https://project-ref.supabase.co"
$env:SUPABASE_SECRET_KEY = "<worker secret key>"
talence-catalog snapshot-publish
```

The upload is create-only and is verified by downloading and hashing the
private object before the database pointer is published. Never expose the
database URL or Supabase secret key to browser code.

Snapshot `generated_at` is the catalog provider-observation timestamp encoded
in the catalog-version identity. It is intentionally independent of the
worker's mutable download wall clock so rebuilding the same version remains
byte-identical. Snapshot price `ingested_at` uses the same reproducible
catalog-generation timestamp; price `observed_at` remains the provider
observation carried by each price row.

## Configuration

`TALENCE_DATABASE_URL` is required for live import, fixture promotion, and
snapshot publication. A production snapshot publication also requires
`SUPABASE_URL` and `SUPABASE_SECRET_KEY`. The remaining settings are
non-secret operational bounds:

- `TALENCE_CATALOG_USER_AGENT`
- `TALENCE_CATALOG_MAX_DOWNLOAD_BYTES`
- `TALENCE_CATALOG_REQUEST_TIMEOUT_SECONDS`
- `TALENCE_CATALOG_MAXIMUM_ATTEMPTS`
- `TALENCE_CATALOG_RETRY_BASE_SECONDS`
- `TALENCE_CATALOG_METADATA_MINIMUM_INTERVAL_SECONDS` (must be greater than
  `0.1`)
- `TALENCE_CATALOG_BATCH_SIZE`
- `TALENCE_CATALOG_PRICE_STALE_AFTER_HOURS` (default `36`)
- `TALENCE_CATALOG_TEMP_DIRECTORY`
- `TALENCE_SNAPSHOT_STORAGE_BACKEND` (`local` or `supabase`; default `local`)
- `TALENCE_SNAPSHOT_STORAGE_ROOT` (required for the local adapter)
- `TALENCE_SNAPSHOT_STORAGE_BUCKET` (must remain `catalog-snapshots` for
  publication)
- `TALENCE_SNAPSHOT_API_CONTRACT_VERSION` (default `v1`)
- `TALENCE_SNAPSHOT_MINIMUM_CLIENT_VERSION` (default `0.1.0`)
- `TALENCE_SNAPSHOT_MAX_BYTES` (default and maximum `1073741824`)
- `TALENCE_SNAPSHOT_BATCH_SIZE` (default `5000`)
- `TALENCE_SNAPSHOT_STORAGE_TIMEOUT_SECONDS` (default `120`)

The database URL and artifact-storage credentials are worker-only and must
never use a browser-visible environment variable.

## Local snapshot integration

After the local Supabase migrations have been reset and started, run the
named snapshot integration path from the repository root:

```powershell
$env:TALENCE_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
.\.venv\Scripts\python.exe -m pytest services\catalog-worker\tests\test_snapshot_database_integration.py -m integration
```

The test hard-refuses hosted, hostname-based, nonstandard-port, and
non-`postgres` database targets. It promotes the fixture catalog, generates
and publishes the populated SQLite artifact, samples cloud/edge printing IDs,
replays publication, then force-promotes the same source and proves the
artifact bytes remain identical.

## GitHub workflow gate

`.github/workflows/catalog-sync.yml` permits a manual, secret-free fixture
validation. Its integration worker is gated by the repository variable
`TALENCE_CATALOG_WORKER_ENABLED=true` and the protected `catalog-worker`
environment. Configure that environment before enabling scheduled execution;
the setup steps and cadence are below.

## Integration queue and schedules

The Windows `Start-Talence-Platform` launcher starts one background local worker
through `node scripts/start-integration-worker.mjs` from the repository root.
It uses the existing local Supabase database and the repository Python environment.
The launcher accepts optional `TALENCE_*` overrides from this directory's ignored
`.env.local`; environment variables take precedence. The database target stays
local. The default User-Agent identifies Talence and references its GitHub repository.

The managed worker runs `work-queue --watch --limit 1 --heartbeat-file <path>`.
The optional heartbeat contains only schema version, process ID, and UTC time,
updates every five seconds even during an import or idle wait, and is removed on
normal exit. Local admin diagnostics require both a fresh heartbeat and a live
process. No cloud database heartbeat or device contract changes are introduced.
The `.talence/integration-worker.log` file captures output. From the repository
root, `node scripts/start-integration-worker.mjs --stop` requests a graceful exit
after the current job; a subsequent launch can start it again.

`talence-catalog work-queue --limit 4` dispatches due schedules, then processes up
to four queued attempts. `--watch --poll-seconds 30` repeats locally until Ctrl+C.
All web manual/scheduled attempts are recorded before network work. The `sets`
scope fetches and normalizes `/sets` without a bulk download, applies one atomic
metadata transaction, and leaves printings, prices, full catalog version, and
published snapshots intact. Full imports include sets and detect changed set
content through the source dependency checksum.

Use a direct or session-pooled database URL: the queue worker retains a session
advisory lock through discovery and download. Transaction pooling is unsuitable.
All scopes honor `catalog_state.sync_enabled`. The web manual action additionally
requires `FEATURE_CATALOG_SYNC_ENABLED=true`. Pausing/deleting a schedule stops
future occurrences; already queued work remains visible in Status and Logs.
Missed intervals coalesce into one refresh. Unchanged full imports record a
successful check without moving Last Updated. Set-only requests refresh metadata
on every attempt because `/sets` has no source-wide provider update timestamp.

For hosted execution, configure the existing `Catalog sync` GitHub workflow:

1. Create the protected `catalog-worker` environment.
2. Set its `TALENCE_DATABASE_URL` secret to the trusted worker connection.
3. Set `TALENCE_CATALOG_USER_AGENT` to a real Talence contact-bearing value.
4. Set the repository variable `TALENCE_CATALOG_WORKER_ENABLED=true` after worker
   credentials and deployment controls are ready.
5. Run workflow dispatch with mode `work-queue` to verify execution.

The workflow checks at minutes 7, 22, 37, and 52 of each UTC hour. Eligibility may
wait for the next runner check or an ongoing import; GitHub scheduling is not an
exact-time guarantee. CI/network-dependent tests continue to use local fixtures
or mocks. No provider credentials or database URLs are sent to browser code.

## MTGJSON, TCGCSV, and price history

Apply migration `20261126020000_pricing_integrations_and_history.sql` after the
integration-administration migration. No additional provider API keys are needed.
Queue a scope from Admin → Integrations → Status; the same `work-queue` command
handles these jobs:

| Scope             | Source                                                                      | Refresh         |
| ----------------- | --------------------------------------------------------------------------- | --------------- |
| `mtgjson_prices`  | `Meta.json`, checksummed `AllPricesToday.json.gz`                           | Daily or weekly |
| `mtgjson_history` | Checksummed `AllPrices.json.gz`, latest 90 days                             | Manual backfill |
| `tcgcsv_prices`   | `/last-updated.txt`, `/tcgplayer/1/groups`, `/tcgplayer/1/{groupId}/prices` | Daily or weekly |

Both feeds use checksummed MTGJSON `AllIdentifiers.json.gz` as an exact crosswalk.
Shared product IDs remain many-to-many; explicit etched/alternative-foil IDs
preserve finish. Unknown IDs do not fall back to card-name matching. Pricing
imports require an existing Scryfall catalog to resolve printing/finish identity.

`public.price_observations` retains feed, marketplace, price kind, currency,
finish, exact amount, observation time/precision, ingestion time, and import
provenance. MTGJSON day values are not presented as precise collection times.
TCGCSV timestamps identify a daily build. Retail, buylist, market, low, mid,
high, and direct-low observations are separate. These feeds do not replace
Scryfall's default current estimates or alter robot snapshots.

The migration preserves current Scryfall observations. Successful future
Scryfall updates append history transactionally. Earlier overwritten Scryfall
values are unavailable. Replaying a build or overlapping a backfill deduplicates
identical observations; corrected amounts are appended, never overwritten.
Failed pricing jobs publish no observations and purge their staging rows.

Downloads use allowlisted HTTPS redirects, a descriptive User-Agent, at least
110 ms request spacing, bounded transient retries, and checksum/build validation.
Each source marker is rechecked before publication. The latest response per URL
is cached under `TALENCE_CATALOG_TEMP_DIRECTORY/pricing-cache`, or
`services/catalog-worker/artifacts/pricing-cache` by default. Cache reuse verifies
bytes and source identity. Keep this directory on persistent worker storage to
avoid repeating successful downloads when retrying an interrupted build.
Pricing files share the configured download bound (default 2 GB); expanded
MTGJSON streams are capped at 8 GB and 100 million normalized price points.
TCGCSV group responses are capped at 16 MB each and 2,000 Magic groups. The
worker does not download all-game or historical TCGCSV archives.

Run the daily scopes first, then schedule them after inspecting Logs. The
90-day backfill may add tens of millions of observations and require substantial
database disk, WAL, and backup capacity. History has no automatic retention
purge. `records_seen` counts normalized observations offered to staging;
`records_written` counts newly committed observations; `records_rejected`
counts missing printing/unsupported finish matches. Deduplicated observations
contribute to seen without contributing to written/rejected.

The admitted-user `/app/catalog/printings/[printingId]/prices` page reads history
through a bounded RPC, with source, market, type, currency, finish, and date
filters. Provider documentation:
[MTGJSON downloads](https://mtgjson.com/downloads/all-files/),
[MTGJSON identifiers](https://mtgjson.com/data-models/identifiers/), and
[TCGCSV usage rules](https://tcgcsv.com/docs).

## Printed wording and rulings

Migration `20261126030000_unified_card_details.sql` adds exact-printing metadata
and bounded card-detail/market RPCs. Worker 0.2.12 stages original wording and
rulings from the existing checksummed `AllIdentifiers.json.gz` file on MTGJSON
daily/history runs. Prices and metadata publish together after source validation.
The first run with this worker revisits the existing build once (`details-v1`),
while price observations still deduplicate.

English originals use only `originalText` and `originalType`; current Oracle
wording is never passed off as printed text. Foreign wording needs an exact
Scryfall printing ID. Face indexes support multi-part cards, including five-part
split cards, and mana values preserve the catalog's numeric precision (including
Gleemax). Missing printed fields remain unavailable; Oracle rulings can be shared
across active printings. This metadata does not change robot snapshots.
