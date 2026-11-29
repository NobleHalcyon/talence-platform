# Admin integrations

Date: 2026-11-26 (America/Chicago)

## Delivered

- `/app/admin/integrations`: compact integration status table, per-dataset Sync
  actions, automatic status refresh, and a 17% desktop statistics column.
- `/app/admin/integrations/scheduler`: create, edit, pause, and delete schedules;
  full catalog/prices or set metadata; every 12 hours, daily, or weekly; explicit
  UTC first/next run; optional full reimport of unchanged source data.
- `/app/admin/integrations/logs`: all recorded attempts, with dataset, status,
  trigger, and inclusive UTC date filters, bounded cursor pagination, record
  counts, timestamps, and expandable safe error/run details.
- Shared left admin navigation: Users / Invitations, Integrations / Status /
  Scheduler / Logs, and Operations. Small screens use the shared drawer.
- The former `/app/admin/catalog` route permanently redirects to Integrations.
  The old source-file details, queue list, manual-sync panel, metadata line, and
  explanatory page copy are removed.

Current catalog sources are Scryfall `/bulk-data` selecting `all_cards`, `/sets`,
and Scryfall image/symbol assets fetched on demand. TCGplayer/Cardmarket price
estimates and identifiers arrive through Scryfall, without direct marketplace
API integrations. Supabase stores the imported results. The two refreshable
dataset rows cover the actual ingestion calls; CDN assets are not batch sync jobs.

## Files changed in this phase

- `apps/web/app/(authenticated)/app/admin/layout.tsx`, the new `integrations/`
  routes, the old `catalog/page.tsx` redirect, removal of the old catalog CSS,
  and removal of repeated tabs in `invites/page.tsx` and `operations/page.tsx`.
- `apps/web/components/admin/`: shared context navigation, Status, Scheduler,
  Logs, feedback/timestamps, automatic refresh, and CSS Modules.
- `apps/web/features/integrations/`: typed data loading, query/form validation,
  auth-bound server actions, and explicitly nonproduction read-only previews.
- `apps/web/features/catalog/actions.ts`: legacy action return route updated.
- `apps/web/lib/supabase/database.types.ts`: regenerated from local PostgreSQL.
- `apps/web/next.config.ts`, `playwright.config.ts`, and `tsconfig.json`: isolate
  the test preview/build directory from the user's running development server.
- Web tests: `integrations.test.ts`, `integrations-actions.test.ts`, and
  `e2e/admin-integrations.spec.ts`.
- `supabase/migrations/20261126010000_integration_administration.sql` and
  `supabase/tests/database/700_integration_administration.test.sql`.
- Worker `integrations.py`, `cli.py`, the subclass-safe database return type,
  `tests/test_integrations.py`, and README; `.github/workflows/catalog-sync.yml`.
- Root README, production setup guide, numbered canon 03/06/07/09/13,
  changelog, regenerated combined copy, manifest, and this log.

The repository already contained unrelated catalog, worker, setup, and canon
changes. Those edits were retained; this list identifies this phase's scope.

## Database and worker

Migration `20261126010000` adds workspace-owned `integration_schedules` with
default-deny RLS and `integration_schedules_admin_read`. Human roles cannot
write the table directly. Admin RPCs derive the actor from `auth.uid()` and
require both admission/platform administration and an editor-or-higher role
in the target workspace. Schedule edits/deletes use optimistic revisions and
audit events. Dispatch rechecks the authorizing user's current access.

New public functions: `admin_queue_integration_sync`,
`admin_save_integration_schedule`, `admin_delete_integration_schedule`,
`admin_integration_status`, and `admin_integration_logs`.

New private functions: `assert_integration_admin`, `queue_integration_sync`,
`dispatch_integration_schedules`, `next_integration_job`,
`begin_set_integration`, and `finish_set_integration`.

Import attempts gain dataset/workspace/schedule/occurrence/dispatch fields.
Existing historical attempts remain readable. Queueing coalesces duplicate
active requests, schedule dispatch coalesces missed intervals, and claims are
serialized. Abandoned claims/runs expire after 30 minutes without activity.
The worker retains a session advisory lock through discovery/download and
honors the database sync switch. The web Sync action also honors its existing
server feature flag. All new queue-driven attempts exist before network work.

Set-only refreshes validate and atomically upsert normalized metadata without
changing printings, prices, active full-catalog version, or published snapshots.
Full imports retain the existing staging/validation/promotion lifecycle.
Successful unchanged full imports do not move the Last Updated timestamp.

## Validation

- Local migration applied with `npx supabase migration up --local`.
- Focused pgTAP: **49 passed**, including RLS, role/workspace denial, stale
  revisions, queue replay, dispatch cadence, sync switches, atomic rollback,
  set-only preservation, pagination, revoked access, and abandoned claims/runs.
- Web suite: **283 passed / 50 files** using Vitest's forks pool. The initial
  threads-pool run was stopped after it stalled; no application change was
  made to the repository's default test runner.
- Worker offline suite: **112 passed**, three database integration tests
  deselected; all network paths use fixtures/mocks.
- Playwright: **4 passed**, desktop and Pixel 7; route redirect, navigation,
  table width, filters, errors, overflow, and axe accessibility assertions.
- Contract validation passed: three JSON Schemas, OpenAPI, SQLite, generated
  type drift checks, and **7 contract tests**.
- Production build, workspace/admin TypeScript checks, web ESLint, Python
  Ruff/format/mypy, database lint, local generated database type check,
  canonical manifest validation, architecture guard, and secret scan passed.
- One real local `work-queue --limit 1` pass succeeded with an empty queue.
- The full database suite was attempted against the populated development
  database. Older bootstrap tests require an empty admin database, and old
  bulk fixtures are expensive against the existing catalog. The run was
  stopped, its open test transactions rolled back, and the active catalog
  remained `mtg-20261125T222243Z-372850a4-s1`. No reset was performed.

Visually reviewed screenshots are in `apps/web/test-results/` under the
`admin-integrations-*` desktop/mobile output directories: `status.png`,
`scheduler.png`, and `logs.png`. These are read-only preview data; mutating
controls are intentionally disabled in that preview. Database mutation paths
are covered by pgTAP and the auth-bound server-action tests.

## Remaining setup and limitations

The user's local application points to the migrated local Supabase instance.
The persistent worker was **not** started: automatic approval review rejected
the hidden background-process launch with only `blocked by policy` as its
reason. Run the worker in a terminal from the repository root:

```powershell
$env:TALENCE_DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
$env:TALENCE_CATALOG_USER_AGENT = 'Talence-Catalog-Worker/0.2.11 (+https://github.com/NobleHalcyon/talence-platform)'
.\.venv\Scripts\python.exe -m talence_catalog work-queue --watch --poll-seconds 30
```

For hosted operation, deploy the migration/application/worker, configure the
protected `catalog-worker` environment's database secret and user-agent
variable, then set repository variable `TALENCE_CATALOG_WORKER_ENABLED=true`.
The workflow checks every 15 minutes; execution can lag the scheduled time.
Use a direct or session-pooled PostgreSQL connection. No hosted configuration
or deployment was performed in this phase. See the worker README and
`docs/operations/production-setup.md` for setup and gates.

An initial worker integration-test invocation inherited a hosted database URL.
Its safety guard refused the target before connecting or writing, but pytest
printed the connection string in its failure output. **Rotate that hosted
database password.** Subsequent tests explicitly cleared that variable or
used the verified loopback connection. No credential is recorded in this log.
