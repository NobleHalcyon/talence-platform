# 03 — Feature Specification

Version: 1.0.22
Status: Locked for the private-beta build unless marked Deferred

## 1. Release framing

The initial implementation is a **private beta**, not a public launch. Every dynamic application route requires an admitted user. The only anonymous surfaces are the branded sign-in landing/legal pages, login, and the invite/auth callback flow.

Features are prioritized as:

- **P0** — required for the first usable private-beta release;
- **P1** — required before the platform is considered robot-integration ready;
- **Deferred** — remembered in architecture but not implemented now.

## 2. Admission, authentication, and account lifecycle

### 2.1 Administrative invitation — P0

An authorized platform administrator can:

- enter an email address;
- choose an expiration date;
- add an optional note;
- issue the invite through Supabase Auth;
- see invite status: draft, sent, accepted, revoked, expired, or failed;
- resend when technically valid;
- revoke an unaccepted invitation.

The invitation action must first create or activate the corresponding `invited_users` record. A Supabase auth hook must reject creation of users whose normalized email does not have a valid invitation.

### 2.2 Invite acceptance — P0

The recipient can:

- follow the invite link;
- set a password through the managed auth flow;
- complete a minimal profile;
- enter the app only after admission finalization succeeds.

Admission finalization atomically:

- marks the invited-user record accepted;
- links it to the auth user;
- creates an active profile;
- creates a personal workspace;
- creates the owner's membership;
- creates a default MTG collection.

Repeated finalization must be safe and return the existing resources.

### 2.3 Login, logout, recovery — P0

- Username-or-email/password login. Handle-to-email resolution is trusted-server-only; Supabase Auth remains the credential and session authority, and failures do not disclose whether a handle exists.
- Logout from the current session.
- Password recovery for admitted users.
- Authenticated requests with inactive/suspended profiles are denied.
- There is no registration screen or public sign-up call.

### 2.4 Account settings — P1

- Display name.
- Unique handle.
- Avatar.
- Default workspace and collection.
- Preferred currency.
- Collection display preference.
- Deck display preference.

### 2.5 Account deletion — P1

The user may request account deletion only after ownership obligations are resolved. The final owner of a shared workspace cannot be deleted until ownership is transferred or the workspace is deleted.

## 3. Application shell and navigation

### 3.1 Shared shell — P0

Desktop/tablet primary navigation:

- Catalog
- Collections
- Decks

The canonical Talence emblem links to the dashboard, so Dashboard is not duplicated as a text link. The profile control opens an account submenu ordered as workspace selector, Devices, Admin for platform administrators, Settings, and Log Out.

Mobile primary navigation must keep the highest-frequency destinations reachable without horizontal scrolling. Contextual filters move into a drawer/sheet.
The compact bottom navigation contains Catalog, Collections, and Decks; account and administrative destinations remain in the shared profile submenu.

### 3.2 Workspace context — P0 foundation, P1 UI

All resource queries operate in an active workspace. The first UI may default directly to the personal workspace while still using workspace-scoped routes and data internally.

Workspace switching appears first in the profile submenu and lists every workspace accessible to the user.

### 3.3 Required page states — P0

Every data-driven route has explicit:

- loading;
- empty;
- error;
- success;
- permission denied;
- stale-data/freshness messaging where relevant.

## 4. Dashboard

### 4.1 Personal dashboard — P0

Show:

- total physical cards across the active workspace's default collection scope;
- unique printings;
- unique oracle cards;
- estimated current value;
- unpriced card count;
- collection last changed time;
- price observation freshness;
- recent inventory transactions;
- recent decks;
- connected device health summary when devices exist.

Dashboard cards link to the underlying detail route. Expensive aggregates use database functions or maintained summaries rather than repeated client joins.

## 5. MTG catalog

### 5.1 Catalog browse — P0

Admitted users can browse the Oracle-card catalog and may explicitly expand results to all eligible printings ingested by Talence.

Default browse scope emphasizes physical, non-digital printings while allowing an explicit switch to broader catalog records.
Oracle mode is the default and returns one deterministic representative printing per Oracle card after applying the active filters. A selected set therefore chooses that card's representative from the selected set.
Selecting **Return all variants** disables Oracle grouping and returns every eligible individual printing.
The initial browse is populated without requiring a search term.

View modes:

- card grid, the default whenever the browse route has no explicit view parameter;
- dense table/list.

The table remains an explicit URL-addressable view, but it does not replace the grid default for a later bare-route visit.
Grid requests use bounded responsive page sizes aligned to the active column count so a full page contains complete rows without requesting the full catalog.
Browse query parameters and results use a short-lived, admitted-user-scoped cache, and the browser preserves catalog scroll position so detail navigation and browser Back restore the recent browse state.

### 5.2 Search — P0

Search by card name with:

- normalized matching;
- prefix matching and single-word fuzzy/trigram support; multiple words require a full-text conjunction or a matching name prefix;
- minimum useful query length;
- automatic catalog requests after 500ms without typing, with immediate Enter submission; clearing restores browse, and one-character/composing input waits;
- infinite scrolling with bounded cursor requests;
- deterministic ordering.

Eager search preserves active filters, scope, sort, view, and responsive page size while resetting loaded batches. It replaces the current history entry without scrolling or losing input focus. Responses to older queries do not overwrite newer typing; browser Back restores the URL query. No browser request may query Scryfall directly for ordinary search.

### 5.3 Filters — P0

Catalog and collection browsing share one validated filter-tree contract. Search, compact quick filters for color identity, supertype, card type, subtype, set, rarity, and mana value, and active-rule chips occupy one bounded control surface. Quick-filter popovers overlay results without participating in page layout. Advanced filters open in a wide desktop panel or full-screen mobile sheet, with collapsible card, printing, and collection sections and a sticky apply footer. Sort remains in the aligned results toolbar and independently selects Name, Mana Value, Latest Printing Date, First Printing Date, or Price plus Ascending or Descending direction; bare catalog routes default to Name and Ascending.

Categorical controls are searchable multi-selectors with explicit include/exclude and any/all/exact states where meaningful. Set options display symbol, full name, and code; language options display human-readable names; card color and color identity use accessible mana symbols. Type line is normalized into separate supertype, card-type, and subtype filters. Numeric controls cover mana value, power, toughness, and loyalty; nonnumeric P/T/L values are included only by an explicit option. Legality, artist, keyword, rules-text, rarity, finish, release date, digital/default-object scope, and supported ownership fields are available. Price-availability, currency, price-range, flavor-text, and raw query-language controls are not browse filters.

Normal mode compiles separate fields into an AND group. Logic mode supports AND/OR groups plus NOT on rules or groups, with at most two nested group levels. The server validates the same typed model and compiles it without interpolating values into raw SQL. The serialized tree is URL-addressable so refresh, sharing, and browser navigation preserve state. Quick and advanced controls edit the same state.

Filter execution reads a rebuildable per-printing projection refreshed after successful catalog/search-index promotion; canonical catalog tables remain authoritative. Direct root-AND predicates prune indexed candidates before complete logic-tree evaluation. A browse request materializes its eligible keys once for exact count, sort, and pagination, maintains first/latest printing dates at Oracle-card level, and may reuse a short-lived exact count scoped to the normalized query/filter plus active catalog/search versions. Authenticated database work has a bounded operational timeout, currently 30 seconds for private beta; it must not scale from user-supplied filter complexity and should be reduced toward 12-15 seconds only after representative-volume plans prove the lower ceiling. Timeout, rate-limit, invalid-response, and service-availability errors remain distinguishable and request-correlated.

The advanced panel includes an unchecked **Return all variants** checkbox with the tooltip: "Select this to return all individual printings of a card. Leave this unchecked to only return one result per card."

Grid presentation is image-first. The browse surface omits import/freshness metadata and the explanatory Oracle-mode sentence. Hover and keyboard focus reveal the Oracle name above the image, compact nonfoil/foil prices below it, and folder-plus/list-plus actions for collection and deck entry. The image area links to card detail. Touch layouts keep the same information and actions available without hover.

Both grouped and all-variants catalog results show the selected printing's image, price, and detail link. Price floors across other printings are not used for these display values. There is no imported iconic-printing rank; retain deterministic filtered representative selection until an authoritative rank exists.

### 5.4 Unified card detail ? P0

Oracle and exact-printing entry points resolve to one `/app/catalog/printings/[printingId]` page. Existing Oracle links resolve a representative and redirect. Back to catalog is a 12px text link inside the main panel, directly above the name, with zero margin and only 5px vertical padding. It preserves browse state. Below the name, compact pill selectors show the selected set, collector number when needed, and language. Truncate the closed set label while keeping full option names. A compact sliding finish selector shares this row. Printing selectors are about 30% smaller than the preceding revision; provider icons and exact-printing USD prices sit at the lower-right of the header, on the same row as the printing selectors when space permits, without word labels. Narrow screens wrap the prices below while retaining right alignment. A 1px divider spans about 95% of the header width above the image/text. The card image is 85% of its preceding size. Legality pills sit below the text viewer in the same main panel.

The name, selectors, prices, card image, and card information share one continuous content surface. Show the face-aware card image on the left and Printed/Oracle text on the right. Prefer transparent-corner PNG images without an added image frame. A Printed/Oracle toggle switches the text at every viewport width, inside the information column and left-aligned with the name, mana facts, text, and legality fields. The image starts alongside the toggle on desktop, without an empty selector row above it. Each has name, mana cost/value, type, and rules text. Original wording comes only from explicitly printed metadata; missing text is not silently replaced with Oracle text. Add-to-collection retains exact printing/finish/condition/quantity selection. Legalities are compact format-name pills: green outline/text on dark backgrounds when legal; red outline/text and one diagonal slash behind readable text when banned or not legal; amber for restricted with exact status on hover/focus. Include rulings when available.

A fixed background below the application bar covers the viewport with the selected face's art crop, centered and enlarged with a 6px blur over dark gray. Missing or failed art leaves that neutral backdrop. A smooth WUBRG gradient overlays the art and fades out over the top 48% of the viewport, following the user's final 20% extension after doubling the initial 20% band. White uses near-white ivory, black near-black purple, and colorless silver-gray. Identities with three or more colors use a muted WUBRG palette to keep the art prominent. There are no sunburst rays. Coarse artifact stone with fractures at 30% layer opacity and enlarged, softly blurred, abstract enchantment starlight stay inside the gradient's fade mask. All major card-page surfaces are 85% opaque white; text and controls stay fully opaque. Structural lines and borders, including legality outlines/slashes, are about 10% darker than the preceding card-page revision. Decorative layers remain fixed while content scrolls.

Supplied local SVG pennants drape over the main panel's top-right edge in WUBRG order, with 5px between pennants and a 5px trailing inset. Use the colorless pennant for empty color identity. Display color names accessibly; the card's full color identity, not merely the selected face's colors, determines the pennants. Reserve layout space so neither long names nor five-color identities overlap controls on narrow screens.

### 5.5 Current provider prices ? P0

Show TCGplayer Market from TCGCSV, Card Kingdom retail from MTGJSON, and the Scryfall USD estimate. Hover/focus exposes provider, price kind, observation date and last refresh time. Source day precision is retained. Missing prices are absent, never zero. Green up/red down arrows include accessible direction text and compare with the most recent observation at or before the earlier of the previous distinct provider observation and 24 hours before the latest observation. Equal values and unavailable baselines have no arrow.

All prices lists English printings, retaining foreign collector numbers only when no active English equivalent exists in the same set. Use a two-letter language badge for those exceptions. One row per finish; columns are full set name, uppercase set code, collector number, language, rarity, finish, TCGplayer Market, Card Kingdom retail, and Scryfall estimate. Reads are paginated and missing amounts stay absent.

### 5.6 Price-display rules ? P0

- Never render null as zero; preserve actual zero observations.
- Expose estimate/source/type and freshness in provider tooltips or detailed rows.
- Do not apply condition multipliers in the first release.
- Collection/deck valuation remains based on Scryfall estimates.

The compact catalog-grid summary uses minimal Nonfoil/Foil labels and the selected printing's amount; full provenance and freshness are on detail surfaces.

### 5.7 Price history ? P0

The unified page charts the three named provider series, with foil/nonfoil selection (etched when available), provider visibility controls, and 30/90/365-day ranges. Use at most the latest retained observation per UTC day per provider. Charts show actual retained points, never invented earlier values. Non-English selections use the English printing with the same Oracle identity, set, and collector number; a concise caveat explains this. Without a matching English printing/finish the history stays empty.

All observations links to the detailed retained-history view. Filter feed, marketplace, price kind, currency, finish, and UTC start date; paginate older observations. Preserve date-only source precision and keep buylist/retail/named metrics distinct.

## 6. Collections and inventory

### 6.1 Collection management — P0

Users with appropriate workspace permission can:

- create a collection;
- rename it;
- edit description;
- choose a default cover printing;
- archive and restore it;
- soft-delete it;
- select it as a deck inventory source.

Private beta collections are private regardless of any future-facing visibility field.

The collection overview uses a single Active/Archived/All selector beside a plus-marked
Add New action. Each card opens the collection; a separate vertical-ellipsis menu
contains Set as Default, Archive/Restore, and Delete. A star before the name denotes
the viewer's default, and a lock after the name denotes private visibility.

Every admitted member, including a viewer, may choose an active collection in the
current workspace as their personal default. This updates only their profile default;
workspace permissions and default-collection lifecycle protections remain authoritative.

The collection detail header places the name at the top left with a settings gear beside
it. A compact Created/Updated line sits under the name. The settings dialog
contains name and description editing, background selection, a History link, and
confirmed Archive/Restore/Delete actions. Inventory is the default route; remove the
Inventory/History/Import CSV tabs. Import and Export live in the inventory toolbar.

Editors may save a shared collection background: default Talence, a site-published
curated asset, or an exact active catalog printing/face image. Published assets are
optional; an empty curated list must still allow default or catalog art. Selection,
name and description save atomically with optimistic concurrency. Catalog selection
uses bounded search and previews, not arbitrary URLs or raw UUID entry. Viewers can
read settings but cannot change them. The same saved image appears on its Collections
overview card and throughout inventory, history and import. Both surfaces share the
individual card view's 6px blur and image overscan, with readable scrims. Unavailable
assets fall back to the default. Existing cover printing is preserved.

Artwork selection uses dedicated name-only search: rank exact/prefix names first,
require every token, debounce at 350ms and cancel stale requests. Set/rules text cannot
admit unrelated artwork. Two-letter terms use name prefixes. Group known illustration
IDs, prefer English representatives, retain alternate artwork and both faces, and
paginate bounded results. Save changes applies the exact selected face to both surfaces.

### 6.2 Inventory views — P0

Provide:

- **Structured view** — compact rows optimized for editing;
- **Gallery view** — images with concise quantities and price.

Retire the Analytical web view. Existing analytical preferences/URLs fall back to
Structured; database aggregate helpers remain available without exposing a third view.

Every view uses the same underlying balances and filters.

Collection search uses Catalog's name/rules/type/set matcher and conjunctive multiword
behavior. Both surfaces share the 500ms typing debounce, immediate Enter, composition
handling, filter controls and chips. Finish, condition and quantity filters target
exact owned balance rows. Collection holdings are not collapsed to Oracle representatives
or hidden by catalog browse defaults.

Sorting applies on selection beside a two-icon view selector (table, grid), followed
by Import and Export. Gallery Select All aligns at the left of the same toolbar.
Structured rows put Select All in the first table header and use
card-name checkbox captions. Uppercase Set and Collector number have separate columns.
Language, abbreviated condition and foil/etched finish pills sit below the card name;
omit the Nonfoil pill. Compact unit prices retain update time, source, ingestion, stale
state and row total on hover/focus. Missing prices remain unavailable. Keep inventory
Updated and immutable quantity/bulk actions. Gallery cards put the checkbox, linked
name and uppercase set/collector context tightly above the image, with price and
language/condition/foil-or-etched pills on one line below. Place a vertical plus/value/
minus stepper at the image's middle-right; omit the redundant quantity badge.

### 6.3 Add inventory — P0

From catalog search or printing detail, the user can add:

- exact printing;
- finish;
- condition;
- quantity;
- optional note on the transaction.

The action creates an inventory transaction; it never mutates a balance without history.

### 6.4 Edit and remove — P0

Quantity changes create delta transactions. Removing a balance means applying a negative delta to zero, not deleting audit history.

The UI must prevent a quantity below zero and explain conflicts caused by stale client state.

Quantity changes auto-save without a Save button. Serialize writes per exact balance,
coalesce queued edits against the last acknowledged quantity, and use the immutable
ledger with expected-quantity guards and a fresh idempotency key per new attempt.
An uncertain retry reuses the exact original payload. At zero, wait three seconds
before sending the removal, allowing an increase to cancel it. Hide the entry only
after acknowledgment; errors keep it visible. Concurrent conflicts require a reload
before further editing. Bulk actions wait for outstanding quantity edits to settle.

### 6.5 Bulk actions — P1

- Multi-select rows/cards.
- Change condition.
- Change finish only when the target printing supports it.
- Move to another collection within the workspace using an atomic transfer transaction.
- Remove selected quantity.

### 6.6 Collection summary — P0

At minimum:

- total quantity;
- unique printing count;
- unique oracle-card count;
- estimated value by currency;
- unpriced quantity;
- finish and condition breakdown;
- latest inventory transaction time;
- latest price observation used.

Overview cards condense this to quantity and estimated value, with source/observation
freshness and unpriced coverage in the value's tooltip and accessible description.
Label incomplete amounts Partial Estimated Value. Omit a separate inline provenance row.
Keep a bottom-right Last Updated
timestamp (the later of collection metadata and the latest committed inventory change).
The detail header shows only two large totals: card quantity and estimated value,
with the same daily comparison rules. Source, observation range, missing/stale coverage
and comparison details are available on value focus/hover. Remove the old summary
panel grid and inline editing/lifecycle controls. Header totals always describe the
whole collection, independently of inventory search and filtering.

A directional caret compares the complete current Scryfall estimate to the collection's
value at the end of the previous UTC day, including inventory changes. Reconstruct
prior holdings from the immutable ledger, and use the latest matching Scryfall price
observation strictly before the day boundary. New collections, incomplete price coverage,
missing history, or mismatched current providers have no caret. An unchanged value has
no directional caret. A known empty prior collection can have a real zero valuation;
missing prices are never zero.

### 6.7 Transaction history — P0

Open History from collection settings. Keep the collection history title and Back to
inventory action, without an eyebrow, explanatory subtitle or collection section tabs.
Show immutable history with:

- source;
- actor user or device;
- timestamp;
- line count;
- quantity deltas;
- idempotency/reference information where safe;
- reversal relationship.

Authorized users may create a reversal; they may not edit committed history.

### 6.8 CSV import — P1

Workflow:

1. upload a bounded CSV;
2. parse in a staged job;
3. resolve by Scryfall ID when present;
4. otherwise resolve by set code + collector number + language;
5. use name matching only for review suggestions;
6. show a preview with matched, ambiguous, and rejected rows;
7. require confirmation;
8. commit one idempotent inventory transaction;
9. provide a downloadable error report.

Ambiguous rows must never silently select a printing.

### 6.9 Export — P1

Export balances with stable identifiers and enough metadata to re-import:

- Scryfall printing ID;
- oracle ID;
- name;
- set code;
- collector number;
- language;
- finish;
- condition;
- quantity.

## 7. Deck building

### 7.1 Deck management — P0

Users can:

- create, rename, duplicate, archive, restore, and delete decks;
- choose a format;
- choose one or more collection inventory sources;
- choose a cover/preferred commander image;
- add notes and tags.

### 7.2 Deck editor — P0

The editor supports:

- catalog search within the editor;
- adding an oracle card to a zone;
- quantity changes;
- moving entries between zones;
- optional preferred printing;
- removal;
- compact list and visual grouping;
- immediate ownership and validation feedback.

Desktop drag-and-drop may be implemented, but every operation also has a click/tap control.

### 7.3 Ownership analysis — P0

For each entry show:

- required quantity;
- owned quantity across selected collection sources and all printings of the oracle card;
- missing quantity;
- preferred-printing quantity owned;
- estimated preferred-printing cost when priced.

### 7.4 Deck valuation — P0

Show:

- value of selected preferred printings;
- estimated acquisition value of missing preferred printings;
- unpriced entry count;
- price provider/freshness context.

### 7.5 Baseline validation — P0

Implement deterministic validation for supported formats using ingested legalities and configured format rules:

- card-count limits;
- copy limits;
- banned/not-legal cards;
- commander count;
- commander color identity;
- sideboard constraints where applicable.

Validation results are explanatory and advisory; the user may continue editing an invalid deck.

### 7.6 Import/export — P1

- Plain-text decklist import with review for unresolved cards.
- Plain-text export.
- Stable JSON export for future integrations.

### 7.7 Recommendations — Deferred

No EDHREC scraping, AI recommendations, automated optimization, synergy scoring, or meta analysis in the initial build.

## 8. Devices and third-party machines

### 8.1 Device registry — P1

Authorized workspace members can:

- register a device;
- name it;
- classify its type;
- view last-seen time and catalog version;
- rotate credentials;
- revoke credentials;
- suspend the device;
- delete it after revocation.

### 8.2 Credential issuance — P1

The raw credential is displayed exactly once. The UI requires explicit confirmation that the user has stored it.

### 8.3 Collection grants — P1

Grant per collection:

- inventory read;
- inventory write;
- run-summary write.

No implicit workspace-wide device access.

### 8.4 Inventory batch — P1

A device can post an atomic batch of printing-level deltas with:

- idempotency key;
- catalog snapshot version;
- collection ID;
- occurred time;
- line items;
- optional run reference.

The API returns the stored result. Replaying the identical request returns the same result. Reusing the key with a different body returns conflict.

### 8.5 Run summaries — P1

A device may post counts and result metadata. Cloud storage of motion plans, moves, sensor readings, and camera frames is prohibited by default.

### 8.6 Catalog distribution — P1

A device can fetch the latest compatible manifest and a short-lived download URL for an immutable SQLite snapshot.

## 9. Narrow administration

### 9.1 Invite administration — P0

Required as described above.

### 9.2 Integrations administration — P0/P1

Local development Status shows three horizontal heading-sized labels above the
table: Docker, Supabase, and Integration Worker, each with a leading green online
or red offline dot. Expose the state in hover and assistive text; wrap on narrow
screens. Checks refresh every ten seconds, independently of queued jobs. An
unavailable check never retains a green state. Host diagnostics are admitted
platform-admin-only, local-development-only, and expose no process IDs or secrets.

The admin context pane groups Users → Invitations, Integrations → Status / Scheduler / Logs, and Operations. Catalog administration moves to `/app/admin/integrations`; the former `/app/admin/catalog` route redirects there.

Status shows five refreshable datasets: Scryfall `/bulk-data` → `all_cards` (full catalog and prices, including sets), Scryfall `/sets` (set metadata only), MTGJSON `AllPricesToday` (daily prices), MTGJSON `AllPrices` (manual 90-day history), and TCGCSV `/tcgplayer/1/{group}/prices` (Magic prices). MTGJSON's exact identifier file is a dependency of both new providers. Columns are Provider, Data Set, Last Updated (last successful data write), Last Sync Attempt, Sync Status, and Next Scheduled Sync. Each row has a manual Sync action. Queued and running attempts display In progress. Last Updated is retained after failures and unchanged-source checks. Provider CDN art and symbols are delivered on demand and are not scheduled datasets.

Catalog counts remain in a vertical right-hand panel occupying at most 20% of the desktop content width. Mobile stacks the table rows and statistics. Omit the introductory description, catalog-version/freshness banner, source-file diagnostics, separate Manual Sync and Queued Imports panels, and recent-history table from Status.

Scheduler manages workspace-scoped schedules for platform administrators with workspace editor-or-higher access. Supported scopes are full catalog plus prices, set metadata, MTGJSON daily prices, and TCGCSV prices. Each schedule has a UTC next-run instant, a daily/weekly interval (also 12-hour for Scryfall), an enabled flag, and an optional forced full-catalog Scryfall reimport. MTGJSON's 90-day backfill is manual-only. Administrators may create, edit, pause, or delete schedules. Concurrent stale edits fail explicitly; deleting a schedule retains its attempt history.

Logs shows recorded manual, scheduled, CLI, and fixture integration attempts, including pre-download failures for queued work. It supports dataset, status, trigger, inclusive UTC date-range filters, and bounded cursor pagination. Expandable details include safe failures, run ID, queued time, worker version, and resulting catalog version. Unknown times remain absent rather than fabricated.

### 9.3 Security and usage health — P1

Show:

- recent denied device requests;
- external-service guard status;
- current feature kill switches;
- quota/budget counters;
- deployment links/instructions, not raw secrets.

## 10. Deferred product expansion

### Multi-user workspaces

Member invitation UI, ownership transfer, and activity feeds. The data model and RLS exist from the beginning.

### Store inventory operations

Locations, acquisition lots, cost basis, buylist intake, stock states, transfers, sales, fees, taxes, repricing, listing channels, and margin.

### Marketplace and trading

Inventory reservations, listings, orders, payments, shipping, trades, reputation, and disputes.

### Events and storefronts

Store pages, event advertising, tournament discovery, and registration.

### Mobile scanning

Phone camera capture uses the same catalog identity and inventory transaction contracts.

### Subscription and hardware entitlements

Plans, features, seats, hardware-bundled premium periods, and annual renewals.

### Other games and non-TCG inventory

Require a separate catalog/identity mapping rather than adding arbitrary game-specific columns to MTG tables.

### Supplemental catalog scope and printing treatments

Default catalog browse excludes playtest-tagged cards in any set, silver-border/acorn joke cards, nonplayable cards in Scryfall funny sets, art-series inserts, pack-front layouts, memorabilia (including celebration and collector/display reproductions), tokens/emblems, and oversized objects. A funny set alone does not hide a card that is legal or restricted in a supported format. Playable Secret Lair Artist Series cards remain ordinary printings. The quick-filter boolean Show supplemental cards reuses nondefault=1, restores the retained objects, and composes with search, filters, sorting, and incremental loading. It does not imply digital inclusion. Exact detail links and existing collection holdings remain available.

Preserve bounded MTGJSON UUID, illustration UUID, reciprocal variation UUIDs, promo types, full-art and textless flags with the printed face. Collector-number options show the complete number and provider-derived treatments such as Galaxy foil, Surge foil, Etched, and Thick stock. Original wording may be resolved from a reciprocal MTGJSON variation only when the active printing has the same Oracle identity, set, language, face/name, and non-null illustration UUID; all candidate original name/mana/type/text tuples must agree and any existing exact fields must agree. Textless cards do not inherit wording. Exact metadata stays unchanged and the response identifies the source printing/collector number. No match or conflicting evidence leaves the original absent, with Printed disabled and Oracle displayed.
