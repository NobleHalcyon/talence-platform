# Collections overview refinement

Date: 2026-11-28

## Behavior and files changed

The Collections overview now has a heading-aligned Active/Archived/All select beside
an equally sized Add New button with a plus icon. Add New opens the shared creation
dialog. The eyebrow, explanatory subtitle, status button group and Open collection
buttons are removed. Each card is a single link with a separate ellipsis menu.

Cards show a default star before the name, a private lock after it, a compact card
count and estimated value, source/observation freshness and unpriced coverage in the value tooltip,
an optional description, and a small single-line Last Updated timestamp at bottom right.
The timestamp includes both collection metadata edits and committed inventory changes.
Private beta collections remain private; no public-sharing control was introduced.

The menu contains Set as Default, Archive/Restore and Delete. Lifecycle actions retain
confirmation dialogs and database capability checks. Every admitted member, including
a viewer, can set their own default to an active collection in the current workspace.
The server action changes only that profile field and detects concurrent workspace changes.

The value caret compares a complete current Scryfall estimate with the collection's
value at the end of yesterday in UTC. Prior holdings are reconstructed from current
balances minus inventory deltas committed today, including removals to zero and
backdated transactions. Prices match exact printing, finish, currency, feed, market
and estimate kind. Missing history, partial coverage, new collections and incompatible
providers suppress the caret. Equal values have no directional caret. A known empty
prior collection has a real zero value. Tooltip and screen-reader text explain the
comparison and historical price freshness.

- `apps/web/app/(authenticated)/app/collections/page.tsx`: overview header and toolbar.
- `apps/web/components/collections/collection-list.tsx`, `collections.module.css`,
  `collection-shared.tsx`, `lifecycle-control.tsx`: linked cards, dialogs, menus and feedback.
- `apps/web/components/shell/page-frame.tsx`, `page-frame.module.css`: optional centered header.
- `apps/web/features/collections/actions.ts`, `overview.ts`, `types.ts`, `parse.ts`,
  `preview.ts`: personal default action, exact decimal comparison, freshness and daily-value payload.
- `packages/ui/src/icon.tsx`, `overlays.tsx`, `primitives.module.css`, `index.ts`:
  shared glyphs and icon menu trigger, enabled-item keyboard navigation, dismissal and focus restoration.
- New focused tests: `packages/ui/tests/dropdown-menu.test.tsx`,
  `apps/web/tests/collections-overview.test.tsx`, `collections-default-action.test.ts`,
  `apps/web/e2e/collections-overview.spec.ts`, and database test `760_collection_overview.test.sql`.
- Existing `apps/web/e2e/collections-preview.spec.ts` now uses the new overview select
  and the current progressive inventory-filter labels. Database test
  `420_phase_4_deck_ownership_valuation_and_sources.test.sql` reads the catalog generation
  at fixture setup rather than assuming an empty, unversioned catalog.
- Canon 1.0.18 updates numbered sources 03, 06, 09 and 13, changelog, combined copy and manifest.

## Database changes

Applied `20261128010000_collection_overview_daily_value.sql` to local Supabase.
It adds private `collection_value_yesterday(uuid, text)`, a collection/commit-time index,
and extends the existing bounded `collection_list` wrapper with nullable `value_yesterday`.
The private helper is denied to client roles. Admission, workspace authorization,
cursor bounds, deck-source deletion guards and the public RPC signature are preserved.
No new tables, RLS policies, device contract changes or inventory mutations are needed.
The existing generated database types still match local Supabase.

## Validation

- Web/UI TypeScript checks and scoped ESLint passed.
- Focused web Vitest: 42 tests passed (overview, default action, existing collections
  data/actions/UI). Shared UI Vitest: 14 tests passed.
- New database suite: 24 assertions passed, covering UTC valuation, additions, removals
  to zero, backdated transactions, compatible price series, missing/partial prices,
  zero versus unavailable, workspace isolation, private function privileges, profile
  ownership, archived defaults and viewer defaults.
- Existing database schema, immutable ledger/idempotency, transfer/reversal/lifecycle,
  two-workspace RLS and deck-source/valuation regressions passed after correcting the
  populated-catalog fixture assumption.
- Playwright collections overview and existing collection journeys: 7 passed, 1 intentional
  skip (the same CSV HTTP contract is run only once). Desktop and Pixel 7 cover matching
  control sizes, heading alignment, keyboard menus, dialogs/focus, full-card navigation,
  archived/all filtering, inventory editing, history, imports and exports. Axe found no
  violations in the overview's main content; no horizontal overflow was detected.
- `npm.cmd run db:types:check` passed against local Supabase with the inherited
  `TALENCE_DATABASE_URL` override cleared for that command only.
- Canon manifest, architecture and secret guards, scoped Prettier and whitespace checks passed.

Key commands:

```powershell
npm.cmd run typecheck --workspace @talence/web
npm.cmd run typecheck --workspace @talence/ui
npm.cmd run test --workspace @talence/web -- tests/collections-overview.test.tsx tests/collections-default-action.test.ts tests/collections-ui.test.tsx tests/collections-actions.test.ts tests/collections-data.test.ts
npm.cmd run test --workspace @talence/ui -- tests/dropdown-menu.test.tsx tests/primitives.test.tsx
npx.cmd supabase migration up --local
npx.cmd supabase test db supabase/tests/database/760_collection_overview.test.sql
npm.cmd run test:e2e --workspace @talence/web -- collections-overview.spec.ts collections-preview.spec.ts --workers=2
node scripts/check-canonical-manifest.mjs
node scripts/check-architecture.mjs
node scripts/check-secrets.mjs
```

## Routes and visual review

`/app/collections` is the changed route. `?status_filter=archived` and
`?status_filter=all` remain bookmarkable and reset pagination when selected.
Creation and lifecycle dialogs use the existing server actions and detail routes.
Desktop and mobile screenshots were reviewed visually and retained at
`.talence/previews/collections-overview-desktop.png` and
`.talence/previews/collections-overview-mobile.png`. They show explicitly labeled
static preview fixtures; the preview's partial estimate intentionally has no caret.

## Setup, deviations and blockers

No manual local setup remains; refresh Collections. The migration must accompany the
normal release to any other database; no hosted deployment was requested or performed.
Existing unrelated working-tree changes, inventory data and running services were preserved.
No open implementation blockers. The comparison uses UTC days consistently with price
history and includes inventory changes; it is not a price-only portfolio-return calculation.

## Follow-up: remove inline provenance (2026-11-28)

The user's crossed-out source/date line is removed from overview cards. Its contents
are available in the existing value tooltip and card's accessible description.
Incomplete totals say Partial Estimated Value on the main summary line. The collection
list component, CSS, existing overview assertions and canon 1.0.19 were updated.
No database, function, policy or setup changes are required for this follow-up.

Follow-up validation: the existing overview Vitest suite passed all six tests;
`collections-overview.spec.ts` passed on desktop and mobile, including tooltip
provenance, accessibility and overflow checks. Scoped ESLint, formatting, the canon
manifest and whitespace checks passed. The screenshots above were refreshed.
