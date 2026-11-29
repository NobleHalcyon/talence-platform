# Local integration service indicators and worker startup

Date: 2026-11-27

## Behavior and files changed

The local Integration Status page now shows Docker, Supabase, and Integration
Worker as three horizontal heading-sized labels with a leading green or red dot.
The labels wrap on narrow screens. Accessible names and hover text identify each
service as online, offline, or unavailable when the check itself fails. The page
refreshes service health every ten seconds while visible.

- `packages/ui/src/service-indicator.tsx`, its CSS Module, and `index.ts` provide
  the shared semantic indicator using existing typography and color tokens.
- `apps/web/components/admin/integration-services.tsx`,
  `integrations.module.css`, and
  `app/(authenticated)/app/admin/integrations/page.tsx` place the indicators above
  the existing Integration Statuses heading and table.
- `apps/web/features/integrations/services.ts` and
  `app/api/admin/integrations/services/route.ts` supply a server-only, platform
  administrator-gated local health check. Responses are uncached; concurrent
  Docker checks are coalesced for five seconds. Hosted/production environments
  do not expose local desktop diagnostics.
- `scripts/lib/local-service-status.mjs` and its `.d.mts` declaration check the
  Docker engine, the five core Supabase containers, and a fresh heartbeat from
  a live worker process. Health responses expose only booleans and a timestamp.
- `services/catalog-worker/src/talence_catalog/heartbeat.py` and `cli.py` add an
  optional `work-queue --heartbeat-file` argument. The worker publishes presence
  every five seconds during idle polling and long imports, removes its own
  heartbeat on exit, and honors a stop request between queue passes.
- `scripts/start-integration-worker.mjs` starts a hidden background worker using
  the repository's Python environment and local Supabase database. It waits for
  a heartbeat before reporting success, reuses a running worker, and serializes
  concurrent startup attempts. `--stop` lets the current job finish before exit.
- `scripts/Start-Talence-Platform.ps1` invokes the worker launcher after Supabase
  becomes ready and before starting Next.js. Ctrl+C stops the web server while
  Supabase and the worker continue running.
- `.gitignore` excludes `.talence/`, which holds the heartbeat, startup lock,
  stop request, and worker log. `README.md` and the worker README document startup,
  shutdown, and optional worker environment overrides.
- Tests were added in `scripts/tests/local-service-status.test.mjs`,
  `services/catalog-worker/tests/test_heartbeat.py`, and
  `apps/web/tests/integration-services{,-route}.test.ts(x)`. The existing
  `apps/web/e2e/admin-integrations.spec.ts` now checks the indicator row.
- Canon 1.0.17 updates numbered documents 03, 04, 07, 09, and 13, the changelog,
  combined canon, and manifest to record the local-only indicators and worker
  lifecycle. This development log records the phase.

No database migrations, database functions, RLS policies, device contracts, or
inventory mutation behavior were added or changed in this phase.

## Validation

- `node --test scripts/tests/local-service-status.test.mjs`: two tests cover
  live/dead/stale/malformed heartbeats and all core container readiness states.
- `Invoke-Pester .\scripts\tests\Start-Talence-Platform.Tests.ps1 -PassThru`:
  seven existing Windows PowerShell 5.1 startup/readiness regressions passed.
  Parsing the updated launcher also passed.
- Focused Python pytest run for `test_heartbeat.py`, `test_cli.py`, and
  `test_integrations.py`: 12 passed. Network behavior uses fixtures/mocks.
- Focused Vitest run for service UI, service route, integration data, and actions:
  15 passed, including authorization-before-probing, preview isolation, polling,
  failure handling, and no-store responses.
- `npm.cmd run test:e2e --workspace @talence/web -- admin-integrations.spec.ts`:
  four passed across desktop and mobile, including keyboard navigation,
  accessibility checks, and horizontal overflow checks.
- Web/UI TypeScript checks, worker mypy, scoped ESLint, Ruff lint/format, and
  Prettier passed. Canon manifest validation and architecture/secret guards
  passed; scoped whitespace validation passed.
- Started the actual local worker successfully. A second launch reported that
  it was already online. The live probe reported Docker, Supabase, and the worker
  online. A read-only database check confirmed the queued Scryfall import was
  running, with MTGJSON and TCGCSV waiting behind it. An anonymous request to the
  actual local service endpoint returned HTTP 403. The existing web server and
  queued jobs were preserved.

## Routes and screenshots

- `/app/admin/integrations`: indicator row above Integration Statuses. The local
  authenticated route uses live probes; the preview uses explicit fixtures.
- `/api/admin/integrations/services`: local development only, authenticated
  platform administrators only; no process IDs, credentials, or raw CLI output.
- Desktop and mobile screenshots were visually reviewed at
  `apps/web/test-results/admin-integrations-integra-e6951-yout-and-correct-navigation-chromium/status.png`
  and the corresponding `-mobile-chromium/status.png` path. The preview deliberately
  shows the worker offline to verify the red state.
- Computer Use inspection of the signed-in browser was blocked because it could
  not verify the current Windows browser URL. No further computer interaction
  was attempted. Live service probes and the automated browser checks completed.

## Setup and limitations

No profile edit or reinstall is required: the existing `Start-Talence-Platform`
function calls the updated repository script. Refresh the Integration Status
page to see the indicators. The worker has been left running.

Future checkouts require the existing Python setup (`scripts/setup-python.ps1`)
in addition to Node dependencies, Docker Desktop, and local Supabase. Optional
`TALENCE_*` settings can be placed in ignored
`services/catalog-worker/.env.local`; the launcher always obtains the database
URL from local Supabase. Its default provider User-Agent identifies this
repository and can be overridden with `TALENCE_CATALOG_USER_AGENT`.

To stop the background worker from the repository, run
`node scripts/start-integration-worker.mjs --stop`. It finishes its current job.
To start it without restarting the web server, omit `--stop`.

This is a local background process, not an installed Windows service. It starts
with the platform command and does not automatically restart after a crash or
Windows reboot. Worker presence indicates a live process with a fresh heartbeat;
individual integration failures remain visible in the existing logs. No
implementation blockers remain.
