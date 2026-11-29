# Local catalog refresh

Date: 2026-11-25 (America/Chicago)

## Scope

Refresh the card catalog and current price observations used by the local
Talence site at `http://localhost:3000`. The target is the existing local
Supabase database on `127.0.0.1:54322`, using worker 0.2.11 and its normal
staging, validation, and atomic promotion functions.

Before this operation, the active catalog was
`mtg-20260729T212756Z-92a04b7e-s1`, with 538,418 active printings. Catalog sync
was enabled, and no queued import was pending.

## Execution

Offline normalization validation passed before the live request. The worker
selected Scryfall `all_cards`, observed at `2026-11-25T22:22:43.605Z`, with a
408,152,367-byte gzip JSON Lines artifact. A complete decompression/count check
found 552,193 source records.

Commands from the repository root:

```powershell
.\.venv\Scripts\python.exe -m talence_catalog validate
$env:TALENCE_DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
$env:TALENCE_CATALOG_USER_AGENT = 'Talence-Catalog-Worker/0.2.11 (+https://github.com/NobleHalcyon/talence-platform)'
$env:TALENCE_CATALOG_TEMP_DIRECTORY = Join-Path (Get-Location) 'services/catalog-worker/downloads'
New-Item -ItemType Directory -Path $env:TALENCE_CATALOG_TEMP_DIRECTORY -Force | Out-Null
.\.venv\Scripts\python.exe -m talence_catalog live-import --trigger-type manual
.\.venv\Scripts\python.exe -m talence_catalog status
```

The first attempt, `b6935640-08b1-47b1-a798-853f0f78e48d`, stopped after
234,000 staged records because printing observations for **Nog, Ambitious
Cadet** used different ordering for the same keywords. Direct comparison of all
12 provider printings confirmed that keyword ordering was the only normalized
Oracle difference. The previous catalog remained active.

## Compatibility fix

Worker 0.2.11 normalizes Oracle keywords to sorted, distinct values before
identity comparisons and staging. Actual keyword membership conflicts still
fail the import. The rule applies equally within a batch, across batches, and
in complete-file normalization.

Regression coverage uses local fixtures with both source orders, batch sizes
one and two, repeated keywords, and actual membership conflicts. Before the fix,
all four ordering cases reproduced the failure; after the fix, all six new cases
passed. The complete offline worker suite passed: 107 tests, with three database
integration tests deliberately deselected. Ruff lint, Ruff formatting, strict
mypy, canonical manifest validation, and machine-contract copy checks passed.

## Result and verification

The corrected import succeeded and atomically activated
`mtg-20261125T222243Z-372850a4-s1`. The search-index version matches it.

- Import ID: `ac4cf009-9d61-459c-89a1-2da98baa0840`.
- Source ID: `e2fc7ac3-fc8c-412a-996e-4318ba90f013`.
- Raw source SHA-256:
  `728005320a47093e998bfdbdbc18c80e39da4647de4faf63a2ff19b13ef0bc51`.
- Catalog identity SHA-256:
  `372850a4bcf689f5ad70b1e11e510315158dd6802a95af899f622ac9556a7386`.
- 1,069 sets, 39,412 Oracle cards, 552,193 printings, 564,734 faces,
  906,476 legalities, 681,308 external IDs, and 369,775 current prices.
- Zero rejected records and zero successful-run staging rows remaining.

Independent database checks confirmed the active row counts, 552,193 printing
filter documents, zero invalid catalog indexes, and zero price/printing finish
mismatches. Every stored price observation was dated
`2026-11-25T22:22:43.605Z` and fresh at verification time.

Authenticated Supabase checks using the existing local fixture account passed:

- `catalog_status` reported the new version and counts;
- `catalog_filter_search` returned **Nog, Ambitious Cadet** with canonical
  keywords `Menace`, `Surveil` and a fresh Scryfall price;
- normal browsing returned six bounded results and a next cursor;
- the next-page request returned six results;
- an anonymous catalog request was denied with code `42501`.

The affected card's 12 cached provider printings also passed offline
normalization as one Oracle card. The diagnostic file was removed afterward.
The worker automatically removed its completed bulk download.

## Files and database changes

- Added `docs/dev-logs/catalog-refresh-2026-11-25.md`.
- Updated `services/catalog-worker/src/talence_catalog/normalize/card.py`,
  `services/catalog-worker/src/talence_catalog/__init__.py`,
  `services/catalog-worker/pyproject.toml`, and
  `services/catalog-worker/README.md`.
- Updated `services/catalog-worker/tests/test_normalize.py` and
  `services/catalog-worker/tests/test_importer.py`.
- Updated `07 - Catalog Pricing and Robot Snapshot Pipeline.md`,
  `TALENCE-GREENFIELD-CANON-COMBINED.md`, `CHANGELOG.md`, and `MANIFEST.json`
  under `docs/canonical/Talence_Greenfield_Canon_v1.0.0` for keyword membership
  semantics. Machine-readable payload shapes are unchanged.
- No new migrations, database functions, RLS policies, or web application code
  were required.
- The operation uses the existing database without resetting or reseeding it.
  Account, collection, inventory, and deck mutations are outside its scope.
- Bulk downloads use the ignored worker downloads directory and are cleaned up
  by the worker's temporary-directory lifecycle.

## Routes and manual setup

`/app/catalog` and `/app/admin/catalog` now read the refreshed catalog. Refresh
the catalog page to see it; no additional manual setup is required. Verification
used database and authenticated RPC checks, without a browser screenshot.
This operation did not publish a robot SQLite snapshot or refresh a hosted
production database.

## Remaining observations

No blocker remains. The corrected run took roughly 24 minutes, with most of its
promotion time in the existing per-face artist refresh trigger. That is a
performance follow-up; this operation completed using the normal transaction
functions and did not disable triggers, constraints, or policies.
