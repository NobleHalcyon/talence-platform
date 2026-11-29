# Catalog infinite scrolling

Date: 2026-11-26

## Behavior

Catalog grid and table views append more results near the bottom instead of showing
Previous/Next controls. The initial batch still renders on the server. Loading is
single-flight, errors preserve existing cards and offer Retry, and Load more remains
available for keyboard users or browsers without IntersectionObserver.

Search, filters, supplemental/digital scope, variants, sort, view, and responsive
batch size stay in the URL. A changed query remounts the list and aborts the previous
continuation. Changed catalog generations, counts, currencies, or cycling cursors
require a reload; they cannot silently mix results. Appending retains stable
collection mutation keys and existing collection/deck actions.

Returning from a card restores recently loaded batches before restoring scroll.
Browser memory is scoped to viewer, workspace, and complete query, with matching
server first-batch data required. It retains at most six queries and 2,000 cards
in total for five minutes. Expired/evicted results restart with the server batch.
Scroll memory captures the browse offset before navigation instead of overwriting
it with the shorter detail page's offset during cleanup.

## Files changed

- `apps/web/app/(authenticated)/app/catalog/page.tsx` supplies the admitted browse
  scope; `app/api/catalog/search/route.ts` adds bounded, private/no-store continuation
  reads through the existing admission, quota, parser, and RPC path.
- `apps/web/components/catalog/catalog-infinite-results.tsx` handles appending,
  request cancellation, loading/retry, end detection, and browser restoration.
- `catalog-result-items.tsx` retains the existing grid/table rows and item actions
  in a client-compatible renderer; `catalog-results.tsx` supplies the server
  toolbar, first batch, and stable action seed.
- `catalog-page-state.tsx`, `catalog-browse-memory.tsx`, and `catalog.module.css`
  wire scoped state, safe scroll restoration, and concise loading controls.
- `apps/web/features/catalog/browse-cache.ts` implements bounded memory and
  Oracle/printing deduplication; `preview.ts` now supplies real fixture cursors.
- `apps/web/tests/catalog-infinite.test.tsx`, `catalog-search-route.test.ts`, and
  `apps/web/e2e/catalog-infinite.spec.ts` cover continuation and its failure paths.
- `docs/catalog-filtering.md` and canon 03/04/07/09/13, changelog, combined copy,
  and manifest describe the behavior in version 1.0.14.

## Database and contracts

No migrations, database functions, policies, grants, or device contracts changed.
Existing bounded keyset RPCs and admission/search-quota checks remain in force.
No local or hosted database writes were needed.

## Verification

- 51 focused Vitest tests passed across infinite results, continuation routing,
  catalog UI, query parsing, and data loading. Coverage includes duplicate events,
  stale responses, errors/retry, cache isolation/expiry, stable action keys, and
  generation/currency/count/cursor guards.
- 12 Playwright checks passed across catalog filtering and infinite-scroll specs
  in both browser projects. Verified grid/table continuation, nested main scrolling,
  no Previous/Next links, no URL cursor advancement, failures/retry, Back restoration,
  subsequent search reset, no browser errors, and existing filter accessibility.
- `npm run build`, `npm run typecheck`, and web ESLint passed.
- Canon manifest, architecture, secrets, release hygiene, browser-bundle checks,
  formatting, and `git diff --check` passed.

Commands: `npm run test --workspace @talence/web -- tests/catalog-infinite.test.tsx
tests/catalog-search-route.test.ts tests/catalog-ui.test.tsx tests/catalog-query.test.ts
tests/catalog-data.test.ts`; `npm run test:e2e --workspace @talence/web --
catalog-infinite.spec.ts catalog-filtering.spec.ts --workers=2`; the build/typecheck,
lint, formatting, and guard commands above. Browser checks used the isolated static
preview on port 3100 and fixture images, without querying external catalog providers.
The existing development server on port 3000 remained running.

## Routes and setup

- `/app/catalog`: scroll near the end to append results in either Grid or Table.
- `/app/catalog?nondefault=1&variants=all`: seven preview printings exercise a
  six-result phone batch followed by the final result.
- `/api/catalog/search`: validated continuation query; admitted-only with private,
  no-store responses and existing quota enforcement.

No manual setup, migrations, or new environment variables are required. No deployment
was performed. No deviations or open blockers.
