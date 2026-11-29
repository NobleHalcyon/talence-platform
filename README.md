# Talence Platform

Talence is an invite-only, mobile-first Magic: The Gathering collection and
deck-management platform. The cloud maintains a searchable catalog, auditable
inventory, decks, device grants, and immutable robot catalog snapshots. Robot
motion and execution state remain in the separate robot system.

This repository is a greenfield implementation governed by
[`docs/canonical/Talence_Greenfield_Canon_v1.0.0`](docs/canonical/Talence_Greenfield_Canon_v1.0.0).

## Stack

- Next.js 16 App Router, React, and strict TypeScript
- npm workspaces without an additional monorepo orchestrator
- Supabase PostgreSQL, Auth, Storage, and Row Level Security
- CSS Modules plus Talence-owned global tokens
- Python 3.13 catalog worker
- Vitest, React Testing Library, Playwright, pytest, Ruff, mypy, and pgTAP
- Vercel deployment target and GitHub Actions

## Repository map

```text
apps/web                  Next.js web application and /api/v1 route handlers
packages/domain           Shared value types, schemas, and deterministic rules
packages/ui               Talence semantic UI primitives and CSS tokens
packages/contracts        Canonical machine contracts and generated validators
services/catalog-worker   Offline-testable catalog, pricing, and snapshot worker
supabase                  Migrations, seed, local configuration, and SQL tests
docs/canonical            Locked product and architecture authority
docs/dev-logs             Phase-by-phase implementation records
scripts                   Trusted CLI and repository checks
```

## Prerequisites

- Node.js 24 LTS or newer and npm 11 or newer
- Python 3.13
- Docker Desktop
- Git

The Supabase CLI is installed as a repository development dependency and is
invoked with `npx`; a global install is not required.

## Windows setup

From PowerShell:

```powershell
git checkout greenfield/platform-v1
npm install
Copy-Item apps\web\.env.example apps\web\.env.local
.\scripts\setup-python.ps1
npx supabase start
npx supabase db reset
npx supabase status -o env
npm run dev
```

Copy the local API URL, publishable key, and service-role/secret key reported by
the local stack into `apps/web/.env.local`; also set
`NEXT_PUBLIC_APP_ORIGIN=http://localhost:3000`. Local credentials and fixture
data are development-only. Never put a production key in `.env.local`.

If `supabase/config.toml` changes while the stack is running, use
`npx supabase stop` followed by `npx supabase start`; a database reset alone
does not recreate the Auth container configuration.

### Everyday local startup

After the one-time setup above, start Docker Desktop and run:

```powershell
Set-Location C:\Users\judge\talence-platform
npx.cmd supabase start
npm.cmd run dev --workspace @talence/web -- --hostname 127.0.0.1 --port 3000
```

Open <http://localhost:3000>. Leave the terminal running; Ctrl+C stops the web
server. Routine startup uses the existing database. `supabase db reset` is only
for deliberately rebuilding a disposable local database and deletes local data.
The catalog worker runs on demand and is not required to serve the site.

Install the custom PowerShell command once:

```powershell
Set-Location C:\Users\judge\talence-platform
.\scripts\Install-Talence-PlatformCommand.ps1
. $PROFILE.CurrentUserAllHosts
Start-Talence-Platform
```

In future PowerShell terminals, run `Start-Talence-Platform` from any folder. It
starts Docker Desktop if necessary, waits for its engine, starts local Supabase
and one background integration worker, and runs the web server in the current
terminal at <http://localhost:3000>.
For a complete function to paste into `notepad $PROFILE` that runs the platform
in a new Windows Terminal tab and opens it in your default browser, see
[the PowerShell profile guide](docs/powershell-profile.md).
If Docker is still restoring Supabase containers, the command retries their
startup every five seconds for up to three minutes. Other startup errors stop
the command immediately; health checks remain enabled.
It requires installed npm dependencies, the configured `apps/web/.env.local`,
and the Python environment created by `scripts/setup-python.ps1`.
The command keeps port 3000 fixed to match the local Auth redirect configuration.

The worker processes queued syncs and schedules, including while no job is active.
Repeated startup commands reuse it. Its log and heartbeat are local ignored files
under `.talence/`. Optional worker overrides belong in
`services/catalog-worker/.env.local`; the launcher always obtains the existing
local database URL from Supabase. `TALENCE_CATALOG_USER_AGENT` can override the
default Talence repository reference URL.

Admin → Integrations → Status shows Docker, Supabase, and Integration Worker
indicators above the table. Green means online; red means offline. Hover or
assistive text also identifies unavailable status checks. These admin-only checks
refresh every ten seconds and describe the local development stack; hosted
deployments do not probe a desktop Docker installation.

Ctrl+C stops the web server. The worker stays running until requested to finish
its current job and stop:

```powershell
Set-Location C:\Users\judge\talence-platform
node scripts/start-integration-worker.mjs --stop
```

Run `node scripts/start-integration-worker.mjs` to start or reuse just the worker
when the website is already running. No profile reinstall is needed.

The installer preserves other profile commands and can be rerun after moving
the repository. Windows PowerShell and PowerShell 7 use separate profiles; run
the installer in each edition you use. You can also invoke
`.\scripts\Start-Talence-Platform.ps1` directly without installing the command.

After stopping the web server with Ctrl+C, stop Supabase when finished:

```powershell
Set-Location C:\Users\judge\talence-platform
npx.cmd supabase stop
```

This preserves the local database for the next startup.

## macOS/Linux setup

```bash
git checkout greenfield/platform-v1
npm install
cp apps/web/.env.example apps/web/.env.local
bash ./scripts/setup-python.sh
npx supabase start
npx supabase db reset
npm run dev
```

## Verification

Install the exact lockfile, Python development environment, and Chromium from
a fresh PowerShell:

```powershell
npm ci
.\scripts\setup-python.ps1
npx playwright install chromium
```

Run the complete non-Docker CI chain:

```powershell
npm run ci
```

That command validates the canonical manifest and architecture, scans source
and release contents, audits production npm and installed Python dependencies,
checks formatting/lint/types, runs all unit/contract/worker tests, builds the
production application, scans browser assets for server secrets, and starts
the built server to verify production security headers.

Run the clean local Supabase and browser acceptance matrix:

```powershell
$env:Path = "C:\Users\judge\AppData\Local\Programs\Docker\Docker\resources\bin;C:\Users\judge\AppData\Local\Programs\DockerDesktop\resources\bin;$env:Path"
npx supabase start
npx supabase db reset --local --no-seed
npm run db:lint
npm run db:types:check
npm run test:supabase
npm run test:auth-email:local
npm run test:supabase:phase3-integration
npm run test:supabase:phase4-concurrency
npm run test:phase5:local
npm run test:supabase:phase6-concurrency
npm run test:phase6:local
npm run test:e2e
git diff --check
git status --short
```

`npm run test:phase5:local` covers multi-session device/snapshot concurrency,
real private Storage publication/reference installation, and live Auth/device
API contract composition. `npm run test:phase6:local` owns a clean reset,
repeatable two-workspace fixture, and the full private-beta browser journey.
`npm run test:auth-email:local` owns a no-seed reset and Auth-container restart,
then issues disposable invitations through the trusted CLI and clicks the real
invite/recovery HTML captured by Mailpit. These commands refuse non-loopback
Supabase endpoints.

The GitHub Actions `CI` workflow runs five isolated jobs for web/contracts,
Python, database/Storage, preview browser coverage, and live private-beta
composition. `Preview readiness` performs the production build and security
scans without receiving deployment credentials; Vercel Git integration remains
responsible for any authorized preview deployment.

## Environment contract

Copy `apps/web/.env.example` to `apps/web/.env.local` for the Next.js
workspace. The root `.env.example` is the deployment-wide matrix, and
`services/catalog-worker/.env.example` documents worker-only settings.
Browser-exposed variables are limited to:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_APP_ORIGIN`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`

The Supabase secret key, direct worker database URL, device credential pepper,
and catalog-worker configuration are server/worker-only. They must never use a
`NEXT_PUBLIC_` prefix. The Turnstile secret is configured in Supabase Auth, not
in the web application; only its site key is browser-visible.

The complete production placement table is
[`docs/operations/environment-matrix.md`](docs/operations/environment-matrix.md).

All incident-sensitive features default off when configuration is absent:
invitations, catalog sync, device inventory writes, and snapshot downloads.
`TALENCE_ENABLE_STATIC_APP_PREVIEW=true` may render the authenticated shell
without Supabase only for deliberate non-production visual inspection. It is
ignored in production and must never be treated as an authorization bypass.

## Private-beta identity

There is intentionally no registration route and application code must never
call public `signUp`. A platform administrator first writes an invitation to
`app_private.invited_users`, then calls Supabase Admin invitation. The Before
User Created hook rejects all other account creation.

Phase 1 includes:

- the private invitation ledger and Before User Created hook;
- atomic, idempotent admission finalization;
- profile, personal workspace, owner membership, preferences, and default MTG
  collection provisioning;
- default-deny workspace RLS and final-owner protection;
- login, logout, recovery, invitation completion, settings, workspace context,
  and platform-admin invitation management;
- trusted bootstrap, invite, revoke, and status commands under `scripts/admin`.

Local Supabase loads the committed Invite user and Reset password templates
from `supabase/templates/`. They send `TokenHash` directly to the server
callback; developers never edit a Mailpit URL or rely on a browser-only session
fragment. Restart the local stack after template/configuration changes. Emails
already captured before a template change do not update, so issue a fresh
disposable invitation.

For local trusted CLI usage and the first-admin sequence, see
[`scripts/admin/README.md`](scripts/admin/README.md). Hosted hook activation,
server-readable email templates, production CAPTCHA, SMTP, Auth/WAF rate
limits, exact redirect URLs, and environment values are documented in
[`docs/operations/production-setup.md`](docs/operations/production-setup.md).

## Catalog and pricing

Phase 2 adds a system-written global catalog with normalized sets, oracle cards,
printings, faces, legalities, external IDs, and finish-specific current price
observations. Active admitted users can browse the active catalog; anonymous
users and ordinary catalog writes are denied. Price and operational state are
returned through bounded RPCs so provider and freshness stay attached.

Authenticated routes include:

- `/app/catalog` for URL-addressable search, filters, deterministic sort,
  cursor pagination, English-by-default browsing, explicit `lang=all`
  broadening, and table/grid views;
- `/app/catalog/printings/[printingId]` for unified card detail;
- `/app/catalog/cards/[cardId]` resolves and redirects to a representative printing;
- `/app/catalog/sets/[setCode]` for set detail;
- `/app/catalog/printings/[printingId]/prices` for filterable price history;
- `/app/admin/integrations` for integration status and manual sync;
- `/app/admin/integrations/scheduler` for scheduled refreshes;
- `/app/admin/integrations/logs` for filtered attempt history.

Search stays in PostgreSQL full-text/trigram indexes. Images use direct provider
URLs without application transformations or proxies. Missing price observations
render `Price unavailable`; an explicit provider zero remains a valid
observation. Representative-volume tests seed 50,000 printings and assert the
full-text GIN plan, exact result, and bounded execution time.

## Collections and auditable inventory

Phase 3 adds private workspace collections, exact physical balances, immutable
inventory transactions and lines, paired transfers, compensating reversals,
finish-specific valuation, analytical groupings, bounded CSV import, and safe
CSV export.

Authenticated routes include:

- `/app/collections` for collection creation, active/archived management, and
  constrained owner-only soft deletion;
- `/app/collections/[collectionId]` for structured, gallery, and analytical
  inventory views plus exact quantity editing and transfers;
- `/app/collections/[collectionId]/history` and
  `/app/collections/[collectionId]/history/[transactionId]` for immutable
  headers and complete paged lines;
- `/app/collections/[collectionId]/import` for private
  upload/stage/review/resolve/commit;
- private error-report and canonical export download routes.

Every quantity change crosses a PostgreSQL transaction function. Identical
idempotent replays return the committed result, conflicting replays fail, stale
client quantities are explicit conflicts, and no balance can become negative.
Ordinary sessions have no direct balance or committed-history write grant.

Imports are limited to UTF-8 CSV files no larger than 2 MiB and 5,000 data
rows. The web stages no more than 500 rows or 512 KiB of serialized UTF-8 JSON
per call. Provider printing identity or exact set/collector/language may match
automatically; name-only candidates always require review. The private source
object is insert-once/read-only to the admitted editor and is purged later by a
service-coordinated retention process.

Valuation uses only the exact finish observation and always carries provider,
currency, observation/ingestion times, and stale state. Missing observations
remain explicitly unpriced. See the
[`Phase 3 dev log`](docs/dev-logs/phase-3.md).

## Collection-aware decks

Phase 4 adds workspace-scoped deck formats, current immutable format versions,
decks, entries, selected collection sources, revisions, and validation runs.
All edits use optimistic revision checks and atomically write an immutable
revision. Cross-workspace collection sources are rejected.

Authenticated routes include:

- `/app/decks` for create, browse, archive, and restore;
- `/app/decks/[deckId]` for revision-aware editing, grouped entries,
  collection ownership, value, validation, history, and text export.

Deck value and ownership stay finish-specific, use only selected collections,
and keep missing prices explicitly unpriced. Validation evidence records the
exact format version, deck revision, and source collections. See the
[`Phase 4 dev log`](docs/dev-logs/phase-4.md).

## Catalog worker safety and local commands

Tests use fixtures/mocks and do not call Scryfall, MTGJSON, or TCGCSV. Live catalog work runs
only from the Python CLI or the opt-in protected GitHub queue worker.
Bulk files, generated SQLite snapshots, and local credentials are ignored.

From the repository root:

```powershell
.\.venv\Scripts\python.exe -m talence_catalog validate
.\.venv\Scripts\python.exe -m talence_catalog fixture-import --dry-run
$env:TALENCE_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
.\.venv\Scripts\python.exe -m talence_catalog fixture-import
.\.venv\Scripts\python.exe -m talence_catalog status
```

Live mode additionally requires a real contact-bearing
`TALENCE_CATALOG_USER_AGENT`. It selects exactly Scryfall `all_cards`, restricts
bulk bytes to the official download host, consumes the provider's current
gzip-compressed JSON Lines artifact through SHA/size/signature guards,
normalizes in bounded batches, and promotes only after database validation.
Unchanged active sources are no-ops and failure preserves the previous active
catalog.

An unforced queued run may complete without downloading bulk bytes only after
the database confirms its discovered provider/set identity still matches the
active source; forced or changed work proceeds normally. Printing-level
provider color identity is preserved even for non-oracle objects.

The database `catalog_state.sync_enabled` switch governs import and queue
functions. The server-only `FEATURE_CATALOG_SYNC_ENABLED` switch independently
governs web queueing. Keep the web switch off until a protected worker can claim
queued runs. Heartbeats and promotion recheck the database switch, so closing it
in flight fails the run and preserves the active catalog. See
[`services/catalog-worker/README.md`](services/catalog-worker/README.md) and the
[`Phase 2 dev log`](docs/dev-logs/phase-2.md).

## Device boundary

Devices use independent high-entropy credentials through `/api/v1/device`.
Credentials are scoped, revocable, and stored only as digests. No cloud route
starts physical motion or stores robot execution checkpoints.

Human routes `/app/devices` and `/app/devices/[deviceId]` issue a raw
credential once, manage lifecycle and rotation, and assign explicit
per-collection read/write/run-summary grants. Six versioned machine routes
provide identity, heartbeat, immutable catalog manifest, bounded inventory
read, idempotent inventory batches, and idempotent run summaries.

The Python worker builds byte-deterministic SQLite catalog snapshots, verifies
them before private Storage publication, and retains the current and previous
manifests. The separate robot reference client verifies API/client/schema
compatibility, SHA-256, size, SQLite integrity, and cloud printing identity
before installation. See the
[`Phase 5 dev log`](docs/dev-logs/phase-5.md).

## Private-beta operations

Phase 6 adds atomic application and generic external-service quotas, existing
device-policy consolidation, feature kill switches, safe audit events,
structured correlation IDs, production CSP/security headers, release scanners,
repeatable fixtures, and the full live private-beta browser journey.

Platform administrators use `/app/admin/operations` to inspect bounded usage,
toggle application/external/device controls with optimistic concurrency, and
review sanitized audit events. Ordinary workspace owners cannot read this
surface or its audit table.

Production setup remains human-controlled. Start with:

- [`private-beta-checklist.md`](docs/operations/private-beta-checklist.md);
- [`production-setup.md`](docs/operations/production-setup.md);
- [`waf-and-rate-limits.md`](docs/operations/waf-and-rate-limits.md);
- [`backup-and-restore.md`](docs/operations/backup-and-restore.md);
- [`incident-response.md`](docs/operations/incident-response.md).

No script in this repository deploys production or mutates hosted
configuration without an explicit operator action.

## Canon and behavior changes

Numbered canon and machine-readable contracts are authoritative. Any behavior
change must update the relevant canonical text, contract, implementation, and
tests together. See root `AGENTS.md` before making changes.

## Integration schedules

The admin Scheduler supports Scryfall full-catalog/price and set-metadata refreshes
every 12 hours, daily, or weekly, plus daily/weekly MTGJSON and TCGCSV prices.
Schedules use an explicit UTC start time. Status also offers a manual MTGJSON
90-day backfill. The web only queues work. `Start-Talence-Platform` starts the
local queue worker. For manual foreground execution instead, open another
PowerShell in this repository:

```powershell
$env:TALENCE_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
# Set TALENCE_CATALOG_USER_AGENT to your real contact-bearing Talence user agent.
.\.venv\Scripts\python.exe -m talence_catalog work-queue --watch
```

For a single bounded pass, omit `--watch`. Start the worker only after configuring
the contact-bearing user agent. Keep `FEATURE_CATALOG_SYNC_ENABLED=true` in the
web server for manual sync; the database sync switch governs all queue execution.
See [the worker setup](services/catalog-worker/README.md#integration-queue-and-schedules)
for the protected GitHub runner. No hosted configuration is changed by local setup.

MTGJSON supplies marketplace retail/buylist prices; TCGCSV supplies Magic's
TCGplayer market/low/mid/high/direct-low metrics. These worker-only feeds use
exact identifiers and append immutable observations. Unified card detail links to
**All observations**, with feed, marketplace, price type, finish, currency, and
date filters. Scryfall refreshes preserve their observations too. Current
collection/deck estimates and robot snapshots continue to use Scryfall.
Existing Scryfall observations are seeded with their original dates; earlier
overwritten values cannot be recovered. The MTGJSON backfill is optional and
can add tens of millions of observations. See the
[pricing integration log](docs/dev-logs/pricing-integrations.md).

The unified card page includes set/language selection, Printed/Oracle text,
legalities/rulings, TCGplayer Market/Card Kingdom retail/Scryfall USD quotes,
finish-specific history charts, and English-first printing comparisons. Catalog
images, prices, and links use the same representative printing; no iconic rank
is available in the imported data. Apply migration `20261126030000` and refresh
MTGJSON daily prices with worker 0.2.12 to populate original wording/rulings.
See [the card-page implementation log](docs/dev-logs/unified-card-page.md).

The card page uses a fixed, centered art background, a smooth identity gradient,
one combined name/information panel, compact finish and text toggles, legality
pills, and clickable printing previews.
Apply migration `20261126040000` for preview image URLs. Scryfall art-only URLs
and transparent-corner PNGs are already retained. See the
[visual refinement log](docs/dev-logs/card-page-visual-refinement.md).
The latest [art-background refinement](docs/dev-logs/card-art-background.md) uses
90%-opaque surfaces and the selected printing's art crop.
