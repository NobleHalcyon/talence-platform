# 13 — Decision Ledger

Version: 1.0.22
Status: Locked record

## A. Locked decisions

### Product and scope

- Greenfield rebuild; existing code is not preserved.
- Initial product is invite-only private beta.
- Product is useful without robot hardware.
- First game is MTG.
- Mobile-friendly collection tracking and deck building are core.
- Third-party machines post collection updates through a stable API.
- Cloud and robot are separate projects/systems and separate repositories/deployments.

### Web stack

- Next.js App Router + React + TypeScript.
- Vercel hosting.
- CSS Modules and shared token/class CSS.
- No Tailwind or utility-class-wall styling.
- Supabase SSR session integration.
- Route Handlers implement initial external API.

### Backend/data

- Supabase PostgreSQL, Auth, and Storage.
- RLS on exposed tables.
- PostgreSQL functions own atomic inventory/admission behavior.
- No custom human password/session implementation.
- No MongoDB cloud architecture.

### Admission and tenancy

- Public signup disabled.
- Production sign-in and password recovery use CAPTCHA/bot protection plus provider/WAF rate limits.
- `app_private.invited_users` is in the auth creation chain.
- Supabase Before User Created hook rejects uninvited emails.
- Acceptance finalization creates profile, personal workspace, owner membership, and default collection atomically.
- Workspace is the ownership root.
- Fixed roles: owner/admin/editor/viewer.
- Global admission invite and workspace membership invite are separate concepts.

### Catalog and pricing

- Scryfall initial provider.
- Bulk-worker ingestion, not browser/live per-card lookup.
- `all_cards` source for complete language-specific catalog.
- Current price keyed by printing/provider/currency/finish.
- Immutable history separates provider feed, marketplace, price kind, currency, finish, and observation time.
- MTGJSON daily retail/buylist prices plus manual rolling 90-day backfill; TCGCSV daily Magic/TCGplayer metrics.
- Explicit Scryfall/TCGplayer identifier crosswalks preserve reused product IDs; no name-based price matching.
- New pricing feeds append atomically without changing default Scryfall collection/deck estimates or robot snapshot contents.
- Price source and observation time shown.
- Missing price is unknown.
- Scryfall estimate not storefront/accounting truth.
- Python 3.13 catalog worker.
- Workspace-scoped admin integration schedules with UTC interval recurrence; global catalog attempts remain system-owned.
- Queue execution uses the existing Python worker/GitHub Actions boundary, with an optional local polling loop.
- PostgreSQL search initially; no paid search provider.

### Inventory and decks

- Inventory balance key: collection + printing + finish + condition.
- Immutable transaction ledger plus materialized balances.
- All mutations atomic and auditable.
- Deck entries reference oracle cards with optional preferred printing.
- Deck ownership aggregates across selected collection sources.

### Devices and robot

- Machine credentials distinct from human auth.
- Raw credential shown once and not stored.
- Explicit collection grants.
- Idempotency required for machine mutations.
- Robot downloads immutable SQLite catalog snapshots.
- Robot works offline.
- No remote motion start.
- Cloud stores thin run summaries only.

### Cost/security

- Anonymous dynamic app data denied.
- Metered services server-only through quotas/circuit breakers.
- Images not proxied/transformed by paid infrastructure by default.
- Vercel WAF/Spend Management and Supabase Spend Cap/configuration are production gates.

### Unified card detail (2026-11-26)

Oracle and printing detail are one selected-printing page. The catalog's representative image, link, and prices must agree. No provider iconic-printing rank is currently imported; preserve deterministic selection instead of inventing one. MTGJSON original wording/rulings extend the existing price import atomically. TCGCSV Market, MTGJSON Card Kingdom retail, and Scryfall estimates remain separate. History comparisons and foreign English fallback follow the exact rules in 03/07. The fixed art-crop background and top color-identity gradient/stone/constellations are an explicit exception to the otherwise neutral application canvas. The 2026-11-26 visual revision supersedes side-by-side text columns with an always-available Printed/Oracle toggle, compact legality pills, and exact-printing hover previews. The subsequent user refinement replaces sunburst rays with centered, lightly blurred art, fixes background layers in the viewport, extends the gradient from 20% to 48% of viewport height, and merges name/information surfaces at 90% opacity. The compact-layout revision places the small back link inside the panel and legalities below the text viewer, shrinks selectors/image, and adds a 1px divider. The subsequent pennant revision below defines the current price placement and surface opacity. White becomes ivory, black near-black purple, and larger identities use muted WUBRG tones; artifact texture uses rocky relief at 30% layer opacity for a subtler decoration. Catalog search waits 500ms after typing and limits trigram fallback to single words, preserving conjunctive multiword results.

### Supplemental browse and printing variants (2026-11-26)

Default catalog browse excludes playtest-tagged cards in any set, silver-border/acorn joke cards, nonplayable cards in Scryfall funny sets, art-series inserts, pack-front layouts, memorabilia (including celebration and collector/display reproductions), tokens/emblems, and oversized objects. A funny set alone does not hide a card that is legal or restricted in a supported format. Playable Secret Lair Artist Series cards remain ordinary printings. The quick-filter boolean Show supplemental cards reuses nondefault=1, restores the retained objects, and composes with search, filters, sorting, and incremental loading. It does not imply digital inclusion. Exact detail links and existing collection holdings remain available.

Preserve bounded MTGJSON UUID, illustration UUID, reciprocal variation UUIDs, promo types, full-art and textless flags with the printed face. Collector-number options show the complete number and provider-derived treatments such as Galaxy foil, Surge foil, Etched, and Thick stock. Original wording may be resolved from a reciprocal MTGJSON variation only when the active printing has the same Oracle identity, set, language, face/name, and non-null illustration UUID; all candidate original name/mana/type/text tuples must agree and any existing exact fields must agree. Textless cards do not inherit wording. Exact metadata stays unchanged and the response identifies the source printing/collector number. No match or conflicting evidence leaves the original absent, with Printed disabled and Oracle displayed.

The subsequent visual refinement keeps full collector labels, aligns the text toggle with its information column, and uses smooth horizontal WUBRG blending with a gradual vertical fade. The user rejected diagonal bands and color plateaus.

### Infinite catalog scrolling (2026-11-26)

Catalog grid and table results use infinite scrolling rather than Previous/Next controls. The first batch is server-rendered; approaching the end appends another bounded cursor batch through the admitted-only GET /api/catalog/search route. Keep a keyboard-accessible Load more fallback, loading feedback, and an explicit Retry after failures without removing loaded cards. Only one continuation request may run at a time. Search, filters, scope, sort, view, or responsive batch-size changes reset the loaded list and cancel stale continuations. Catalog generation, count, or currency changes and repeated cursors require a reload instead of mixing results.

Recent loaded results are retained only in bounded browser memory, keyed by admitted viewer, workspace, and complete query, for up to five minutes, six queries, and 2,000 retained items in total. An admitted server response with matching first-batch identity/prices, catalog version, currency, and count is required before restoring a tail. Restore saved scroll position after those rows render; expired or evicted entries start from the server batch. Appending does not advance the URL cursor or create history entries. Existing keyset RPC bounds, RLS, admission, and search quotas still apply.

No database migration, function, policy, or device-contract change is required. Collection mutation attempt keys stay stable for each rendered printing while batches append.

### Card identity pennants and compact header (2026-11-26)

Supplied local SVG pennants drape over the main panel's top-right edge in WUBRG order, with 5px between pennants and a 5px trailing inset. Use the colorless pennant for empty color identity. Display color names accessibly; the card's full color identity, not merely the selected face's colors, determines the pennants. Reserve layout space so neither long names nor five-color identities overlap controls on narrow screens.

Prices sit at the lower-right of the header on the same row as the selectors when space permits. The Printed/Oracle selector is inside the right-hand text column, aligned with its fields; the image moves up beside it. Surfaces are 85% opaque and card-page borders/lines are 10% darker. These explicit placements supersede the earlier upper-right prices and full-width text-selector row. No data, authentication, or database contract changes.

### Local service presence and worker startup (2026-11-27)

Local admin Integrations Status displays live Docker, Supabase, and Integration
Worker indicators. Probes are read-only, bounded, server-side, and unavailable to
non-admins and hosted deployments. A worker is online only with a live process
and a fresh private local heartbeat, including while idle. The PowerShell
launcher starts or reuses one background worker against the existing local
database. An explicit stop request finishes the current job. No cloud database
schema, RLS policy, or device contract changes are required.

### Compact collection overview (2026-11-28)

Use a heading-aligned status selector and Add New dialog, fully linked collection cards,
semantic default/privacy icons, and a shared ellipsis menu with lifecycle confirmations.
Set as Default is a personal preference available to admitted viewers as well as editors;
it must not grant inventory write permissions or switch workspaces.

Daily direction means current collection value versus holdings at the end of the prior
UTC day, including inventory changes. Derive it from committed ledger deltas and matching
historical Scryfall observations. Missing or partial history suppresses the caret, and a
known empty collection is distinguished from unavailable prices. Keep provider/freshness
and unpriced coverage in the compact estimate's tooltip and accessible description,
labeling incomplete amounts Partial Estimated Value without a separate provenance row.
Existing list authorization,
pagination, deck-source delete guards and inventory immutability are unchanged.

### Collection detail settings and backgrounds (2026-11-28)

Replace the detail page's introductory/summary panels with a full-width name/date
header, two large totals and a settings gear. Editing and confirmed lifecycle
operations belong in the shared dialog. The compact-controls revision below relocates CSV actions. Preserve source/freshness on the
estimate through focus/hover, and reuse the exact daily valuation semantics.

Background choice is shared collection metadata, not a personal preference. Use an
atomic editor-authorized settings RPC with optimistic concurrency. Site backgrounds
are privileged publication configuration in a private RLS registry, initially empty;
catalog choices reference an exact active printing and face. Restrict image origins,
keep existing covers and immutable inventory untouched, and fall back when published
assets are withdrawn. The supplied assets can be published later without a UI rewrite.

### Collection artwork and inventory browsing (2026-11-28)

Artwork selection searches names independently of general catalog browse. Use bounded
ranked results, known-illustration grouping, English preference and request cancellation.
A saved background resolves identically on the overview card and collection routes,
with shared blur/overscan tokens and readable scrims.

Collection inventory shares Catalog's search and metadata filter semantics, preserving
exact owned finish/condition/quantity. Settings sit beside the name, sort auto-applies,
view controls use accessible icons, and compact prices retain provenance in focus/hover
tooltips. Keep exact selection, immutable quantity editing and lifecycle safeguards.

### Compact collection controls and quantity autosave (2026-11-28)

Retire Analytical view and the Inventory/History/Import CSV tabs. Default to inventory,
link History from settings, and place Import/Export after sort and table/grid controls.
Align Gallery Select All left on that toolbar. Compact gallery headers precede images;
price and condition/language pills sit below, with a vertical quantity stepper over the
middle-right of the image. Keep price provenance available on focus/hover.

Auto-save exact-balance quantity changes using the existing immutable transaction RPC,
workspace/editor checks, expected quantities and unique attempt keys. Serialize pending
writes per balance; uncertain retries keep every payload field unchanged. Delay a zero
write three seconds, cancel when increased, and hide only after acknowledgment. Keep
errors visible and require fresh state after concurrent conflicts. No direct balance
writes or audit deletion, and no new database schema or policy changes are required.

## B. Deferred decisions/features

- Public catalog and public/unlisted collection/deck pages.
- Workspace membership UI beyond foundation.
- Social login and MFA beyond provider-ready architecture.
- Native mobile app.
- Mobile camera scanning.
- Condition-specific/store-grade valuation, automatic provider selection, and TCGCSV archive backfills.
- Store locations, cost basis, acquisition lots, sales, margin, tax.
- Marketplace, trading, storefront, event advertising.
- Subscription billing and hardware entitlements.
- AI/EDHREC-style recommendations.
- Other TCGs and non-TCG inventory.
- Cloud robot monitoring/configuration/fleet management.
- Dedicated FastAPI service; may replace Route Handlers behind same contract later.
- Durable hosted job platform beyond initial GitHub Actions worker.

## C. Prohibited without canonical revision

- Public self-registration.
- Custom storage of human passwords or refresh tokens.
- Device using a human auth session.
- Direct browser calls to paid/metered external providers.
- Direct client updates to balances or immutable history.
- Catalog mutation by ordinary users/devices.
- Tailwind as styling architecture.
- Cloud motion commands.
- Cloud storage of robot execution checkpoints as authority.
- Silent ambiguous CSV/card matching.
- Treating missing price as zero.
- Claiming Scryfall estimates are storefront-grade.
- Scraping EDHREC or relying on unofficial private endpoints.

## D. Open but non-blocking

- Production domain names.
- Exact Supabase and Vercel regions; choose co-located regions.
- Custom SMTP provider and email branding.
- Final Talence logo asset and favicon package.
- Exact daily catalog-sync time.
- Private-beta invitation expiry default (recommended 7 days).
- Hard-purge retention periods after private-beta observation.
- Commercial licensing path and future store-grade pricing provider.

Codex must expose these as configuration or documentation, not invent business commitments.
