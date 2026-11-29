# PowerShell local startup command

Date: 2026-11-25

## Scope and implementation

- Added `scripts/Start-Talence-Platform.ps1` to locate the repository independently
  of the caller's working directory, check dependencies and environment setup,
  start Docker Desktop when necessary, start local Supabase, and run Next.js in
  the current terminal on loopback port 3000.
- Added `scripts/Install-Talence-PlatformCommand.ps1` to persist the
  `Start-Talence-Platform` function in the current user's all-hosts profile. The
  installer updates only its marked block and preserves unrelated commands.
- Added everyday startup, profile installation, and shutdown commands to
  `README.md`.
- This is local tooling. No migrations, database functions, RLS policies, product
  behavior, or machine contracts change. The launcher uses existing data without
  resetting, seeding, or importing the catalog.

## Validation

- Windows PowerShell 5.1 parser checks passed for both scripts.
- Installed twice into a disposable profile: existing functions remained
  callable, the generated command loaded, and the second install was byte-for-byte
  unchanged with exactly one launcher function.
- Installed into `C:\Users\judge\Documents\WindowsPowerShell\profile.ps1`;
  the existing host-specific `Start-Talence-Scanner` profile was preserved.
- Invoked the installed command from `C:\Users\judge` in a fresh shell. It
  started the previously stopped Docker Desktop engine, reused local Supabase,
  built the generated contract package, and started Next.js on port 3000.
- The first redirected startup exposed Windows PowerShell's treatment of native
  stderr as terminating errors. The launcher now checks native exit codes so
  successful Supabase/npm progress messages do not abort startup.
- HTTP checks returned 200 for `/` and `/login`, both with the Talence brand and
  password form. An anonymous `/app` request redirected to `/login`.
- Ctrl+C stopped the smoke-test web server and released port 3000. Docker and
  local Supabase remain running and ready for the next invocation.
- `prettier --check README.md docs/dev-logs/powershell-startup-command.md`,
  `npm.cmd run canon:validate`, and scoped `git diff --check` passed.

## Routes and manual setup

- `http://localhost:3000/` and `/login` serve the existing Talence sign-in surface.
- Existing Node/npm dependencies, Docker Desktop, and a configured
  `apps/web/.env.local` are required. The catalog worker is not an always-on web
  dependency.
- Open a new PowerShell terminal after installation, or dot-source
  `$PROFILE.CurrentUserAllHosts`. Install separately in PowerShell 7 if used.
- Ctrl+C stops the web server; `npx.cmd supabase stop` from the repository root
  stops local Supabase while retaining its data.

## Deviations and blockers

No canonical changes are needed for this local convenience command. Existing
unrelated application and canonical edits are outside this task. No blockers
remain; authenticated application flows were outside this startup smoke check.

## Supabase readiness correction - 2026-11-27

Docker Desktop restored the existing containers before PostgreSQL's health check
completed. The CLI reported `supabase start is already running` followed by
`supabase_db_talence-platform container is not ready: starting` and exited
nonzero. The launcher treated this transient startup state as a terminal failure.
Inspection shortly afterward showed a healthy database and a successful
`supabase status` result.

### Files and behavior

- `scripts/Start-Talence-Platform.ps1`: added `Start-TalenceSupabase`, which
  retries `supabase start` every five seconds for up to three minutes when the
  CLI reports a container is still starting. Other failures stop immediately;
  timeout messages include the local debug command. Native stderr remains
  visible, and only a successful CLI exit allows web startup.
- `scripts/tests/Start-Talence-Platform.Tests.ps1`: seven focused Pester
  regressions using a native `.cmd` fixture, with a mocked clock and sleep.
- `README.md`: documented the startup wait and error behavior.
- This dev log records the diagnosis and checks. No migrations, database
  functions, policies, product behavior, or machine contracts change. The
  existing profile function calls the updated script on every invocation.

The launcher retains the CLI's normal
[container health checks](https://supabase.com/docs/reference/cli/introduction#supabase-start).
It does not reset the database, bypass readiness, or restart healthy services.
The canonical package was read; no product-canon amendment is needed for this
local launcher correction.

### Validation and current state

- Windows PowerShell 5.1 parser checks passed.
- `Invoke-Pester .\scripts\tests\Start-Talence-Platform.Tests.ps1 -PassThru`:
  seven passed. Covers successful stderr output, sequential database/Auth
  startup, port conflicts, unhealthy containers, failed already-running
  responses, transition to permanent failure, and the three-minute timeout.
- `prettier --check README.md docs/dev-logs/powershell-startup-command.md`,
  `node scripts/check-canonical-manifest.mjs`, and scoped whitespace checks
  passed.
- Invoking the actual launcher from `C:\Users\judge` passed the Supabase
  startup step and contract build. Its attempt to start another web server
  correctly failed because port 3000 was already occupied by this repository's
  existing Next.js process. That process was left running.
- `http://localhost:3000/login` returned HTTP 200 with the Talence name and
  password form. The platform is already available in the existing server.

### Manual setup and limitations

No profile edit or reinstall is required. Future invocations use the corrected
launcher. The transient race is covered with native-process fixtures; Docker was
not restarted during validation because the user's platform was already
running. PowerShell 7 was not installed for an additional runtime check. No
blockers remain for the reported startup race.

## Copyable profile guide - 2026-11-27

- Added `docs/powershell-profile.md` with the complete profile function, the
  existing browser-opening behavior, and copy/save/reload/run instructions.
  The function invokes the repository launcher, which now includes the
  Integration Worker. It preserves foreground web-server output and cleans up
  its browser-wait job when the launcher exits.
- Added a link from the everyday startup instructions in `README.md`.
- Parsed every PowerShell block in the guide with Windows PowerShell 5.1 and
  loaded the function definition in an isolated scope without invoking it.
  Confirmed that the referenced repository launcher and Edge executable exist.
  Markdown formatting and scoped whitespace checks passed.
- Route: the browser opens `http://localhost:3000` after `/login` responds.
  No new screenshots were needed for this documentation-only addition.
- Manual setup: replace the existing function in `notepad $PROFILE`, save, and
  run `. $PROFILE` or open a new terminal. The actual profile was not edited.
- No migrations, database functions, policies, machine contracts, or runtime
  application files changed. No canon amendment or additional setup is required;
  no open blockers remain.

## Terminal and browser tabs - 2026-11-27

- Updated the complete function in `docs/powershell-profile.md` to invoke
  `wt.exe -w 0 new-tab`, targeting the most recently used Windows Terminal
  window. The new tab is named Talence Platform, uses the repository as its
  starting directory, and stays open after the launcher exits. Terminal creates
  a window when none is available. The original prompt returns immediately.
- Moved the startup script invocation and browser-wait job into the new tab's
  command. Its encoded argument preserves quoting across the two command-line
  parsers. PowerShell executes the existing `.ps1` inside Windows Terminal.
- The browser job waits up to ten minutes for `/login`, then opens
  `http://localhost:3000` through the default browser without forcing a new
  browser window. Browser link-opening settings determine tab placement. The
  job is cleaned up when the startup script exits.
- Updated the guide link description in `README.md`. The guide cites
  [Microsoft's Terminal command-line reference](https://learn.microsoft.com/en-us/windows/terminal/command-line-arguments#options-and-commands).
- Validation: all four guide code blocks and the embedded Terminal command
  passed Windows PowerShell syntax parsing. `wt.exe` and the existing launcher
  are installed. Prettier and scoped whitespace checks passed. A proposed
  mocked execution check was rejected by automatic approval review with
  `blocked by policy`; validation used parsing only. Actual Terminal/browser
  launches were not performed for this documentation amendment.
- Manual setup: replace the function from the updated guide in `$PROFILE`,
  save, and reload with `. $PROFILE`. The user's profile was not edited.
  Ctrl+C in the Talence Platform tab stops the web server; the background
  worker and Supabase retain their existing lifecycle.
- Files changed: the profile guide, README, and this log. No runtime application
  files, migrations, database functions, policies, or contracts changed. No new
  screenshots or canon amendment are required. No implementation blockers
  remain; interactive launch verification is a manual check.
