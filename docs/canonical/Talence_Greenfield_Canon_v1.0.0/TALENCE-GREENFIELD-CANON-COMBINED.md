# Talence Greenfield Canon - Combined Reading Copy

Version: 1.0.22
Generated: 2026-11-28

> The numbered source files remain the editing authority. This file is generated for convenient review and Codex context loading.

---

<!-- SOURCE: 00 - Canonical Authority.md -->

# 00 — Canonical Authority

Version: 1.0.0  
Status: Locked

## 1. Scope

This canon governs the Talence cloud platform, including:

- the web application;
- human identity and admission;
- workspaces and permissions;
- the Magic catalog and price estimates;
- collections and inventory history;
- decks and ownership analysis;
- registered machines and their cloud API;
- robot catalog artifacts;
- operational security and cost controls.

It does not govern robot motion, sensors, image-capture mechanics, deterministic movement planning, or hardware recovery. Those concerns belong to a separate robot project and consume the contracts defined here.

## 2. Greenfield rule

Talence is being rebuilt from scratch. Existing repository contents are not an implementation constraint.

Historical material may supply:

- product intent;
- vocabulary;
- user experience preferences;
- robot-domain invariants;
- long-term business goals.

Historical material may not silently supply:

- a framework;
- a database;
- a schema;
- an endpoint;
- a security model;
- a milestone boundary;
- a requirement to maintain compatibility.

## 3. Requirement states

Every material item is one of:

- **Locked** — required for the stated release or architecture.
- **Deferred** — intentionally not implemented now, but an extension point is defined.
- **Prohibited** — must not be introduced without a canonical change.
- **Open** — unresolved and non-blocking; Codex must not invent irreversible behavior.

Unlabeled normative statements in numbered canon are Locked.

## 4. Conflict resolution

When documents conflict:

1. the more specific numbered document controls within its scope;
2. machine-readable contracts control exact payload shape;
3. `13 - Decision Ledger.md` controls explicit locked/deferred/prohibited decisions;
4. unresolved conflicts stop implementation of only the affected behavior, not unrelated work.

## 5. Change discipline

A behavior change requires all of the following in one pull request:

- canonical text update;
- schema or API contract update when applicable;
- tests demonstrating the new behavior;
- a decision-ledger entry for architecture-level changes.

No version bump means no canonical architecture change.

## 6. Implementation-agent rules

Codex must:

- prefer small modules and explicit contracts;
- keep the browser, trusted server, catalog worker, and robot boundaries visible;
- use generated types where practical;
- implement authorization at the database and server layers;
- include loading, empty, error, and success states for every data-driven screen;
- preserve Windows-friendly local instructions;
- run tests without relying on production credentials;
- record assumptions in a dev log rather than hiding them in code.

Codex must not:

- preserve old code for compatibility;
- create public self-registration;
- put privileged secrets in browser code;
- let a machine authenticate as a human;
- call metered third-party services directly from the browser;
- use Tailwind or long utility-class strings as the styling system;
- put robot movement state in the cloud database;
- implement deferred marketplace, billing, store accounting, or AI recommendation systems.

## 7. Canon completion standard

This canon is implementation-ready when a competent engineer can determine:

- what the product must do;
- which system owns each datum;
- how identity and access work;
- which tables and invariants are required;
- how the catalog enters the system;
- how a robot integrates without sharing runtime state;
- which features belong in the first build;
- which decisions are intentionally deferred.

---

<!-- SOURCE: 01 - Product Charter.md -->

# 01 — Product Charter

Version: 1.0.0  
Status: Locked

## 1. Product statement

Talence is an invite-only, mobile-first Magic: The Gathering collection and deck-management platform. It maintains a searchable catalog and current price estimates, records auditable inventory changes, helps users build decks from cards they own, and accepts updates from Talence robots and approved third-party machines.

The cloud product must remain useful without a robot. The robot is a high-value client, not the organizing principle of the platform.

## 2. Immediate audience

### Personal collectors

They need to:

- browse the complete Talence MTG catalog;
- distinguish oracle identity from exact printings;
- track printing, finish, condition, and quantity;
- see source and freshness for price estimates;
- import and export inventory;
- build decks and understand owned versus missing cards;
- connect a personal sorter or scanner later.

### The product owner and invited testers

The first release is a controlled private beta. Admission is intentionally manual so traffic, support load, and metered-service usage remain bounded.

## 3. Near-term product goal

Deliver a production-shaped web application that is genuinely usable on a phone and supports this end-to-end path:

1. An administrator invites a user.
2. The user accepts the invite and creates their account.
3. Talence provisions a personal workspace and default collection.
4. The user browses the MTG catalog and sees price freshness.
5. The user adds or imports cards into a collection.
6. The user creates a deck and sees owned and missing quantities.
7. A registered machine can post an idempotent inventory update to a granted collection.
8. A robot can download a versioned SQLite catalog snapshot derived from the same cloud catalog.

## 4. Long-term audiences

### Independent sellers and show vendors

Future needs include portable inventory subsets, rapid intake, locations, price review, sales, and margin.

### Local game stores

Future needs include multiple employees, multiple locations, acquisition lots, cost basis, trade-in intake, storefront publication, event promotion, and broader non-TCG inventory.

### Hardware ecosystem

Future clients may include full sorters, countertop scanners, kiosks, mobile scanners, labeling systems, and certified third-party machines.

## 5. Product principles

### Cloud truth and edge truth are distinct

The cloud owns accounts, workspaces, catalog, collection inventory, decks, devices, and accepted run summaries. A robot owns motion, local sensing, local execution recovery, and its temporary operational state.

### Exact identity matters

Inventory references a printing. Deck construction and copy rules generally reference an oracle card. A physical robot may create temporary per-copy instance IDs without forcing the cloud to create a permanent row for every physical card.

### Inventory is auditable

Current quantity alone is insufficient. Every change is represented by an immutable transaction with one or more quantity deltas.

### Prices are estimates with provenance

Every user-visible price must state provider and observation time. Missing price is unknown, never zero.

### Mobile is a primary platform

A workflow that only works on desktop is incomplete. Drag-and-drop may enhance desktop use but may never be the only way to perform an action.

### Cost is a design constraint

External services are called through controlled server adapters with quotas, caching, rate limits, and kill switches. The private beta has no anonymous dynamic catalog or user-data access.

## 6. Initial-release capabilities

- invite-only human authentication;
- personal workspaces;
- mobile-first application shell;
- catalog browsing, search, filters, card detail, printings, faces, and price freshness;
- collection creation and inventory tracking;
- immutable inventory transaction history;
- CSV import and export;
- deck creation, editing, zones, ownership, missing cards, valuation, and baseline validation;
- device registration, credential rotation/revocation, and collection grants;
- idempotent device inventory batches;
- versioned robot catalog manifests and SQLite snapshots;
- narrow administrative screens for invitations, catalog sync, devices, and cost/usage health.

## 7. Explicit initial-release non-goals

- public self-registration;
- anonymous catalog browsing;
- remote initiation of robot motion;
- live cloud control of hardware;
- marketplace transactions;
- payment processing;
- subscription billing;
- store accounting or cost basis;
- public collection/deck publishing;
- social features or in-app trading;
- AI deck recommendations;
- EDHREC scraping or unofficial integrations;
- other trading card games;
- native mobile applications.

## 8. Commercial and legal gate

Talence may eventually sell hardware or subscriptions. Before public commercialization, the product owner must review licensing and usage rights for Magic names, rules text, card art, symbols, and provider data. Scryfall price estimates must not be represented as storefront-grade pricing without a suitable provider and license.

---

<!-- SOURCE: 02 - Domain Glossary and Invariants.md -->

# 02 — Domain Glossary and Invariants

Version: 1.0.0  
Status: Locked

## 1. Identity and tenancy

### Auth user

A human identity managed by Supabase Auth. Talence does not store human passwords.

### Invited user

A record in the private `invited_users` admission table authorizing one normalized email address to enter the private beta. It exists before or alongside the Supabase Auth user and remains as an admission audit record after acceptance.

### Profile

Talence-facing data associated one-to-one with an admitted auth user, such as handle, display name, avatar, status, and preferences.

### Workspace

The tenancy root for mutable product data. Collections, decks, devices, transactions, and future store resources belong to a workspace rather than directly to one person.

Initial workspace types:

- `personal`
- `team`
- `store`

Only personal workspaces must be exposed in the first UI.

### Workspace membership

Connects a user to a workspace with one fixed initial role:

- `owner`
- `admin`
- `editor`
- `viewer`

Owners are represented as memberships so authorization follows one path.

### Workspace invitation

An invitation to join an existing workspace. This is distinct from global product admission. A workspace invitation does not bypass the `invited_users` gate; for a new person, both admission and membership must be satisfied.

## 2. Catalog identity

### Game

A supported trading-card game. The first and only implemented game is Magic: The Gathering. The game boundary exists so future games are not forced into Scryfall-specific assumptions.

### Oracle card

The rules-level identity of a card. For MTG, the canonical ID is Scryfall `oracle_id` when present.

### Printing

A specific published card object, normally identified for MTG by Scryfall card `id`. It includes set, collector number, language, layout, rarity, available finishes, image references, and printing-specific metadata.

### Card face

One display or recognition face of a printing. Multi-faced layouts have ordered face records.

### Set

A release/product grouping with code, name, release date, type, and symbol references.

### External identifier

A provider identifier associated with a card or printing, such as Scryfall, TCGplayer, Cardmarket, MTGO, Arena, or Multiverse IDs.

## 3. Price identity

### Current price observation

The latest accepted estimate for a tuple of:

- printing;
- finish;
- currency;
- provider.

It records amount, provider observation time, and Talence ingestion time.

### Price freshness

How old a provider observation is. The UI shows the observation time or a derived age plus the exact timestamp.

### Run price snapshot

A robot-local immutable copy of the values used for value-sensitive planning. It never replaces or mutates the cloud current-price observation.

## 4. Inventory

### Collection

A named inventory container inside a workspace. Examples include Main Collection, Trade Binder, Unsorted Intake, Store Singles, and Show Inventory.

### Inventory balance

The current materialized quantity for:

`(collection, printing, finish, condition)`

### Finish

Initial values:

- `nonfoil`
- `foil`
- `etched`
- `unknown`

### Condition

Initial values:

- `unknown`
- `near_mint`
- `lightly_played`
- `moderately_played`
- `heavily_played`
- `damaged`

### Inventory transaction

An immutable header describing why inventory changed, who or what caused it, when it occurred, and its idempotency identity.

### Inventory transaction line

A printing-level quantity delta within an inventory transaction. Applying all lines atomically updates materialized balances.

### Reversal

A new compensating inventory transaction. Existing transaction history is never edited to pretend a committed change did not happen.

### Import job

A staged CSV ingestion with source file, parser version, row-level resolution state, preview, commit status, and error report.

## 5. Decks

### Deck

A workspace-owned deck with game, format, name, visibility, and selected inventory sources.

### Deck entry

An oracle-card requirement with quantity, zone, optional preferred printing, and notes.

Initial zones:

- `mainboard`
- `sideboard`
- `commander`
- `companion`
- `maybeboard`

### Preferred printing

The exact printing a user wants to display, value, or acquire. It does not change oracle-level ownership unless the user explicitly requests exact-printing analysis in a later feature.

### Ownership result

Owned quantity, required quantity, missing quantity, and preferred-printing availability calculated across the deck's selected collection sources.

## 6. Devices and runs

### Device

A robot, scanner, kiosk, or approved third-party machine registered to a workspace.

### Device credential

A high-entropy secret authenticating one device. The raw secret is shown once; only its non-secret prefix and cryptographic digest are stored.

### Device collection grant

Explicit permission for one device to read and/or post inventory changes to one collection.

### Device sync batch

An idempotent machine-originated inventory transaction request and its stored result.

### Run summary

A thin cloud record of a machine run: device, collection, counts, result, catalog version, timestamps, and optional diagnostic code. It excludes motion plans, bin occupancy, camera frames, motor state, and restart checkpoints.

### Catalog snapshot

An immutable, checksummed SQLite artifact containing the subset of catalog data needed by edge clients for offline identification and planning.

## 7. Global invariants

1. No auth user may access the application unless linked to an accepted, non-revoked invited-user record and an active profile.
2. Mutable product resources belong to exactly one workspace.
3. Catalog resources are global and system-written.
4. Inventory references printing identity; deck entries reference oracle identity.
5. Inventory balances may not become negative.
6. One idempotency key may represent exactly one request body and one result.
7. Replaying an identical request must not apply inventory twice.
8. A device may access only explicitly granted collections in its workspace.
9. A device never authenticates with a human session.
10. Every displayed price includes source and observation time.
11. Missing price remains null/unknown.
12. Cloud run records never become the robot's execution-state authority.
13. No public or anonymous policy may expose private-beta catalog or user data.
14. Metered external-service calls must pass server-side quota and feature-enable checks.
15. Historical implementation details cannot override these invariants.

---

<!-- SOURCE: 03 - Feature Specification.md -->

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

---

<!-- SOURCE: 04 - Greenfield System Architecture.md -->

# 04 — Greenfield System Architecture

Version: 1.0.17
Status: Locked

## 1. Selected stack

### Web application

- Next.js App Router, current stable release at implementation time
- React and TypeScript
- Vercel deployment and preview environments
- CSS Modules plus shared token/global class files
- Supabase SSR client integration
- Server Components for initial reads where appropriate
- Server Actions for authenticated human mutations
- Versioned Route Handlers for machine/external API endpoints

### Data and identity

- Supabase PostgreSQL
- Supabase Auth
- Supabase Storage for private imports and immutable catalog artifacts
- PostgreSQL Row Level Security
- PostgreSQL functions for atomic multi-row invariants

### Catalog pipeline

- Python 3.13 worker/CLI
- `pyproject.toml` with locked dependencies
- streaming JSON parsing
- direct PostgreSQL connection or trusted Supabase service client
- GitHub Actions as the initial scheduler/executor

### Robot

- Separate repository and deployable system
- the platform repository must never delete, rewrite, or absorb active robot implementation work
- local SQLite runtime database
- read-only/versioned catalog SQLite snapshot
- offline outbox for cloud updates
- device credential and versioned API client

## 2. Architecture diagram

```text
Anonymous browser
  └─ static landing / login / invite callback only

Admitted browser
  └─ Next.js on Vercel
       ├─ Server Components and Server Actions
       ├─ Supabase Auth session cookies
       ├─ RLS-bound Supabase server client
       └─ /api/v1 device and integration routes

Supabase
  ├─ Auth: human identity and sessions
  ├─ Postgres: admission, workspaces, catalog, inventory, decks, devices
  ├─ RLS: tenant/resource isolation
  ├─ Functions: atomic inventory, admission, ownership calculations
  └─ Storage: private imports and immutable robot catalog artifacts

Catalog worker
  ├─ Scryfall bulk and set metadata
  ├─ staging + validation + promotion
  ├─ current price observations
  └─ SQLite snapshot generation

Robot / approved machine
  ├─ local identification and execution
  ├─ snapshot download and atomic swap
  ├─ offline queue
  └─ idempotent inventory and run-summary uploads
```

## 3. Why this architecture

### Next.js instead of a standalone SPA

The App Router supplies layouts, server rendering, server-side session handling, and co-located route handlers without requiring a separate browser API for every feature. Vercel is the intended host, so this is the lowest-friction greenfield path.

### No custom always-on cloud API in the first build

The stable external contract is more important than the first implementation language. Route Handlers implement `/api/v1` while PostgreSQL functions own transactional behavior. A future FastAPI service can replace those handlers without changing device payloads or database invariants.

### PostgreSQL instead of MongoDB

Talence has strong relational identities and invariants: workspaces, memberships, printing-based balances, immutable transaction lines, decks, device grants, and idempotency. PostgreSQL constraints, transactions, indexes, and RLS are a natural fit.

### Separate Python catalog worker

Large Scryfall files should not be downloaded or transformed in a user request. A deployment-neutral worker can run in CI initially and move to a durable job host later without changing the web app.

### Robot separation

Hardware execution has different reliability, safety, offline, and deployment requirements. Sharing a database or lifecycle with the web app would couple unrelated failure modes.

## 4. Repository layout

The new platform repository should be:

```text
/
├─ apps/
│  └─ web/
│     ├─ app/
│     ├─ components/
│     ├─ features/
│     ├─ lib/
│     ├─ styles/
│     ├─ tests/
│     └─ package.json
├─ packages/
│  ├─ domain/                 # shared TypeScript domain types and validators
│  ├─ ui/                     # reusable Talence primitives
│  └─ contracts/              # OpenAPI/JSON Schema and generated clients
├─ services/
│  └─ catalog-worker/
│     ├─ src/
│     ├─ tests/
│     ├─ fixtures/
│     └─ pyproject.toml
├─ supabase/
│  ├─ migrations/
│  ├─ tests/
│  ├─ seed.sql
│  └─ config.toml
├─ docs/
│  ├─ canonical/
│  └─ dev-logs/
├─ scripts/
│  ├─ invite-user.ts
│  ├─ revoke-invite.ts
│  └─ bootstrap-admin.ts
├─ .github/workflows/
│  ├─ ci.yml
│  ├─ preview.yml
│  └─ catalog-sync.yml
├─ AGENTS.md
├─ package.json               # npm workspaces and orchestration scripts
├─ package-lock.json
└─ README.md
```

Do not add Turborepo, Nx, or another orchestration layer until build performance proves it necessary.

## 5. Application boundaries

### Browser-safe code

May contain:

- Supabase project URL;
- publishable key;
- public static configuration;
- user session access through approved helpers.

May not contain:

- Supabase secret/service key;
- direct database password;
- device credential digest logic requiring a server secret;
- catalog worker secrets;
- third-party provider secrets.

### Trusted web server code

Owns:

- invite issuance;
- admin operations;
- device credential creation and verification;
- versioned device API routes;
- external-service adapters;
- signed artifact URLs;
- operations requiring elevated database access.

### PostgreSQL functions

Own atomic operations such as:

- finalizing admission;
- applying inventory transactions;
- transferring inventory;
- reversing a transaction;
- calculating deck ownership;
- validating idempotent device batches.

Security-definer functions must use a fixed search path, minimal grants, and explicit authorization.

### Catalog worker

Owns:

- provider downloads;
- file integrity;
- staging and normalization;
- catalog promotion;
- price observation replacement;
- search-vector refresh;
- snapshot generation and upload.

## 6. Data-access standard

- Server Components perform initial reads with the authenticated user's RLS-bound Supabase client.
- Client Components are used only for interactive behavior that requires browser state.
- Human mutations use Server Actions or same-origin route handlers and user-bound authorization.
- Client code does not use a privileged Supabase client.
- Device routes use explicit credential authorization and call narrowly scoped database functions.
- Direct table access is avoided when a multi-row invariant is involved.

## 7. State management

- URL search parameters are canonical for catalog filters, sorting, scope, and view. Infinite-scroll continuation cursors stay in bounded read requests without adding browser-history entries.
- Server state is fetched and invalidated through Next.js server mechanisms and a small query layer where interactive screens need it.
- Local component state handles transient UI.
- A global client-state library is not required initially.
- Do not introduce Redux, Zustand, or equivalent merely for convenience.

## 8. Styling architecture

- `styles/tokens.css` defines colors, spacing, typography, radii, and breakpoints.
- `styles/globals.css` defines reset and application shell behavior.
- Shared primitives own reusable CSS Modules.
- Feature components use co-located CSS Modules.
- Reusable semantic classes are preferred over repeated declarations.
- Inline styles are prohibited except for genuinely dynamic CSS custom properties that cannot be represented by a class.
- Tailwind and utility-class walls are prohibited.

## 9. Deployment model

### Vercel

- One project for `apps/web`.
- Preview deployment for every pull request.
- Function region selected close to the Supabase database region.
- WAF rate limits on auth-adjacent and `/api/v1` routes.
- Spend Management configured before public exposure.

### Supabase

- Separate development and production projects when practical.
- Local Supabase CLI stack for migrations and RLS tests.
- Spend Cap enabled on supported paid-plan usage items.
- No exposed table without explicit RLS review.

### Catalog worker

Initial execution:

- manual workflow dispatch;
- scheduled GitHub Action after the pipeline is proven;
- no catalog import inside a web request.

For local development, the PowerShell platform launcher starts or reuses one
background Python integration queue worker after Docker and Supabase are ready.
Its database target is the existing local stack. An optional local heartbeat
records only process ID, schema version, and UTC time; it updates during work and
idle periods and expires after twenty seconds. A graceful stop request completes
the current job before exiting. Admin-only local service reads check Docker's
engine, the core Supabase containers, and worker process/heartbeat liveness.
They do not run on hosted deployments or create cloud execution-state tables.

## 10. Failure behavior

- Failed catalog import leaves the previous successful catalog active.
- Failed snapshot generation leaves the previous compatible snapshot downloadable.
- Device retry does not duplicate inventory.
- Browser mutation errors return a normalized error code and actionable message.
- External metered-service failure degrades the feature without corrupting canonical data.
- The web app may be unavailable without affecting an active robot run.

---

<!-- SOURCE: 05 - Identity Invites Workspaces and Authorization.md -->

# 05 — Identity, Invites, Workspaces, and Authorization

Version: 1.0.0  
Status: Locked

## 1. Authentication decision

Supabase Auth manages human credentials, email confirmation, password recovery, session issuance, refresh, and revocation.

Talence does not implement:

- password hashing;
- password storage;
- email verification tokens;
- refresh-token rotation;
- OAuth callback cryptography;
- MFA internals.

Talence does implement admission, profile state, workspace membership, resource authorization, and device credentials.

## 2. Private-beta admission gate

### 2.1 Public signup is disabled

There is no `/register` page and application code must never call a public sign-up method. Production sign-in and password-recovery forms use configured CAPTCHA/bot protection; invitation issuance is the only account-creation path.

New humans are created only through a trusted administrative invite flow.

### 2.2 Private invited-user ledger

The table `app_private.invited_users` is the canonical admission list.

Required fields:

- `id`
- `email` as case-insensitive normalized email
- `status`: `draft | sent | accepted | revoked | expired | failed`
- `invited_by_user_id`
- `auth_user_id` nullable until Supabase returns/links it
- `expires_at`
- `sent_at`
- `accepted_at`
- `revoked_at`
- `last_error_code`
- `note`
- timestamps

It is not exposed through the Supabase Data API. Only narrow trusted functions and server code may access it.

### 2.3 Before-user-created auth hook

A PostgreSQL Supabase **Before User Created** hook must:

1. read the incoming normalized email;
2. find one matching invited-user row in `draft` or `sent` state;
3. require `expires_at > now()` and `revoked_at is null`;
4. allow creation only when the invitation is valid;
5. reject all other user creation attempts;
6. record no secrets in logs.

The hook function is executable by `supabase_auth_admin` only and is revoked from `anon`, `authenticated`, and `public`.

### 2.4 Invite issuance sequence

Trusted server action or CLI:

1. normalize and validate the email;
2. create or reactivate the invited-user row;
3. call Supabase Auth Admin `inviteUserByEmail` with:
   - redirect to the Talence auth callback;
   - `invited_user_id` in server-controlled user metadata;
4. store the returned auth-user ID;
5. mark the invitation `sent`;
6. on failure, mark `failed` with a safe error code.

The Supabase secret key is never sent to the browser.

### 2.5 Invite acceptance and admission finalization

After the invitation link establishes a valid Supabase session, the auth callback calls one idempotent database function, `finalize_admitted_user()`.

The function must:

1. derive `auth.uid()` and verified email from the session, not client input;
2. lock the matching invited-user row;
3. verify email, metadata linkage, status, expiration, and revocation;
4. mark the invitation `accepted` and link `auth_user_id`;
5. create or reactivate the profile;
6. create a personal workspace if none exists;
7. create an owner membership;
8. create a default MTG collection;
9. return the canonical profile/workspace/collection IDs;
10. commit all changes atomically.

If called again by the same valid user, it returns the existing resources without duplication.

### 2.6 Ongoing admission check

An authenticated Supabase session alone is insufficient.

Application middleware/server guards and RLS helper functions require:

- active profile;
- accepted invited-user record linked to the auth user;
- no profile suspension or platform ban.

A revoked unaccepted invite prevents account creation. Suspending an accepted user disables application access without deleting audit history.

## 3. Profiles

Profiles contain application-facing state only:

- auth user ID;
- admission invite ID;
- unique handle;
- display name;
- avatar path;
- preferred currency;
- status: `active | suspended | deletion_requested | deleted`;
- timestamps.

Email remains authoritative in Supabase Auth and is not treated as a public profile field.

## 4. Workspaces

### 4.1 Ownership model

Every mutable product resource references `workspace_id`.

A personal workspace is created for each admitted user. The initial UI may make it feel like “my account” while preserving the workspace boundary.

### 4.2 Fixed initial roles

| Capability | Owner | Admin | Editor | Viewer |
|---|---:|---:|---:|---:|
| Read workspace resources | Yes | Yes | Yes | Yes |
| Create/edit collections and decks | Yes | Yes | Yes | No |
| Apply inventory changes | Yes | Yes | Yes | No |
| Manage devices and grants | Yes | Yes | No | No |
| Invite/remove ordinary members | Yes | Yes | No | No |
| Change member roles | Yes | Yes, except owner | No | No |
| Transfer/delete workspace | Yes | No | No | No |

Do not implement user-defined roles in the first release.

### 4.3 Membership invariants

- One membership per user/workspace.
- At least one active owner per active workspace.
- The final owner cannot leave or be removed.
- Suspended memberships have no resource access.
- Resource ownership is the workspace, not the creating user.

## 5. Workspace invitations

`workspace_invitations` is separate from global admission.

Fields include:

- workspace;
- invited email;
- intended role;
- inviter;
- status;
- expiration;
- accepted user;
- timestamps.

For an email without an admitted Talence account, accepting a workspace invitation also requires a valid global `invited_users` record. Administrative tooling may create both records in one workflow, but the concepts remain separate.

## 6. Row Level Security

### 6.1 Default deny

RLS is enabled on every table in an exposed schema. No policy means no access.

### 6.2 Catalog

Admitted authenticated users may read active catalog, set, face, legality, and current-price rows. Human users cannot insert, update, or delete catalog rows.

### 6.3 Workspace resources

Policies use indexed membership checks. The user's role must allow the operation and the row's `workspace_id` must match the membership.

### 6.4 Inventory history

- Viewers may read balances and transactions.
- Editors may call approved inventory functions.
- No client may directly update immutable transaction rows.
- Direct balance writes are denied; balances change only through functions.

### 6.5 Devices

Human device administration follows workspace roles. Device requests do not use human RLS sessions; trusted server routes validate the device and invoke narrow functions.

### 6.6 Private/admin tables

`app_private.invited_users`, credential digests, internal usage guard data, and raw operational details are not exposed to ordinary Data API roles.

## 7. Server-side authorization

RLS is necessary but not sufficient for privileged workflows.

Server code must explicitly verify:

- active admission;
- workspace membership and role;
- resource-workspace relationship;
- device grant;
- idempotency body hash;
- feature/quota availability.

The Supabase secret key bypasses ordinary RLS and therefore may be used only after these checks or through a function that performs them.

## 8. Platform administration

Platform administration is separate from workspace ownership.

Use a small `platform_user_roles` table with initial role `platform_admin`. Do not rely on user-editable metadata.

Platform administrators may:

- issue/revoke global invitations;
- view catalog operation status;
- suspend users;
- inspect safe operational failures;
- manage global feature guardrails.

They do not automatically become members of every workspace. Emergency support access, if ever introduced, requires explicit audited impersonation/support design.

## 9. Account and workspace deletion

- Deleting an auth identity is not the first step.
- Shared workspace ownership must be transferred or the workspace deliberately deleted.
- Immutable audit records retain a stable actor ID or anonymized reference as required.
- Personal workspace data may enter a deletion-request state and be purged after a documented retention period.
- Device credentials are revoked before workspace purge.

---

<!-- SOURCE: 06 - Database Domain Model.md -->

# 06 — Database Domain Model

Version: 1.0.21
Status: Locked logical contract

## 1. Database standard

- PostgreSQL through Supabase.
- UUID primary keys unless a provider supplies a stable UUID used directly by canon.
- `timestamptz` in UTC for all instants.
- `citext` or an equivalent normalized-email strategy for email uniqueness.
- Money/price amounts use `numeric`, never binary floating point.
- Mutable rows have `created_at` and `updated_at`.
- Foreign keys and uniqueness constraints enforce domain identity.
- Every foreign-key column used in authorization or joins is indexed.
- Exposed tables use RLS with default deny.
- Immutable event/history rows are append-only to ordinary clients.

## 2. Schema boundaries

### `public`

RLS-protected application and catalog data intended for authenticated application access.

### `app_private`

Not exposed through the Data API. Contains:

- invited-user admission ledger;
- device credential digests;
- internal idempotency payload hashes;
- metered-service policy/counter internals;
- worker coordination details where exposure is unnecessary.

### `app_api`

Optional non-exposed schema for narrowly granted security-definer functions and stable views/RPC functions.

## 3. Enumerated domains

Implementation may use PostgreSQL enums or checked text types. Values are canonical.

- `invite_status`: `draft`, `sent`, `accepted`, `revoked`, `expired`, `failed`
- `profile_status`: `active`, `suspended`, `deletion_requested`, `deleted`
- `workspace_type`: `personal`, `team`, `store`
- `membership_role`: `owner`, `admin`, `editor`, `viewer`
- `membership_status`: `active`, `suspended`
- `resource_status`: `active`, `archived`, `deleted`
- `visibility`: `private`, `unlisted`, `public`
- `card_finish`: `unknown`, `nonfoil`, `foil`, `etched`
- `card_condition`: `unknown`, `near_mint`, `lightly_played`, `moderately_played`, `heavily_played`, `damaged`
- `inventory_source`: `manual`, `csv_import`, `device`, `transfer`, `reversal`, `admin_correction`
- `deck_zone`: `mainboard`, `sideboard`, `commander`, `companion`, `maybeboard`
- `device_status`: `active`, `suspended`, `revoked`
- `device_type`: `talence_sorter`, `scanner`, `kiosk`, `third_party`
- `grant_permission`: `inventory_read`, `inventory_write`, `run_summary_write`
- `job_status`: `queued`, `running`, `succeeded`, `failed`, `cancelled`

Private beta does not create anonymous policies for `unlisted` or `public`; those values are reserved for later activation.

## 4. Admission and identity tables

### `app_private.invited_users`

Purpose: global private-beta admission ledger.

Fields:

- `id uuid primary key`
- `email citext not null`
- `status invite_status not null`
- `invited_by_user_id uuid null references auth.users`
- `auth_user_id uuid null references auth.users`
- `expires_at timestamptz not null`
- `sent_at timestamptz null`
- `accepted_at timestamptz null`
- `revoked_at timestamptz null`
- `last_error_code text null`
- `note text null`
- `created_at timestamptz not null`
- `updated_at timestamptz not null`

Constraints/indexes:

- one non-terminal invitation per normalized email;
- accepted row must have `auth_user_id` and `accepted_at`;
- revoked row must have `revoked_at`;
- index on `email` and `auth_user_id`.

### `profiles`

Purpose: application-facing human record.

Fields:

- `user_id uuid primary key references auth.users on delete restrict`
- `admission_invite_id uuid unique not null`
- `handle citext unique null` until acceptance completion
- `display_name text null`
- `avatar_path text null`
- `preferred_currency text not null default 'USD'`
- `status profile_status not null default 'active'`
- `default_workspace_id uuid null`
- `default_collection_id uuid null`
- timestamps

Rules:

- admission invite must be accepted and linked to the same auth user;
- profile is created only through admission finalization;
- ordinary clients cannot change `status`, admission linkage, or defaults to inaccessible resources.

### `platform_user_roles`

Fields:

- `user_id uuid`
- `role text` initially only `platform_admin`
- `granted_by_user_id uuid null`
- `created_at`

Primary key: `(user_id, role)`.

## 5. Workspace tables

### `workspaces`

Fields:

- `id uuid primary key`
- `type workspace_type not null`
- `name text not null`
- `slug citext not null`
- `status resource_status not null default 'active'`
- `created_by_user_id uuid not null`
- `archived_at timestamptz null`
- `deleted_at timestamptz null`
- timestamps

Constraints:

- unique active slug within the owner's namespace or globally according to implementation route design; initial recommendation is global unique slug for simpler workspace routes;
- a personal workspace may not be reassigned to another primary user without an explicit migration.

### `workspace_memberships`

Fields:

- `workspace_id uuid`
- `user_id uuid`
- `role membership_role`
- `status membership_status`
- `joined_at timestamptz`
- `created_by_user_id uuid`
- timestamps

Primary key: `(workspace_id, user_id)`.

Rules:

- at least one active owner per active workspace;
- only owners may transfer owner role;
- final-owner removal blocked transactionally.

### `workspace_invitations`

Fields:

- `id uuid primary key`
- `workspace_id uuid not null`
- `email citext not null`
- `role membership_role not null` excluding owner by default
- `status invite_status not null`
- `invited_by_user_id uuid not null`
- `accepted_by_user_id uuid null`
- `expires_at timestamptz not null`
- `accepted_at`, `revoked_at`, timestamps

Unique one active invitation per workspace/email.

### `user_preferences`

Fields:

- `user_id uuid primary key`
- `catalog_view text` defaulting to `grid` for new preference rows
- `collection_view text`
- `deck_view text`
- `compact_mode boolean`
- `preferences jsonb not null default '{}'`
- timestamps

JSON is limited to low-risk presentation preferences, not authorization or canonical business state.

## 6. Catalog tables

### `games`

Fields:

- `id uuid primary key`
- `code citext unique not null` (`mtg` initially)
- `name text not null`
- `publisher text null`
- `active boolean not null`
- `metadata jsonb not null default '{}'`
- timestamps

### `catalog_sets`

Fields:

- `id uuid primary key` (Scryfall set UUID for MTG)
- `game_id uuid not null`
- `source_provider text not null`
- `source_id text not null`
- `code citext not null`
- `name text not null`
- `set_type text null`
- `released_at date null`
- `parent_set_id uuid null`
- `card_count integer null`
- `digital boolean not null`
- `foil_only boolean not null default false`
- `nonfoil_only boolean not null default false`
- `icon_svg_uri text null`
- `source_updated_at timestamptz null`
- `active boolean not null default true`
- timestamps

Unique:

- `(source_provider, source_id)`
- `(game_id, code)`

### `catalog_cards`

Purpose: oracle-level identity.

Fields:

- `id uuid primary key` (Scryfall oracle UUID when present)
- `game_id uuid not null`
- `source_provider text not null`
- `source_id text not null`
- `name text not null`
- `normalized_name text not null`
- `mana_cost text null`
- `mana_value numeric null`
- `type_line text null`
- `oracle_text text null`
- `colors text[] not null default '{}'`
- `color_identity text[] not null default '{}'`
- `keywords text[] not null default '{}'`
- `supertypes text[] not null default '{}'`
- `card_types text[] not null default '{}'`
- `subtypes text[] not null default '{}'`
- `first_printed_at date null` derived from active printings
- `latest_printed_at date null` derived from active printings
- `reserved boolean not null default false`
- `search_document tsvector`
- `active boolean not null default true`
- `source_updated_at timestamptz null`
- timestamps

Indexes:

- GIN on `search_document`;
- trigram index on normalized name;
- GIN on colors/color identity/keywords where useful;
- mana value and type filters.

### `catalog_printings`

Fields:

- `id uuid primary key` (Scryfall card UUID for MTG)
- `game_id uuid not null`
- `card_id uuid null` for non-oracle objects where required
- `set_id uuid not null`
- `source_provider text not null`
- `source_id text not null`
- `collector_number text not null`
- `language text not null`
- `printed_name text null`
- `rarity text null`
- `layout text null`
- `released_at date null`
- `digital boolean not null`
- `promo boolean not null default false`
- `oversized boolean not null default false`
- `variation boolean not null default false`
- `finishes card_finish[] not null`
- `frame_effects text[] not null default '{}'`
- `border_color text null`
- `artist text null`
- `artists text[] not null default '{}'` (distinct printing and face artists)
- `scryfall_uri text null`
- `image_status text null`
- `is_default_browse boolean not null`
- `active boolean not null default true`
- `source_updated_at timestamptz null`
- timestamps

Unique/indexes:

- `(source_provider, source_id)`;
- `(set_id, collector_number, language, source_id)`;
- indexes on card, set, language, rarity, release date, digital/default browse.

### `catalog_faces`

Fields:

- `id uuid primary key`
- `printing_id uuid not null`
- `face_index smallint not null`
- `name text not null`
- `mana_cost text null`
- `type_line text null`
- `oracle_text text null`
- `colors text[] not null default '{}'`
- `power text null`
- `power_numeric numeric null`
- `toughness text null`
- `toughness_numeric numeric null`
- `loyalty text null`
- `loyalty_numeric numeric null`
- `supertypes text[] not null default '{}'`
- `card_types text[] not null default '{}'`
- `subtypes text[] not null default '{}'`
- `defense text null`
- `artist text null`
- `image_small_uri text null`
- `image_normal_uri text null`
- `image_large_uri text null`
- `image_png_uri text null`
- `art_crop_uri text null`
- `border_crop_uri text null`
- timestamps

Unique `(printing_id, face_index)`.

### `catalog_legalities`

Fields:

- `card_id uuid`
- `format_code text`
- `legality text` (`legal`, `not_legal`, `restricted`, `banned`)
- `source_updated_at`

Primary key `(card_id, format_code)`.

### `catalog_external_ids`

Fields:

- `entity_type text` (`card`, `printing`, `set`)
- `entity_id uuid`
- `provider text`
- `identifier_type text`
- `identifier_value text`

Unique `(provider, identifier_type, identifier_value)` where identifiers are globally unique.

Only provider identifiers that resolve globally to one Talence entity belong in this registry. Provider IDs that a source reuses across multiple printing records must be excluded until a separate cardinality-explicit relationship is defined. For the current Scryfall source, core Scryfall IDs and MTGO IDs qualify; Cardmarket, TCGplayer, Arena, and Multiverse IDs do not.

### `catalog_printed_faces`

Global system-written reference data keyed by exact printing and face index. Stores printed name, mana cost/value, original type/rules text when supplied, rulings, source (`mtgjson`), provider observation date, and import run. RLS admits active-catalog readers; human/service roles have no direct writes or raw reads. Worker-only bounded `stage_card_details` validates exact known faces and payload/ruling bounds. Successful price publication also publishes this metadata atomically; failure/cancellation purges staging. Older observations cannot overwrite newer metadata. Oracle text is never used as a substitute for absent original wording.

`catalog_unified_detail` requires current admission and one exact printing or Oracle ID, resolves active metadata, and returns at most 512 set choices, 1000 variants in the selected set, 16 printed faces, and 512 rulings. A legacy Oracle entry can constrain set and preferred language. `catalog_card_market_data` returns exact USD provider quotes, a genuine older comparison baseline, and at most one point per provider/UTC day in a validated 30/90/365-day range. Foreign charts resolve only a same-set/collector-number English counterpart. `catalog_card_all_prices` returns at most 100 finish rows plus a lookahead, with English equivalents suppressing translated duplicates. Each row includes nullable `imageUri` from that exact printing's first face, preferring PNG and falling back to normal/large/small. All three RPCs reject non-admitted readers and inactive printing IDs; no anonymous execution grant.

## 7. Price tables

### `current_prices`

Fields:

- `printing_id uuid`
- `provider text`
- `currency text`
- `finish card_finish`
- `amount numeric(14,4) null`
- `observed_at timestamptz not null`
- `ingested_at timestamptz not null`
- `source_file_id uuid null`
- `stale_after timestamptz null`

Primary key `(printing_id, provider, currency, finish)`.

Rules:

- null prices are not inserted as zero;
- replacing current observation is worker-only;
- Scryfall remains the default estimate used for sorting, collection/deck values, and robot snapshots;
- inserts and replacements append their real observation to immutable price history in the same transaction.

### `price_observations`

Global system-written reference data with RLS, like the catalog. Fields are identity `id`, printing ID, feed (`scryfall | mtgjson | tcgcsv`), market, price kind (`estimate | retail | buylist | market | low | mid | high | direct_low`), currency, finish, exact decimal amount, observation time, date-only precision flag, ingestion time, and optional import/source-file references.

The unique observation key is `(printing_id, feed, market, price_kind, currency, finish, observed_at, amount)`. Replays and overlapping backfills deduplicate; a provider correction at the same observation time appends a distinct amount. Updates and deletes are rejected. Missing prices produce no row; a real zero is retained. Non-finite, negative, missing, future-dated, or incompatible observations are rejected.

The migration preserves existing Scryfall current observations with their original dates. Earlier overwritten values cannot be reconstructed. New MTGJSON/TCGCSV imports append independently of current estimates and do not change catalog/snapshot identity. MTGJSON retains retail and buylist separately; TCGCSV retains each named TCGplayer metric separately. Neither implies card condition or guaranteed sale proceeds.

Human roles have no direct table privileges. `catalog_price_history` requires current admission and an active printing, accepts bounded feed/market/kind/currency/finish/date filters, and uses observation-time/ID keyset pagination (at most 100 rows plus a lookahead). Historical data is shared catalog reference data, not workspace inventory.

`app_private.price_import_stage` holds bounded, import-scoped batches. Only trusted worker functions may stage and atomically publish a validated import. No partial or failed import is visible in price history. Terminal attempts purge staging; sync switches are rechecked during ingestion and publication.

### `price_refresh_summaries`

Optional maintained summaries by provider/currency for operational freshness display.

## 8. Catalog operations tables

### `catalog_source_files`

Fields:

- `id uuid primary key`
- `provider text`
- `source_type text`
- `provider_object_id text`
- `provider_updated_at timestamptz`
- `download_uri text`
- `content_type text`
- `content_encoding text null`
- `compressed_size bigint null`
- `downloaded_size bigint null`
- `sha256 text null`
- `downloaded_at timestamptz null`
- `status job_status`
- timestamps

### `catalog_import_runs`

Fields:

- `id uuid primary key`
- `source_file_id uuid`
- `status job_status`
- `trigger_type text`
- `started_at`, `completed_at`
- `records_seen`, `records_written`, `records_rejected`
- `sets_written`, `cards_written`, `printings_written`, `faces_written`, `prices_written`
- `error_code`, `error_summary`
- `worker_version`
- timestamps

### `integration_schedules`

Workspace-owned integration configuration: UUID ID, workspace ID, dataset (`all_cards | sets | mtgjson_prices | tcgcsv_prices`), interval hours (`12 | 24 | 168`), next-run UTC instant, enabled/force flags, authorizing user, optimistic revision, and timestamps. Price feeds permit daily or weekly intervals and never force an unchanged build. `mtgjson_history` is a manual-only 90-day backfill. At most 20 schedules per workspace. RLS permits only admitted platform administrators who hold editor-or-higher membership in that workspace. Direct human writes are denied; narrow session-authorized functions create/update/delete schedules and record audit events.

`catalog_import_runs` additionally records dataset (legacy runs default to `all_cards`), nullable workspace/schedule references, scheduled occurrence time, and dispatch time. The schedule/occurrence pair is unique. The global catalog remains system-written; legacy operational runs may have no workspace. Removing a schedule nulls its reference without removing logs. Global operational status/history stays behind platform-admin RPCs; schedules remain workspace-scoped.

Pricing attempts also record a bounded `price_source_key` (MTGJSON generation/checksum or TCGCSV build timestamp). An already successful dataset/source pair completes as an unchanged check before bulk download. This does not advance Last Updated. Import row counts distinguish staged observations, newly published observations, and unmatched printing/finish rejections; exact duplicates need not contribute to written or rejected counts.

The trusted dispatcher atomically queues due work and advances the next occurrence past the current instant. Repeated requests for the same active dataset coalesce. Worker claims serialize, include discovery/download in the attempt record, and recover abandoned dispatched or running work after the existing 30-minute lease. Disabled catalog sync prevents both manual queueing and scheduled dispatch. Schedules whose authorizing user loses admission, platform-admin role, or active workspace membership are paused.

A focused set refresh validates a bounded normalized batch, upserts metadata atomically, and records the attempt. It does not deactivate absent sets, modify printings/prices, or replace the active full-catalog version/snapshot pointer. Stable set identity/code is preserved for existing records. Full imports still ingest the authoritative set dependency and retain the existing staging/promotion contract.

### `catalog_state`

Singleton/keyed state:

- active import ID;
- active catalog version;
- last successful source observation time;
- current search index version;
- current robot snapshot ID.

### Staging tables

The worker may use unexposed staging tables keyed by import run. Staging rows are never treated as current catalog truth until promotion succeeds.

### Private catalog query projections

`app_private` contains rebuildable materialized projections for face filter documents, Oracle-card filter documents, printing price sort keys, and one flattened active-printing filter document. It also contains a short-lived exact-count cache keyed by a SHA-256 scope that includes normalized query/filter input and active catalog/search-index versions. These relations are denied to browser roles, are not canonical catalog or ownership data, and refresh only after successful catalog/search-index promotion. A failed refresh prevents promotion from committing.

## 9. Collection and inventory tables

### `collections`

Fields:

- `id uuid primary key`
- `workspace_id uuid not null`
- `game_id uuid not null`
- `name text not null`
- `slug citext not null`
- `description text null`
- `cover_printing_id uuid null`
- `background_kind text not null default 'default'` (`default`, `site`, `printing`)
- `background_site_id text null` (private published-background registry reference)
- `background_printing_id uuid null` (catalog printing reference)
- `background_face_index smallint null` (0..15 for a printing background)
- `visibility visibility not null default 'private'`
- `status resource_status not null default 'active'`
- `created_by_user_id uuid not null`
- `archived_at`, `deleted_at`
- timestamps

Unique `(workspace_id, slug)` for non-deleted rows.

The bounded, admitted/workspace-scoped `collection_list` RPC extends each item with
`value_yesterday: null | { amount: string, currency: string, as_of: timestamptz,
oldest_price_observed_at: timestamptz | null, latest_price_observed_at: timestamptz | null }`.
Existing current-value observation and ingestion ranges remain in the payload.

`app_private.collection_value_yesterday(uuid, text)` is denied to all client roles and
called only for authorized list items or collection detail with a complete current Scryfall estimate. Its
cutoff is UTC midnight at the start of today. Prior quantities equal current balances
minus deltas whose transaction `committed_at` is at/after the cutoff, aggregated across
conditions by exact printing and finish. An index on `(collection_id, committed_at)`
bounds the ledger scan to recent changes. Use the latest observation before the cutoff
for the same Scryfall feed, mapped marketplace, estimate kind, currency and finish;
historical observations may have been ingested later. Return null for missing prices
or collections created at/after the cutoff. A proven empty prior balance is zero.
No new inventory writes, RLS policies, or public RPC signature changes are introduced.

Set as Default uses the authenticated member's existing profile update permission and
default guards, validates an active collection in the current workspace, and updates
only `default_collection_id`. A concurrent change to the profile's default workspace
must cause the action to fail instead of replacing that workspace preference.

`collection_settings_update(workspace_id, collection_id, name, description,
background_kind, background_site_id, background_printing_id, background_face_index,
expected_updated_at)` is an authenticated-only, security-definer RPC. Require admitted
editor-or-higher access, the explicit matching workspace, an active locked collection
and matching metadata timestamp. Validate the complete source shape and published/active
selection before changing anything. Save metadata and background together; preserve
`cover_printing_id`. Direct client collection DML remains revoked. Stale edits return
40001; unavailable/malformed backgrounds return 22023. No inventory mutation occurs.

`collection_detail` retains its authorization and deck-source deletion guard and adds
`background: { kind, site_id, printing_id, face_index, label, image_url }`,
`site_backgrounds: [{ id, name, image_url }]` (at most 100, name/ID ordered), and nullable
`value_yesterday` in the same shape as list items. Resolve images only from active,
published registry rows or the selected active catalog face. Prefer art crop, then
normal image, restricted to `https://cards.scryfall.io/`. A withdrawn/retired selection
keeps its identity but resolves to a null URL and falls back to the default.

### Collection artwork and browse reads

The authorized `collection_list` also resolves each item's `background` through the
same private resolver as detail, including null-URL fallback for withdrawn images.

`catalog_artwork_search(p_query text, p_offset integer default 0, p_limit integer default 24)`
is authenticated/admitted-only, security-definer with a fixed search path, with no
anonymous or service-role bypass. Query is at most 120 characters with at least two
normalized letters/numbers; offset is 0..480 and limit 1..48. Search active MTG
card/printing/face names only, require all tokens, rank exact/prefix names first and
use name prefixes for two-character terms. Group illustration IDs (URL fallback when
metadata is absent), prefer English representatives and keep alternate art and faces.
Return `{ items: [{ artwork_key, printing_id, face_index, name, set_code, set_name,
collector_number, language, image_url }], next_offset }` with safe Scryfall image URLs.
The private no-store `GET /api/catalog/artwork?q=...&offset=...` route consumes the existing
catalog-search quota and distinguishes denied, rate-limited and unavailable states.

Collection filtered rows reuse `catalog_query_matching_printings` for text search and
`catalog_document_rule_matches` for projected metadata, retaining the canonical-row
fallback while an import awaits projection refresh. Finish, condition and quantity
remain bound to owned balances. Existing admission, workspace authorization, cursor
scope, analytics and immutable transaction contracts remain authoritative.

#### `app_private.collection_backgrounds` publication registry

Site-owned publication configuration, not a mutable workspace resource. Columns: bounded
slug `id` primary key, bounded `name`, `image_path`, `published_at`, `active`. Restrict
paths to local `/backgrounds/` raster/SVG assets; no remote URLs or traversal. Enable RLS
and revoke all access from public, anon, authenticated and service_role. Privileged
deployment migrations publish assets; no browser/admin upload endpoint is introduced.
Collections reference this private registry; their choices remain workspace-scoped.
The private resolution helper is not executable by client roles. The registry starts
empty and may be populated when curated files are supplied.

### `inventory_balances`

Fields:

- `collection_id uuid`
- `printing_id uuid`
- `finish card_finish`
- `condition card_condition`
- `quantity integer not null`
- `updated_at timestamptz not null`
- `last_transaction_id uuid not null`

Primary key `(collection_id, printing_id, finish, condition)`.

Checks:

- quantity >= 0;
- finish must be supported by printing unless `unknown` is allowed for unresolved legacy import.

Ordinary clients cannot write this table directly.

### `inventory_transactions`

Fields:

- `id uuid primary key`
- `workspace_id uuid not null`
- `collection_id uuid not null`
- `source inventory_source not null`
- `actor_user_id uuid null`
- `device_id uuid null`
- `import_job_id uuid null`
- `idempotency_key text null`
- `request_hash text null` stored privately or server-only
- `external_reference text null`
- `reverses_transaction_id uuid null`
- `occurred_at timestamptz not null`
- `committed_at timestamptz not null`
- `note text null`
- `metadata jsonb not null default '{}'`

Rules:

- exactly one appropriate actor/source relationship;
- unique `(source scope, idempotency_key)` when key supplied;
- immutable after commit;
- a reversal points to an earlier transaction and has opposite deltas.

### `inventory_transaction_lines`

Fields:

- `id uuid primary key`
- `transaction_id uuid not null`
- `line_number integer not null`
- `printing_id uuid not null`
- `finish card_finish not null`
- `condition card_condition not null`
- `quantity_delta integer not null`
- `quantity_before integer not null`
- `quantity_after integer not null`

Unique `(transaction_id, line_number)`.

Checks:

- delta != 0;
- after = before + delta;
- after >= 0.

### `inventory_import_jobs`

Fields:

- `id uuid primary key`
- `workspace_id`, `collection_id`
- `created_by_user_id`
- `storage_path`
- `original_filename`
- `parser_version`
- `status job_status`
- row counts by matched/ambiguous/rejected/committed
- `committed_transaction_id uuid null`
- `error_report_path text null`
- timestamps

### `inventory_import_rows`

Staged bounded rows with:

- raw source row number/data;
- proposed printing ID;
- resolution strategy;
- status;
- normalized finish/condition/quantity;
- error code/message.

Rows are purged according to retention policy after commit or cancellation.

## 10. Deck tables

### `deck_formats`

System-written format configuration:

- `code primary key`
- name;
- minimum/maximum main deck;
- sideboard maximum;
- default copy limit;
- commander count rules;
- color-identity enforcement;
- active;
- rules version and metadata.

### `decks`

Fields:

- `id uuid primary key`
- `workspace_id uuid not null`
- `game_id uuid not null`
- `format_code text not null`
- `name text not null`
- `slug citext not null`
- `description text null`
- `cover_printing_id uuid null`
- `visibility visibility not null default 'private'`
- `status resource_status not null default 'active'`
- `created_by_user_id uuid not null`
- timestamps and archive/delete instants

Unique `(workspace_id, slug)` for non-deleted rows.

### `deck_entries`

Fields:

- `id uuid primary key`
- `deck_id uuid not null`
- `card_id uuid not null`
- `zone deck_zone not null`
- `quantity integer not null`
- `preferred_printing_id uuid null`
- `sort_order integer not null default 0`
- `notes text null`
- timestamps

Unique recommended `(deck_id, card_id, zone)`.

Checks quantity > 0.

### `deck_inventory_sources`

Fields:

- `deck_id uuid`
- `collection_id uuid`
- `priority smallint`

Primary key `(deck_id, collection_id)`.

Both resources must belong to the same workspace.

### `deck_validation_runs` — optional cache

Store latest result by deck content hash and rules version, or calculate on demand. Validation results are derived and may be replaced.

## 11. Device and integration tables

### `devices`

Fields:

- `id uuid primary key`
- `workspace_id uuid not null`
- `name text not null`
- `type device_type not null`
- `manufacturer text null`
- `model text null`
- `serial_number text null`
- `status device_status not null`
- `last_seen_at timestamptz null`
- `last_catalog_snapshot_id uuid null`
- `created_by_user_id uuid not null`
- timestamps

Unique serial within manufacturer when supplied.

### `app_private.device_credentials`

Fields:

- `id uuid primary key`
- `device_id uuid not null`
- `prefix text unique not null`
- `secret_digest text not null`
- `created_by_user_id uuid not null`
- `created_at`
- `expires_at null`
- `last_used_at null`
- `revoked_at null`

Raw secrets are never stored.

### `device_collection_grants`

Fields:

- `device_id uuid`
- `collection_id uuid`
- `permission grant_permission`
- `granted_by_user_id uuid`
- `created_at`

Primary key `(device_id, collection_id, permission)`.

Device and collection must share workspace.

### `device_sync_batches`

Fields:

- `id uuid primary key`
- `device_id uuid not null`
- `collection_id uuid not null`
- `idempotency_key text not null`
- `request_hash text not null`
- `catalog_snapshot_version text null`
- `occurred_at timestamptz not null`
- `received_at timestamptz not null`
- `status text not null`
- `inventory_transaction_id uuid null`
- `run_external_id text null`
- `response_code text null`

Unique `(device_id, idempotency_key)`.

### `device_run_summaries`

Fields:

- `id uuid primary key`
- `device_id`, `collection_id`
- `external_run_id text`
- `status text`
- `catalog_snapshot_version text null`
- counts: total, recognized, unrecognized, posted
- `started_at`, `completed_at`, `received_at`
- `diagnostic_code text null`
- `metadata jsonb` bounded and validated

Unique `(device_id, external_run_id)`.

## 12. Robot catalog artifact tables

### `catalog_snapshots`

Fields:

- `id uuid primary key`
- `version text unique not null`
- `catalog_import_id uuid not null`
- `schema_version integer not null`
- `status job_status not null`
- `storage_path text null`
- `sha256 text null`
- `byte_size bigint null`
- `record_counts jsonb not null`
- `minimum_client_version text null`
- `generated_at timestamptz null`
- `published_at timestamptz null`
- `superseded_at timestamptz null`
- timestamps

Published snapshots are immutable.

## 13. Cost-control and operational tables

### `app_private.external_service_policies`

Fields:

- `service_key text primary key`
- `enabled boolean`
- `global_daily_units integer null`
- `per_user_daily_units integer null`
- `per_workspace_daily_units integer null`
- `per_device_daily_units integer null`
- `updated_by_user_id uuid null`
- timestamps

### `app_private.external_service_usage_daily`

Aggregated key:

- usage date;
- service key;
- user/workspace/device nullable dimensions;
- units consumed;
- request count.

An atomic function must check policy and increment before a metered external call.

### `audit_events`

Safe application audit events for admin/security operations:

- actor;
- event type;
- workspace/resource references;
- correlation ID;
- safe metadata;
- timestamp.

No raw secrets, auth headers, card-image payloads, or full import files.

## 14. Required database functions

Exact SQL is implementation-owned, but behavior is canonical.

- `finalize_admitted_user()`
- `is_admitted_user(user_id)`
- `has_workspace_role(workspace_id, minimum_role)` or explicit capability helpers
- `apply_inventory_transaction(...)`
- `transfer_inventory(...)`
- `reverse_inventory_transaction(transaction_id, ...)`
- `apply_device_inventory_batch(...)`
- `calculate_collection_summary(collection_id)`
- `calculate_deck_ownership(deck_id)`
- `validate_deck(deck_id)`
- `consume_external_service_quota(...)`
- owner-transfer/final-owner-safe membership functions

## 15. Required integrity tests

- uninvited auth user cannot provision/access;
- admission finalization is idempotent;
- cross-workspace access denied;
- final owner cannot be removed;
- inventory cannot become negative;
- identical idempotency replay returns existing transaction;
- conflicting replay is rejected;
- direct balance/history writes denied;
- deck source collection must share workspace;
- device grant cannot cross workspace;
- catalog writes denied to human roles;
- failed catalog promotion does not alter active state;
- published snapshot metadata is immutable.

### Printed variant metadata and browse defaults

Preserve bounded MTGJSON UUID, illustration UUID, reciprocal variation UUIDs, promo types, full-art and textless flags with the printed face. Collector-number options show the complete number and provider-derived treatments such as Galaxy foil, Surge foil, Etched, and Thick stock. Original wording may be resolved from a reciprocal MTGJSON variation only when the active printing has the same Oracle identity, set, language, face/name, and non-null illustration UUID; all candidate original name/mana/type/text tuples must agree and any existing exact fields must agree. Textless cards do not inherit wording. Exact metadata stays unchanged and the response identifies the source printing/collector number. No match or conflicting evidence leaves the original absent, with Printed disabled and Oracle displayed.

Migration 20261126060000 extends catalog_printed_faces and replaces stage_card_details, publish_card_details, and catalog_unified_detail without widening grants. The details-v2 source key triggers metadata refresh while immutable price observations deduplicate. Migrations 20261126070000 and 20261126080000 backfill is_default_browse and refresh derived filter documents/count caches. No public API signature or RLS policy changes.

Newly published MTGJSON playtest tags also update is_default_browse atomically and refresh derived filter documents/count caches when the flag changes (migration 20261126090000). Staging, failed attempts, and skipped older observations do not change browse scope.

---

<!-- SOURCE: 07 - Catalog Pricing and Robot Snapshot Pipeline.md -->

# 07 — Catalog, Pricing, and Robot Snapshot Pipeline

Version: 1.0.17
Status: Locked

## 1. Provider and ownership

Scryfall is the initial source for MTG catalog metadata, legalities, image references, and general price estimates.

MTGJSON supplies additional marketplace retail/buylist observations and a rolling 90-day history. TCGCSV supplies TCGplayer's named USD price metrics for Magic. The Python worker imports these sources into separate immutable observations; the default Scryfall estimate and robot snapshot contract remain unchanged.

Talence owns its normalized database representation and import/snapshot history. Talence does not claim ownership of Magic intellectual property or provider data.

All provider access is server/worker-side. Ordinary catalog search and card detail read Talence's database, not the live Scryfall API.

## 2. Source selection

### Primary bulk source

Use Scryfall `all_cards` to preserve every language-specific printing available in the provider catalog. This best supports complete collection tracking and physical-card identification.

When the provider advertises `jsonl_download_uri`, use that gzip-compressed JSON Lines artifact. Preserve compatibility with a provider-advertised legacy `download_uri` JSON array, but do not infer or rewrite provider download locations.

The web's default browse predicate emphasizes:

- `digital = false`;
- active records;
- ordinary physical-size printings where applicable;
- English or the user's selected language.

Default catalog browse excludes playtest-tagged cards in any set, silver-border/acorn joke cards, nonplayable cards in Scryfall funny sets, art-series inserts, pack-front layouts, memorabilia (including celebration and collector/display reproductions), tokens/emblems, and oversized objects. A funny set alone does not hide a card that is legal or restricted in a supported format. Playable Secret Lair Artist Series cards remain ordinary printings. The quick-filter boolean Show supplemental cards reuses nondefault=1, restores the retained objects, and composes with search, filters, sorting, and incremental loading. It does not imply digital inclusion. Exact detail links and existing collection holdings remain available. Digital records retain their independent opt-in.

### Set metadata

Use the Scryfall sets endpoint/source to retain authoritative set metadata and symbol URI references.

### Optional supporting sources

The existing checksummed MTGJSON `AllIdentifiers.json.gz` artifact also supplies original wording and rulings during MTGJSON daily/history imports. Map exact Scryfall printing IDs and face sides. Use `originalText`/`originalType`, never the current Oracle `text`/`type` as original English wording. Foreign translations require their own exact Scryfall identifier. Missing originals stay absent; Oracle-level rulings may be shared across printings. Metadata staging shares the validated price build and commits only with successful publication.

## 3. Provider-request rules

The worker must:

- use HTTPS;
- send a descriptive `User-Agent` containing Talence and a contact/reference URL;
- send an appropriate `Accept` header;
- use bulk downloads for catalog-scale work;
- remain below Scryfall API request guidance for metadata requests;
- use bounded exponential backoff for transient failures;
- never retry a permanent provider rejection in a tight loop;
- record provider metadata and update timestamps.

## 4. Import lifecycle

### 4.1 Discover

1. Fetch bulk metadata.
2. Select the required source type and a supported provider-advertised artifact format.
3. Compare provider object ID/update timestamp/checksum metadata with the latest successful import.
4. Exit successfully without work when the source is unchanged unless a forced import is requested.

### 4.2 Download

1. Download to a temporary file outside web-request execution.
2. Stream raw provider bytes to disk while calculating SHA-256.
3. Enforce a configurable maximum expected size and an exact descriptor size when supplied.
4. Validate the response media type and, for a gzip JSON Lines artifact, its gzip signature without permitting an added HTTP content encoding to obscure the stored bytes.
5. Record size, logical content type, file encoding, provider update time, and checksum.
6. Never load the entire source into memory.

### 4.3 Parse and normalize

Stream-decompress gzip JSON Lines and parse exactly one JSON object per line. A provider-advertised legacy JSON array may be parsed incrementally. Invalid JSON, non-object records, malformed gzip data, and truncated streams fail the candidate import. Use bounded batches in either format.

Maintain compact normalized identity indexes across batches so repeated stable Oracle-card, legality, and external-ID observations are validated without redundant staging writes. Re-emit an Oracle-level legality only when its precedence increases. Do not retain raw card objects or the full source in memory.

Normalize Oracle-card keyword arrays to sorted, distinct values before identity comparison and persistence. Source keyword order and repeated values do not change Oracle identity. Different keyword membership remains a conflicting Oracle observation and fails the candidate import.

Scryfall legality observations arrive on printing records while Talence stores legality at Oracle-card scope. Reduce records sharing an Oracle identity independently of source order using `banned > restricted > legal > not_legal`. This retains format restrictions when special or later printings report a less restrictive state.

Stage a price only when its mapped finish is present in the printing's normalized finish list. An empty provider finish list fails normalization except for an Arena-only digital preview: retain that non-physical record with virtual `nonfoil` finish and keep it outside default browse. When provider set metadata reports both mutually exclusive `foil_only` and `nonfoil_only` flags, normalize both flags to false; printing-level finishes remain authoritative, including for etched-only products.

For each card object:

- upsert set identity;
- resolve or create oracle-card identity;
- upsert printing identity;
- replace ordered face rows;
- replace legalities for the oracle card;
- replace external identifiers;
- derive normalized search fields;
- map current price observations by currency and finish;
- retain only bounded raw/provider metadata needed for diagnostics.

Provider-specific fields that do not deserve first-class columns may live in a bounded `source_metadata` JSON object. Authorization and critical invariants may not depend on that object.

The external-ID registry accepts only identifiers that resolve globally to one entity. For the current source, ingest core Scryfall IDs and MTGO IDs. Do not force Cardmarket, TCGplayer, Arena, or Multiverse IDs into that registry when their values are reused across multiple Scryfall printing records.

### 4.4 Stage

Writes land in import-scoped staging tables or an equivalent isolated namespace.

Worker-owned PostgreSQL sessions explicitly request read-write transactions. Mutating import functions must not depend on a connection proxy or backend default to infer write intent from a `SELECT`-invoked function.

The active catalog remains readable throughout staging.

### 4.5 Validate

Before promotion, require:

- nonzero set/card/printing counts;
- required ID uniqueness;
- valid printing-to-set relationships;
- valid printing-to-card relationships where oracle identity exists;
- deterministic face ordering;
- accepted enum/value mappings;
- price rows with valid currency/finish keys;
- rejection counts below a configured threshold;
- search-index generation success;
- fixture and smoke queries returning expected shapes.

### 4.6 Promote

Promotion is transactional or uses an equivalent version-pointer swap:

- merge normalized staged rows;
- deactivate records absent from the latest complete provider source where appropriate rather than hard-deleting referenced history;
- replace current prices from the source;
- update `catalog_state.active_import_id` and version;
- commit only after validation passes.

A failure before commit leaves the previous active catalog untouched.

### 4.7 Publish snapshot

After catalog promotion:

1. build a deterministic SQLite file;
2. integrity-check it;
3. calculate checksum and record counts;
4. upload under an immutable versioned path;
5. insert the snapshot record;
6. publish the manifest pointer only after upload succeeds.

A snapshot failure does not roll back the cloud catalog and does not invalidate the last good snapshot.

## 5. Catalog versioning

Canonical catalog version format:

`mtg-<provider-observed-utc>-<source-sha-prefix>-s<snapshot-schema-version>`

Example:

`mtg-20260726T120000Z-a1b2c3d4-s1`

The exact string must be immutable and included in:

- catalog state;
- snapshot manifest;
- device heartbeat;
- device inventory batch;
- run summary.

## 6. Search model

### 6.1 Normalization

At minimum normalize:

- lower/casefolded card name;
- punctuation-insensitive search name, with a deterministic UTF-8 hexadecimal
  sentinel when a legitimate non-empty name contains no alphanumeric characters;
- combined oracle text/type/name search vector;
- set code and name;
- color/color-identity arrays;
- normalized supertypes, card types, and subtypes at Oracle and face level;
- numeric P/T/L projections while preserving raw variable or expression values;
- distinct printing/face artist identities, canonical keywords, and format legalities;
- rarity, language, mana value, date, digital/default-browse flags.

### 6.2 PostgreSQL indexes

Use:

- full-text GIN index;
- trigram name index;
- B-tree indexes for common equality/range filters;
- array GIN indexes only where query plans demonstrate value.

### 6.3 Search API behavior

- minimum query length for fuzzy search;
- deterministic tie-breaking by name, release date, set code, collector number, printing ID;
- cursor or keyset pagination;
- bounded page size;
- no unbounded “return everything” request;
- one server-validated typed filter tree shared by catalog and owned-printing collection queries;
- bounded searchable facet reads for sets, languages, types, subtypes, artists, keywords, formats, rarities, and finishes;
- Oracle mode groups eligible results by Oracle-card identity after applying every search filter;
- the Oracle representative prefers default-browse printings, then the newest release, with deterministic variation, promo, and printing-ID tie-breakers;
- all-variants mode returns every eligible printing and is part of cursor scope so cursors cannot cross modes;
- grouped and all-variants grids use the chosen exact printing for the image, link, and current price; no imported iconic-printing rank is available;
- query plan/performance tests on representative catalog size.

Printing-level rules (set, language, rarity, finish, artist, and release date) filter eligible printings before Oracle representative ranking. Oracle-level rules match canonical card data or normalized face data. Separate face-level numeric rules use existential face matching; multiple rules may be satisfied by different faces of the same Oracle card. A numeric P/T/L range excludes variable values such as `*`, `X`, and expressions unless the rule explicitly includes them.

## 7. Price model

### 7.1 Meaning

Scryfall-derived values are general market estimates. They are suitable for:

- collection estimates;
- relative value sorting;
- rough missing-card cost;
- value-tier logic.

They are not storefront sale prices, buylist offers, condition-adjusted accounting values, or guaranteed realizable values.

### 7.2 Mapping

Create a current-price row only for a non-null provider price.

Map provider fields to normalized tuples, initially:

- USD nonfoil;
- USD foil;
- USD etched;
- EUR nonfoil;
- EUR foil when supplied;
- TIX where relevant to digital data.

### 7.3 Timestamps

Store:

- `observed_at` from the bulk source metadata/version;
- `ingested_at` when Talence accepted the observation;
- `stale_after` from policy.

The UI emphasizes `observed_at`.

### 7.4 Refresh schedule

Administrators configure refreshes under Integrations → Scheduler. The full-catalog scope refreshes `all_cards`, current prices, and its `/sets` dependency together; the set-metadata scope calls only `/sets`. Scryfall intervals are 12 hours, daily, and weekly, anchored to an explicit UTC first/next-run time. MTGJSON daily prices and TCGCSV prices permit daily or weekly refreshes; both skip unchanged builds. Daily remains the default. Full Scryfall imports skip unchanged sources unless forced. MTGJSON's 90-day backfill is manual-only.

`talence-catalog work-queue` dispatches due schedules and processes a bounded batch of queued manual/scheduled attempts. `--watch` polls for local operation. A database session lock prevents concurrent queue workers from downloading the same work; it requires a direct or session-pooled connection. Missed occurrences coalesce, paused schedules do not run, and deleting a schedule does not cancel already queued work. Each queued attempt is recorded before provider access, including safe provider and validation failures.

The GitHub worker checks the queue approximately every 15 minutes when its repository enable variable and protected worker environment are configured. Schedule timestamps express eligibility, not a guaranteed execution time. Existing server/database kill switches continue to fail closed. Heavy downloads and ingestion never execute in a web request.

Set-only refreshes preserve full-catalog versioning and immutable published snapshots; a subsequent full import detects changed set content through its existing dependency checksum and produces the next coherent catalog/snapshot generation.

Local `Start-Talence-Platform` starts one background `work-queue --watch --limit 1`
worker. A private local heartbeat continues during long imports and idle polling;
completed or queued imports are not proof of worker liveness. Repeated launcher
invocations reuse the live worker, and an explicit local stop request finishes
the current job before exit. The hosted worker execution model stays unchanged.

### 7.5 Price freshness UI

Examples:

- `Scryfall estimate · observed 4 hours ago`
- `Scryfall estimate · observed Jul 26, 2026 12:00 UTC`
- `Price unavailable`
- `Estimate may be stale · observed 2 days ago`

The image-first catalog grid intentionally compresses this to `Nonfoil <amount>` and `Foil <amount>` on hover/focus (and persistently on touch). It omits timestamps and provider labels only on that compact browse surface; detail pages retain full source and freshness context.

### 7.6 Additional pricing feeds and history

MTGJSON discovery uses `/api/v5/Meta.json` and the published SHA-256 files. Import `AllPricesToday.json.gz` for the latest day's prices, or `AllPrices.json.gz` for an explicit backfill of the latest 90 days. Stream `AllIdentifiers.json.gz` into a temporary disk-backed crosswalk using exact Scryfall IDs and TCGplayer product IDs. Preserve many-to-many product/printing mappings and explicit etched/alternative-foil identifiers; do not infer identity from names or place reused product IDs into the globally unique external-ID registry.

TCGCSV discovery reads `/last-updated.txt` before requesting Magic category `1` groups and `/tcgplayer/1/{groupId}/prices`. Retain market, low, mid, high, and direct-low values in USD, using the published build timestamp. Missing metrics remain absent. A known etched product ID can map its Foil subtype to etched; ambiguous names and unsupported product/finish combinations do not create prices. All-game and historical TCGCSV archives are outside this implementation.

All new feed access is worker-side HTTPS with a contact-bearing User-Agent, allowlisted redirects, at least 110 ms between requests, bounded retries, and bounded downloads. Cache the latest file per URL/build, verify its bytes before reuse, and verify MTGJSON's published checksums. Reject corrupt/truncated streams and incompatible source generations. Recheck source markers before publishing so a publisher rollout cannot mix two builds. Unchanged successful builds avoid repeated group/bulk downloads.

Normalize prices with exact decimals and explicit feed, marketplace, price kind, currency, finish, provider observation time, and ingestion time. MTGJSON provides day precision: store UTC midnight plus `date_only=true`, and show the calendar day without inventing a collection time. TCGCSV provides a build instant, not a real-time trade timestamp. Neither source provides condition-specific valuation through these files. Never mix buylist offers into collection estimates or convert currencies implicitly.

Stage bounded batches against known printing/finish identities, count unmatched observations, and publish all staged observations in one transaction only after complete source validation. A failed import leaves history and current estimates unchanged. Replays and overlapping backfills deduplicate; corrected amounts append history. The migration preserves the existing Scryfall current observations, and all subsequent successful Scryfall replacements append history transactionally. Older overwritten Scryfall observations are unavailable.

Printing detail links to a bounded, filterable Prices & history view. Daily feed observations accumulate from successful refreshes; prior MTGJSON observations become available only after the manual backfill completes. There is no automatic purge of immutable price history. Operators must size database storage and backups for daily append volume before enabling a full-catalog backfill or unattended refreshes.

### 7.7 Unified card pricing reads

Header quotes map exactly to TCGCSV/TCGplayer/market/USD, MTGJSON/Card Kingdom/retail/USD, and Scryfall/TCGplayer/estimate/USD. Each finish is separate. The comparison baseline is the newest retained observation at or before `least(latest observed_at - 24h, previous distinct observed_at)`; no baseline means no arrow. Same-day corrections choose the latest inserted observation. Refresh time comes from ingestion, while provider observation date/time retains source precision. Graphs use one latest observation per UTC day per provider, with bounded 30/90/365-day reads. For non-English selections only history uses the exact English set/collector counterpart; header quotes remain for the selected printing. All-prices rows prefer English and expand advertised finishes.

## 8. Image strategy

### Web

- Store provider image URIs and face dimensions/metadata.
- Render provider CDN images directly with lazy loading.
- Do not proxy every card image through a Vercel Function.
- Do not enable paid per-origin image transformation by default.
- Use responsive dimensions and browser/CDN caching.
- Provide text/layout fallbacks when an image is unavailable.
- Serve set and mana-symbol SVGs through allowlisted same-origin Talence routes backed by the framework data cache; source them from Scryfall, reject non-SVG or untrusted upstreams, and provide the Talence emblem when a set symbol is missing.

The implementation must review provider and IP terms before public/commercial use.

### Robot

The SQLite snapshot contains image URIs and stable face identity. Robots may cache required images locally using a content-addressed cache and may generate recognition features locally or through a separately authorized pipeline.

The cloud does not eagerly mirror the full image corpus in the first release.

## 9. Robot SQLite snapshot

### 9.1 Purpose

Provide fast, offline, deterministic lookup derived from the same active catalog as the web.

### 9.2 Required tables

The first snapshot schema includes:

- `snapshot_meta`
- `sets`
- `oracle_cards`
- `printings`
- `faces`
- `legalities` where useful
- `current_prices`
- `external_ids`
- search indexes/FTS tables appropriate to SQLite

### 9.3 Required metadata

`snapshot_meta` contains:

- catalog version;
- snapshot schema version;
- generated time;
- provider observed time;
- source SHA-256;
- compatible API contract version;
- record counts;
- minimum robot client version;
- game code.

### 9.4 Determinism

Given the same normalized active catalog and snapshot schema version, generation must produce semantically identical rows and stable ordering. Byte-for-byte determinism is preferred but not required if SQLite build metadata prevents it; the content checksum remains authoritative per produced artifact.

### 9.5 Publication

- immutable storage path;
- private bucket or unguessable artifact path;
- short-lived signed download URL for an authorized device;
- manifest available through authenticated API;
- old compatible snapshots retained for a bounded rollback window.

## 10. Device snapshot update protocol

1. Device authenticates.
2. Device requests latest compatible manifest with current version and client version.
3. Server returns `up_to_date` or a signed download description.
4. Device downloads to a temporary path.
5. Device verifies byte size and SHA-256.
6. Device opens SQLite and runs integrity/schema checks.
7. Device swaps the catalog atomically only while no unsafe run transition is active.
8. Device retains the prior snapshot for rollback.
9. Device reports the installed version on next heartbeat or batch.

## 11. Testing requirements

- no test requires live Scryfall, MTGJSON, or TCGCSV access;
- representative single-face and multi-face fixtures;
- foreign-language printing fixture;
- token/emblem/non-oracle fixture;
- null and multi-finish price fixtures;
- duplicate replay fixture;
- exact shared-product/etched identifier, retail-versus-buylist, decimal precision, day-versus-instant, overlapping history, changed-build, and immutable-publication fixtures;
- interrupted download/import fixture;
- promotion failure preserves old catalog;
- snapshot checksum and SQLite integrity;
- web and snapshot IDs match for sampled printings;
- catalog search performance on generated representative volume.

### Printed treatment resolution

Preserve bounded MTGJSON UUID, illustration UUID, reciprocal variation UUIDs, promo types, full-art and textless flags with the printed face. Collector-number options show the complete number and provider-derived treatments such as Galaxy foil, Surge foil, Etched, and Thick stock. Original wording may be resolved from a reciprocal MTGJSON variation only when the active printing has the same Oracle identity, set, language, face/name, and non-null illustration UUID; all candidate original name/mana/type/text tuples must agree and any existing exact fields must agree. Textless cards do not inherit wording. Exact metadata stays unchanged and the response identifies the source printing/collector number. No match or conflicting evidence leaves the original absent, with Printed disabled and Oracle displayed.

Scryfall promo_types=playtest is checked per printing, including inside masters/ordinary sets. Memorabilia is excluded by set type. The MTGJSON per-face promo types also support backfilling existing playtest printings.

Newly published MTGJSON playtest tags also update is_default_browse atomically and refresh derived filter documents/count caches when the flag changes (migration 20261126090000). Staging, failed attempts, and skipped older observations do not change browse scope.

---

<!-- SOURCE: 08 - API and Device Integration Contract.md -->

# 08 — API and Device Integration Contract

Version: 1.0.0  
Status: Locked

## 1. API purpose

The API serves:

- approved machines;
- future mobile scanners;
- controlled administrative tooling;
- future third-party integrations.

The browser may use the same route handlers where useful, but human UI implementation details do not redefine the external contract.

## 2. Base path and versioning

Base path:

`/api/v1`

Breaking payload or semantic changes require a new major path. Additive optional fields may be introduced within v1 when old clients remain valid.

Every response includes or echoes a correlation/request ID.

## 3. Response shape

Success:

```json
{
  "data": {},
  "meta": {
    "request_id": "uuid"
  }
}
```

Error:

```json
{
  "error": {
    "code": "stable_machine_code",
    "message": "human-readable summary",
    "details": {}
  },
  "meta": {
    "request_id": "uuid"
  }
}
```

`details` never contains secrets, stack traces, SQL, or unrelated tenant data.

## 4. Device credential format

Recommended raw format:

`tlc_dev_<credential-id-prefix>_<base64url-random-secret>`

Properties:

- at least 256 bits of random secret material;
- prefix identifies a candidate credential row without being sufficient for auth;
- raw secret shown once;
- SHA-256 digest of the full secret, or HMAC-SHA-256 with a server-held pepper, stored in `app_private`;
- constant-time digest comparison;
- independently revocable and rotatable;
- no human refresh token on a device.

Transport:

`Authorization: Bearer <device-credential>`

All requests require HTTPS.

## 5. Device authorization sequence

For every device request:

1. apply Vercel/firewall route limits;
2. parse credential prefix and secret;
3. find active credential by prefix;
4. compare digest in constant time;
5. require credential not expired/revoked;
6. require device active;
7. update last-used/last-seen using a bounded write strategy;
8. verify requested collection grant and permission;
9. verify workspace consistency;
10. verify feature/quota guard;
11. perform the operation through an atomic database function.

A failed check returns the least revealing stable error appropriate to the client.

## 6. Idempotency

Mutation endpoints require:

`Idempotency-Key: <client-generated-unique-key>`

Rules:

- scope is device plus endpoint/resource;
- server canonicalizes and hashes the validated request body;
- first accepted request stores key, hash, and result;
- identical replay returns the stored result and an idempotent-replay indicator;
- same key with a different body returns `409 idempotency_conflict`;
- in-progress duplicate may return the original result when available or `409 request_in_progress`;
- retention must exceed the expected device offline/retry window.

## 7. Pagination

- keyset/cursor pagination;
- default limit 50;
- maximum limit 200 unless an endpoint states otherwise;
- opaque cursor;
- stable deterministic ordering;
- no page-number contract for large catalogs.

## 8. Human/admin endpoints

The exact web UI may use Server Actions, but these stable operations are required:

### Admission administration

- `POST /api/v1/admin/invited-users`
- `GET /api/v1/admin/invited-users`
- `POST /api/v1/admin/invited-users/{id}/send`
- `POST /api/v1/admin/invited-users/{id}/revoke`

Platform-admin only.

### Catalog operations

- `GET /api/v1/admin/catalog/status`
- `POST /api/v1/admin/catalog/sync`
- `GET /api/v1/admin/catalog/imports/{id}`

The sync endpoint queues/triggers work; it does not perform a bulk import inside the request.

## 9. Catalog endpoints for admitted humans

At minimum:

- `GET /api/v1/catalog/search`
- `GET /api/v1/catalog/cards/{card_id}`
- `GET /api/v1/catalog/cards/{card_id}/printings`
- `GET /api/v1/catalog/printings/{printing_id}`
- `GET /api/v1/catalog/sets`
- `GET /api/v1/catalog/sets/{set_id_or_code}`
- `GET /api/v1/catalog/status`

Anonymous access is denied during private beta.

## 10. Collection and deck operations

Human operations may be exposed through Server Actions or routes, but their semantics are canonical:

- create/archive/restore collections;
- list/search balances;
- apply inventory transaction;
- transfer inventory;
- reverse transaction;
- stage/preview/commit import;
- create/edit/archive decks;
- calculate ownership and validation.

Direct update of inventory balances or immutable transaction rows is never an API operation.

## 11. Device endpoints

### `GET /api/v1/device/me`

Returns:

- device ID/name/type/status;
- workspace ID;
- granted collection IDs and permissions;
- server time;
- API version.

### `POST /api/v1/device/heartbeat`

Request:

- client software version;
- firmware version optional;
- installed catalog snapshot version;
- bounded health/status fields.

Does not accept motion state as cloud authority.

### `GET /api/v1/device/catalog/manifest`

Query/headers include:

- current snapshot version optional;
- client version;
- supported snapshot schema versions.

Returns either:

- `up_to_date: true`, or
- immutable snapshot metadata and short-lived signed download URL.

### `POST /api/v1/device/collections/{collection_id}/inventory-batches`

Required permission: `inventory_write`.

Headers:

- device credential;
- idempotency key.

Body:

- schema version;
- catalog snapshot version;
- occurred time;
- optional external run ID;
- array of printing-level quantity deltas;
- bounded metadata.

Validation:

- collection grant;
- maximum line count and body size;
- known active printing IDs;
- valid finish and condition;
- nonzero bounded deltas;
- resulting quantities nonnegative;
- body hash/idempotency;
- optional snapshot compatibility warning/error policy.

Commit:

- one device-sync batch;
- one inventory transaction;
- all transaction lines;
- all materialized balance changes;
- atomic success or no change.

### `POST /api/v1/device/runs`

Required permission: `run_summary_write`.

Body includes:

- external run ID;
- collection ID;
- status;
- snapshot version;
- start/end times;
- total/recognized/unrecognized/posted counts;
- optional safe diagnostic code.

Idempotent by device + external run ID.

### `GET /api/v1/device/collections/{collection_id}/inventory`

Optional P1 endpoint, permission `inventory_read`.

Returns bounded/current balances for synchronization or collection-aware robot rules. Pagination required.

## 12. Device inventory line contract

Canonical line:

```json
{
  "line_id": "client-stable-line-id",
  "printing_id": "uuid",
  "finish": "nonfoil",
  "condition": "near_mint",
  "quantity_delta": 1
}
```

Rules:

- `line_id` unique within the batch;
- printing ID is the Talence/Scryfall-compatible printing UUID from the snapshot;
- quantity delta is signed, nonzero, and within configured bounds;
- finish and condition use canonical values;
- exact physical instance IDs may appear only in bounded metadata until per-copy provenance is ratified.

## 13. Unknown or stale catalog behavior

If a device submits an unknown printing:

- reject the batch atomically with `catalog_printing_unknown`;
- include the unknown IDs in bounded details;
- include latest compatible snapshot version when available;
- do not silently create catalog rows;
- allow the device to update catalog and retry with the same semantic operation but a new idempotency key unless no transaction was stored. The implementation must document exact retry behavior.

If snapshot is old but IDs remain valid, accept or warn according to a configurable minimum-compatible version. Do not reject solely because a newer snapshot exists.

## 14. Rate and size controls

Initial configurable bounds:

- heartbeat: low per-minute limit per device;
- inventory batches: bounded per minute and per day;
- maximum request body;
- maximum 500 lines per batch initially;
- maximum absolute delta per line;
- signed URL duration;
- catalog downloads per device/day;
- failed credential attempts per source.

The exact values are operations configuration, not hardcoded in components.

## 15. API observability

Log:

- request/correlation ID;
- route and API version;
- result code;
- device ID after successful auth;
- collection/resource ID where safe;
- duration;
- line count/body size category;
- idempotent replay indicator.

Never log:

- raw credential;
- authorization header;
- secret digest;
- entire inventory body by default;
- user auth token;
- signed artifact URL.

## 16. Prohibited device operations

No device endpoint may:

- start physical motion remotely;
- upload arbitrary SQL/catalog rows;
- patch current prices;
- grant itself collection access;
- create human users;
- mutate workspace membership;
- alter an accepted inventory transaction;
- treat cloud run status as the robot execution checkpoint.

## 17. Contract artifacts

The machine-readable OpenAPI and JSON Schema files in `contracts/` are part of canon. Generated clients must be derived from them rather than hand-maintained incompatible payload types.

---

<!-- SOURCE: 09 - Web UX and Design System.md -->

# 09 — Web UX and Design System

Version: 1.0.22
Status: Locked

## 1. Experience goal

Talence should feel like a precise collection instrument with restrained arcane identity: structured, composed, data-capable, and slightly elevated without becoming fantasy decoration.

The UI prioritizes clarity, speed, and trustworthy state over spectacle.

## 2. Responsive standard

Mobile is a primary target, not a compressed desktop afterthought.

Reference breakpoints:

- compact: below 640px;
- medium: 640px–1023px;
- wide: 1024px and above.

Components own responsive behavior through shared media-query tokens. No page may require horizontal viewport scrolling for its primary workflow.

## 3. Route map

### Anonymous

- `/` — branded private-beta sign-in landing; an authenticated visitor redirects directly to `/app`
- `/login` — the same sign-in surface for callback and recovery statuses
- `/auth/callback`
- `/invite/complete`
- `/forgot-password`
- `/reset-password`
- legal/status pages as needed

There is no `/register` route.

### Authenticated application

- `/app`
- `/app/catalog`
- `/app/catalog/cards/[cardId]` ? resolves a representative and redirects
- `/app/catalog/printings/[printingId]` ? unified card detail
- `/app/catalog/printings/[printingId]/prices`
- `/app/catalog/sets/[setCode]`
- `/app/collections`
- `/app/collections/[collectionId]`
- `/app/collections/[collectionId]/history`
- `/app/collections/[collectionId]/import`
- `/app/decks`
- `/app/decks/[deckId]`
- `/app/devices`
- `/app/devices/[deviceId]`
- `/app/settings`

### Platform administration

- `/app/admin/invites`
- `/app/admin/integrations` → Status
- `/app/admin/integrations/scheduler`
- `/app/admin/integrations/logs`
- `/app/admin/operations`

Admin routes remain invisible and denied to ordinary users. A shared left context pane groups Users → Invitations, Integrations → Status / Scheduler / Logs, and Operations. On compact screens it opens as an Admin menu drawer. The former `/app/admin/catalog` path redirects to Integrations. Integration pages use concise headings and task controls without explanatory introductory paragraphs.

The local Integrations Status page has a plain horizontal row above its table
and title: Docker, Supabase, Integration Worker. Each label uses shared heading
typography and a small leading green online/red offline dot, with no surrounding
card. Hover and accessible text name the state, including unavailable checks.
The row wraps on compact screens and refreshes independently of import activity.

## 4. Global shell

### Wide layout

- sticky deep-navy top navigation, approximately 64px, using the canonical gold Talence emblem at a proportionally enlarged size;
- the emblem is the dashboard/home control; the visible primary links are Catalog, Collections, and Decks;
- no persistent active-workspace rail; the enlarged profile control opens a deep-navy submenu ordered as workspace selector, Devices, Admin when authorized, Settings, and Log Out with its icon;
- independently scrolling main content;
- page header with title, context, and primary action;
- main content may be constrained or full-width.

### Compact layout

- compact 64px top bar with the enlarged Talence mark and the same account submenu;
- bottom primary navigation for Catalog, Collections, and Decks;
- contextual sidebars become sheets/drawers;
- primary create/add actions remain reachable near the thumb zone;
- tables become semantic stacked rows/cards when columns cannot remain readable.

## 5. Content width modes

### Constrained

Forms, prose, settings, and focused detail sections.

- maximum width approximately 960–1200px depending on content;
- centered;
- 16px compact / 24px wide horizontal padding.
- settings fields share one responsive grid, with controls in the same horizontal row bottom-aligned independently of label or hint height.

### Full width

Catalog results, collection inventory, and deck editor.

- fills available main region;
- preserves outer padding;
- internal grids adapt responsively.

## 6. Visual identity

### Personality

- Arcane-Tech, disciplined;
- Precision Tool foundation;
- geometric and restrained;
- identity never competes with data.

### Core palette

- Navy: `#1F2F5A`
- Entry navy: `#071827`
- Gold: `#C29A3A`
- Entry gray: `#DFE5EA`
- Gray 50: `#F4F6FA`
- Gray 100: `#E9EDF5`
- Gray 200: `#D7DDEA`
- Gray 600: `#5E6A85`
- Gray 800: `#2C3448`
- White: `#FFFFFF`

Status tokens:

- success: `#2F6B4F`
- warning: `#8A641D`
- danger: `#943F46`
- information: `#356A8A`

All combinations must meet accessible contrast for their use.

### Color rules

- neutral surfaces dominate;
- navy is functional for primary actions/navigation;
- gold is rare signal/selection/identity, not a primary button fill;
- color never carries meaning alone;
- the anonymous sign-in entrance may use one restrained entry-navy-to-entry-gray transition and a subtle, complex gold geometric field;
- application surfaces avoid glassmorphism, neon effects, and large gold backgrounds; unified card detail has an explicit fixed art-crop background and smooth color-identity gradient exception, with artifact stone/enchantment constellation texture.

### Brand entrance

- the canonical emblem asset is the gold Talence emblem stored under the web app's local `public/brand` directory;
- the authenticated shell references that same emblem file rather than maintaining a duplicate logo asset;
- the authenticated header and page canvas reuse the same celestial SVG at one viewport-anchored size and position, rendering the continuous linework in gold over the deep-navy header and subtle dark gray over the page;
- the anonymous entrance is a focused two-row sign-in surface rather than a marketing or SaaS feature page;
- the identity row centers the emblem, Talence wordmark, and `Private Beta Underway` over entry navy;
- the form row sits on entry gray and contains username-or-email, password, sign-in, and an underlined recovery link;
- authenticated visits to the root or login surface redirect directly to the dashboard.

### Shape and depth

- consistent modest radius, recommended 6px;
- borders and spacing create structure;
- shadows only for overlays and subtle elevation;
- no bubbly cards or floating-dashboard clutter.

### Typography

- one sans-serif family, recommended Inter through `next/font` or a system fallback, for application UI;
- weights 400, 500, 600, optional 700 only for limited emphasis;
- scale: 12, 14, 16, 20, 24, 32px;
- default UI text 14px;
- numeric columns use tabular numbers;
- no decorative display fonts outside the restrained Talence wordmark and sign-in heading on the anonymous brand entrance.

### Motion

- under roughly 200ms;
- communicates state/continuity;
- reduced-motion preference honored;
- no bounce or decorative ambient animation.

## 7. Spacing and sizing

Base spacing unit: 4px.

Allowed common scale:

- 4
- 8
- 12
- 16
- 24
- 32
- 48
- 64px for major layout separation only

Standard controls:

- input/button height: 36–40px;
- touch target: at least 44px on compact layouts;
- standard table row: 40px;
- dense table row: 32px only on wide screens and by user choice.

## 8. Styling implementation

Required:

- CSS custom-property tokens;
- global reset/base classes;
- CSS Modules for component/feature styles;
- shared primitive components;
- semantic class names;
- media queries using shared breakpoint variables/conventions.

Prohibited:

- Tailwind;
- long utility-class strings;
- CSS-in-JS runtime styling for ordinary layout;
- repeated ad hoc values;
- inline style objects except genuinely dynamic CSS custom properties;
- full visual component frameworks that override Talence identity.

Headless accessibility primitives such as Radix may be used for dialogs, menus, popovers, and select behavior, but all visual styling remains Talence-owned.

## 9. Shared primitives

At minimum:

- Button
- IconButton
- TextInput
- NumberInput
- SearchInput
- Select/Combobox
- Checkbox/Radio/Switch
- FormField and validation message
- Badge/StatusBadge
- Panel/Section
- Dialog/ConfirmDialog
- Drawer/Sheet
- DropdownMenu
- Tabs
- Tooltip
- Toast/InlineAlert
- Skeleton
- EmptyState
- ErrorState
- Pagination/CursorControls
- DataTable responsive wrapper
- CardImage with face handling and fallback

Single-line text inputs and selects use the same explicit control height. Labels and supporting text remain outside that control-height measurement.
- PriceDisplay with provider/freshness
- QuantityStepper
- FilterBar/FilterDrawer

Feature code composes these primitives instead of recreating controls.

## 10. Catalog UX

### Browse

- the page opens directly on a populated result set without a redundant catalog introduction;
- catalog text search waits 500ms after typing, submits immediately on Enter, and preserves focus, filters, sort, and view while resetting the cursor; multiword matching requires every word, without the single-word fuzzy fallback;
- search, quick filters, and active chips occupy one bordered control surface; the quick-filter row wraps as needed instead of adding a page scrollbar;
- color identity, supertype, card type, subtype, set, rarity, and mana value open compact quick-filter popovers without opening the advanced panel;
- active filters are visible as individually removable chips, with a global Clear all action;
- advanced filters use a 520-600 px desktop side panel and a full-screen mobile sheet with collapsible sections and a sticky footer;
- normal mode combines fields with AND; Logic mode exposes AND/OR groups and explicit NOT states up to two nested group levels;
- searchable multi-selectors stay open for repeated selection, display selected-value pills, and provide keyboard navigation and visible focus/selected states;
- open quick-filter popovers use overlay stacking above results and do not participate in page layout;
- Sort remains in the results toolbar beside Grid/Table controls rather than inside filtering; its field options, in order, are Name, Mana Value, Latest Printing Date, First Printing Date, and Price, with an independent Ascending/Descending selector defaulting to Ascending;
- the filter drawer exposes an unchecked **Return all variants** checkbox; its tooltip reads "Select this to return all individual printings of a card. Leave this unchecked to only return one result per card.";
- unchecked Oracle mode shows one representative per card, while checking it shows individual printings; a set filter constrains the Oracle representative to that set;
- the grid-first table/grid toggle always defaults a bare catalog route to grid; table remains an explicit URL-addressable view and does not become the later default;
- the grid uses one through five media-query-aligned columns and requests 6, 12, 18, 24, or 30 results respectively, yielding an initial six rows when enough matches exist; subsequent batches append as the user nears the end, in both grid and table views;
- no Previous/Next controls: use automatic continuation with a keyboard-accessible Load more button, preserve rows during loading/errors, and require an explicit Retry on failure;
- the browse header shows the result count without ingestion metadata or a redundant Oracle-mode explanation;
- grid results remove the information panel and use the image itself as the detail link;
- hover and keyboard focus reveal the Oracle name above the image, compact Nonfoil/Foil prices below it, and folder-plus/list-plus quick actions near the image's upper-right corner; touch layouts expose the same controls without hover;
- image, detail link, and nonfoil/foil prices always refer to the same selected printing in grouped and all-variants modes;
- URL query state, admitted-user/workspace-scoped bounded browser result caching, and session scroll restoration return browser Back to the recently loaded list and position; restore rows before scrolling, never mix changed queries/catalog generations, and keep the first server batch if retained results expire.

### Unified detail

- Supplied local SVG pennants drape over the main panel's top-right edge in WUBRG order, with 5px between pennants and a 5px trailing inset. Use the colorless pennant for empty color identity. Display color names accessibly; the card's full color identity, not merely the selected face's colors, determines the pennants. Reserve layout space so neither long names nor five-color identities overlap controls on narrow screens.
- Back to catalog inside the card surface directly above the name, as a 12px text link with zero margin and only 5px vertical padding; no identity eyebrow, introductory paragraph, or global ingestion line. Name and card information share a single continuous panel. All major content panels use 85% opaque white backgrounds, with fully opaque text and controls. Card-page lines and borders are 10% darker, scoped to this view.
- Selected set, optional collector number, and language pills below the name, about 30% smaller than the prior revision (26px tall, 32px on coarse pointers). Closed set labels truncate; full names remain in the dropdown. Collector-number pills grow to fit their full number and treatment label without ellipsis. Compact sliding nonfoil/foil/etched finish controls sit beside the pills. Icon-only USD provider prices align right on the printing-selector row at the bottom of the header; wrap below on narrow screens only. A centered 1px divider spans about 95% of the header width before the image/text.
- Provider tooltips support hover and keyboard focus, showing market/type, observation and refresh time. Green/red directional arrows have accessible text and only appear with a valid older baseline.
- Image left at 85% of its preceding size and information right in one shared surface, with no added frame around transparent-corner PNGs. Printed/Oracle is a sliding toggle at every viewport width, inside the information column, left-aligned with its name, mana cost/value, rules, and legalities. The card image starts at the top of the same row beside the toggle. Disable Printed with an explanatory tooltip when no reliable original is available; keep Oracle readable. Linked originals expose their source in the Printed control tooltip.
- The selected face's art crop is centered, enlarged, and blurred by 6px over dark gray in a fixed viewport layer below the application bar. The art covers the full available height and changes with the selected printing/face. A smooth WUBRG gradient overlays it and fades out within the top 48% of the viewport (the user's final extension after doubling the initial 20% band), with no rays or conic fan. Colors are near-white ivory, blue, near-black purple, red, green; two/three-color gradients use richer midtones and four/five-color gradients a slightly quieter palette, blended horizontally without diagonal bands or color plateaus and smoothly faded vertically into the artwork; colorless uses silver-gray. Coarse artifact stone with fractures at 30% layer opacity and enlarged, blurred constellation artwork with abstract starlight share the gradient's mask. Missing or failed art uses dark gray. Background bounds stay fixed during scrolling.
- Compact format-name legality pills inside the main panel below the text viewer: legal green on dark, banned/not-legal red with a diagonal slash masked behind the name. Restricted uses amber; every status is available on hover/focus. Available rulings follow.
- Price-history graph with provider visibility, finish, and range controls; foreign selections disclose the exact English equivalent used for history.
- All prices has full set name, uppercase code, collector number, language, rarity, finish, and three provider amounts. One row per finish, English variants preferred, two-letter language badges for foreign-only collector numbers. Hovering a row or keyboard-focusing its link previews the exact printing image; clicking the row, link, or preview opens that printing and finish in the same card view. Previews dismiss with Escape or scrolling and do not intercept touch navigation. Mobile tables stack without viewport overflow.
- Exact add-to-collection action and preserved browse return path.

### All observations

The detailed history link opens concise filters and a paginated table of observation date/time, marketplace via provider feed, price type, finish, and amount/currency. Preserve day precision for MTGJSON. Filters cover feed, marketplace, price type, finish, currency, and UTC start date. Buylist, retail, and named TCGplayer metrics remain explicitly labeled; an empty result does not imply zero.

## 11. Collection UX

### Collection overview

- The Collections heading has no eyebrow or explanatory subtitle.
- An Active/Archived/All select and a plus-marked Add New button share width and height,
  vertically centered with the heading on wide screens and wrapped together on narrow screens.
- Add New opens the shared create dialog; keyboard focus returns to the button on dismissal.
- Each collection card is a single keyboard-accessible link, with a separate ellipsis
  menu so menu actions never navigate into the collection. Remove the Open collection button.
- Replace status/default/privacy pills with a default star before the name, a private
  lock after it, and a plain Archived label only when applicable. Private beta does not
  imply that an unlocked/public option is available.
- Below the name show `X Cards - {amount} Estimated Value`, using Partial Estimated Value
  when coverage is incomplete. Put source, observation freshness and unpriced quantity
  in the value's tooltip and accessible description, with no separate visible provenance
  row. Missing values say unavailable; full provenance remains on collection detail.
- An accessible up/down caret appears only for a supported daily comparison. Its
  explanation identifies the previous value, UTC boundary, historical observation
  freshness and inclusion of inventory changes. No invented trend for missing data.
- Place `Last Updated - {DateTime} UTC` on one small line at the bottom right.
- The ellipsis menu contains Set as Default, Archive/Restore and Delete, honors current
  capabilities, and retains lifecycle confirmations. Arrow keys navigate enabled menu
  items; Escape, Tab and outside interaction dismiss it.

### Collection detail and settings

- Use the available content width: collection name top-left, settings gear beside the name.
  Omit the eyebrow and explanatory subtitle. Below the name show
  `Created - {DateTime} UTC · Updated - {DateTime} UTC` on one line when space allows.
  Updated is the later of metadata edits and the latest committed inventory transaction.
- Show two large header metrics, Cards and Estimated value, with a supported daily
  up/down caret. Label partial totals and make provenance, missing/stale coverage and
  comparison boundaries accessible by value focus/hover. Missing prices stay unavailable.
  Remove the old summary/observation panel grid; inventory filters do not alter header totals.
- The gear opens the shared keyboard-accessible settings dialog. Include name,
  description, background source, Save/Cancel, a History link and protected lifecycle
  actions. Preserve lifecycle confirmation dialogs and focus return. Errors retain drafts.
- Background choices are Default Talence, Site backgrounds and Catalog card artwork.
  Show a clear empty published-list state. Catalog search offers bounded printing/face
  thumbnails with names and set/collector context, selected-state feedback and preview.
  Search names while typing, prioritize exact/prefix names and English art, require
  every token and cancel stale responses. Set/rules matches cannot appear here. Group
  known repeated illustrations, retain alternate art and both faces, and offer bounded
  More artwork pagination. Save changes applies the choice to both collection surfaces.
  Disable saving incomplete selections. Do not accept arbitrary URLs or expose UUID fields.
- Store the background on the collection for all its viewers. Read-only members can
  inspect settings; restore archived collections before editing. Use a readable scrim
  over decorative images; unavailable art falls back to the default. The background
  persists across inventory, history and import, and fills its Collections overview card.
  Reuse the individual card view's shared 6px blur and overscan, with readable scrims.
  Default to inventory without Inventory/History/Import CSV navigation tabs. History
  lives in settings; Import/Export live in the inventory toolbar. History keeps its
  title and Back to inventory action, without an eyebrow or explanatory subtitle.
- Reuse Catalog's quick/advanced metadata filters, chips and search interactions:
  500ms typing debounce, immediate Enter, composition and stale-response handling.
  Keep ownership filters for condition and quantity and all owned printing balances.
- Place auto-applying sort beside table/grid icon view controls, followed by Import
  and Export. Use accessible labels, pressed states and hover titles. Gallery Select
  All sits left on the same horizontal toolbar; allow wrapping on narrow screens.
  Remove Apply sort, Analytical view and the redundant zero-selected counter.

### Structured view

- Select All appears in the first table header; row checkbox captions contain the
  card name. Accessible checkbox labels retain set/collector/finish/condition identity.
- Image and linked name share a column with language and abbreviated condition pills
  (NM, LP, MP, HP, DMG or Unknown). Only show a finish pill for foil/etched.
- Give uppercase Set and Collector number separate columns; omit Finish/Condition columns.
- Keep Quantity controls, compact unit Estimate and inventory Updated time.
- Price update time, source, ingestion, stale state and row total are available on
  hover/focus. Missing prices remain explicit and never become zero.
- On mobile, rows become stacked inventory cards and Select All remains visible.
  Preserve quantity editing, exact balance selection and bulk confirmations.

### Gallery view

- Compact responsive grid with the checkbox, linked name and set/collector context
  above the image in a tight header.
- Price and language/abbreviated condition/foil-or-etched pills share one line below
  the image. Missing prices remain explicit; source/freshness stay accessible on focus/hover.
- Put a vertical plus/value/minus stepper at the image's middle-right. Omit Qty badges.
- Preserve exact-balance multiselect and keyboard access.

### Mutation feedback

- optimistic UI only when rollback is reliable;
- committed result reconciles from server;
- quantity changes auto-save through the ledger, with one request per balance at a
  time and expected-quantity guards; remove quantity Save buttons;
- delay zero writes three seconds and cancel that removal when increased; only hide
  after acknowledgment, and retain failed entries with feedback;
- retries after an uncertain response reuse the exact payload/idempotency key;
- stale quantity conflicts require Reload collection to retrieve current state before
  editing again; do not silently rebase over another writer;
- destructive changes require confirmation when more than one item or large quantities are affected.

## 12. Deck-builder UX

### Wide

Three-region layout:

1. catalog/search rail;
2. deck zones and entries;
3. ownership/validation/summary inspector.

Regions may collapse based on width.

### Compact

- tabbed or stacked Catalog / Deck / Analysis surfaces;
- persistent deck quantity and validation summary;
- add and zone controls available without drag;
- preferred-printing sheet;
- no hidden hover-only actions.

### Entry presentation

Show:

- name;
- quantity;
- zone;
- owned/required/missing;
- preferred printing/price when selected;
- validation indicators;
- action menu.

## 13. Accessibility

- semantic landmarks and headings;
- complete keyboard navigation on wide layouts;
- visible focus rings;
- labels never replaced solely by placeholders;
- screen-reader labels for icon controls;
- dialog focus trapping/restoration;
- status not conveyed by color alone;
- image alt text uses card/face identity;
- reduced motion respected;
- target WCAG 2.2 AA for implemented surfaces.

## 14. Error and empty-state language

Errors should state:

- what failed;
- whether anything changed;
- the safe next action;
- request ID for support when useful.

Catalog timeout language must distinguish a PostgreSQL processing timeout from configuration or service unavailability, state that no data changed, and offer retry or filter narrowing as the safe next action. Rate-limit and invalid-response states remain distinct.

Empty states should offer one relevant action, such as Browse Catalog, Add Card, Import CSV, or Create Deck.

## 15. Branding constraints

- Talence uses its own emblem/name, not Wizards or Magic logos as product branding.
- Card images are displayed unmodified when used.
- Required unofficial/provider attribution and legal notices are placed in an appropriate footer/about surface after legal review.

The catalog quick filters include Show supplemental cards, off by default, with a tooltip describing included categories; the same boolean is available in advanced filters and the URL.

---

<!-- SOURCE: 10 - Robot Cloud Boundary.md -->

# 10 — Robot–Cloud Boundary

Version: 1.0.0  
Status: Locked integration boundary

## 1. Purpose

Allow the web platform and physical robot to evolve concurrently without sharing runtime code, databases, or deployment assumptions.

## 2. Cloud authority

The cloud is authoritative for:

- admitted human accounts;
- workspaces and memberships;
- global catalog and current price estimates;
- collection balances and transaction history;
- decks;
- device registration, credentials, and grants;
- accepted device sync batches;
- thin run summaries;
- published catalog snapshots.

## 3. Robot authority

The robot is authoritative for:

- local hardware configuration;
- homing and calibration;
- camera and sensor operation;
- image capture and identification execution;
- scan sequencing;
- local bin occupancy during a run;
- deterministic sort/provisioning/movement plans;
- move execution and reconciliation;
- local failure/restart recovery;
- immutable run price snapshots used for planning;
- offline outbound queue.

## 4. Shared identities

The integration contract shares:

- game code;
- oracle-card UUID;
- printing UUID;
- finish;
- condition;
- catalog snapshot version;
- collection UUID;
- device UUID;
- external run ID;
- idempotency key.

The cloud does not need the robot's per-run physical `instance_id` to maintain quantity inventory. A future provenance feature may add per-copy identity through a separate ratified contract.

## 5. Catalog direction

Direction: cloud to robot.

- Cloud worker generates an immutable SQLite snapshot.
- Device downloads and verifies it.
- Device never writes catalog or current prices to the cloud.
- A robot may maintain local image/feature caches derived from snapshot URIs.

## 6. Inventory direction

Primary direction: robot to cloud after local work is safely committed.

- Robot records results locally first.
- Robot queues one idempotent inventory batch.
- Network failure does not roll back physical work.
- Retry continues until cloud accepts or an operator resolves a permanent validation error.
- Cloud applies the batch atomically.
- Successful receipt is stored in the robot outbox state.

## 7. Offline-first behavior

The robot must be able to:

- identify and sort with its installed snapshot;
- complete/recover an active run without cloud connectivity;
- persist all run and outbox state locally;
- retry uploads after restart;
- retain the prior catalog during failed snapshot updates.

The web platform being unavailable must not create an unsafe robot transition.

## 8. Run summaries

Cloud run summaries may include:

- device and collection;
- external run ID;
- catalog snapshot version;
- status: completed, failed, cancelled, partially_posted;
- start/end time;
- total, recognized, unrecognized, and posted quantities;
- safe diagnostic code;
- bounded operator/sort-profile reference if useful.

Cloud run summaries exclude by default:

- movement plans;
- individual move events;
- coordinates;
- motor commands;
- camera frames;
- sensor telemetry;
- live bin occupancy;
- physical restart checkpoints;
- remote motion commands.

## 9. No remote start

The cloud may prepare configuration or show readiness, but it may not command the robot to begin physical motion in the initial architecture.

Any future remote-motion capability requires a separate safety design covering:

- local physical enablement;
- presence/interlock checks;
- command signing and expiry;
- operator identity;
- emergency stop behavior;
- network-loss behavior;
- replay protection;
- hardware certification.

## 10. Collection-aware sorting

A robot may request inventory-read access to a granted collection to support future rules such as copy limits or collection-aware purge behavior.

The cloud response is collection balance data only. Robot sort policy, bin provisioning, and physical decisions remain local.

## 11. Historical robot requirements retained as robot-domain context

The following concepts remain relevant to the separate robot project but do not reshape the cloud schema:

- bins are LIFO stacks;
- scan all cards before final planning/execution;
- correctness outranks bin utilization and move count;
- input and unrecognized bins are system roles;
- unrecognized bin is excluded from normal provisioning;
- sorting uses an ordered composite key;
- local user/run settings may include value tiers, copy handling, and pinned-bin rules;
- local run state must be restart-safe.

Cloud storage may eventually distribute user robot profiles, but the robot must snapshot them locally before use.

## 12. Compatibility policy

- Device API major version and snapshot schema version are independent.
- Manifest states minimum client version and supported schema.
- Server supports a documented compatibility window.
- Device reports its installed versions.
- Unknown fields are ignored only where JSON Schema marks extensibility.
- Breaking snapshot changes publish alongside updated robot code; old compatible snapshot remains available during rollout.

## 13. Integration test suite

Maintain a reference client or fixture suite proving:

- credential auth;
- manifest check/download response;
- checksum verification;
- idempotent inventory upload;
- conflicting replay rejection;
- unknown printing behavior;
- offline retry after simulated restart;
- grant denial;
- revoked credential denial;
- run summary replay;
- no cloud dependency for local execution fixtures.

---

<!-- SOURCE: 11 - Security Cost Controls and Operations.md -->

# 11 — Security, Cost Controls, and Operations

Version: 1.0.0  
Status: Locked

## 1. Threat and cost posture

Talence begins as a private beta operated by a small team. The primary operational risks are:

- unauthorized account creation;
- cross-workspace data access;
- leaked server or device credentials;
- duplicate machine updates;
- automated traffic causing database/function/external-service costs;
- expensive image proxying or transformation;
- unsafe catalog ingestion;
- accidental public exposure through permissive RLS;
- destructive schema/import mistakes;
- future paid-provider calls without quotas.

Security and spend protection are product requirements, not post-launch polish.

## 2. Anonymous surface minimization

Anonymous access is limited to:

- static landing/about/legal content;
- login form;
- password recovery form;
- Supabase invite/auth callback endpoints.

Anonymous users cannot:

- search the catalog;
- read prices;
- read profiles/workspaces;
- create accounts;
- call device APIs;
- trigger catalog jobs;
- invoke metered provider adapters.

Static pages must not perform database queries on every request when static generation/caching is possible.

## 3. Admission defenses

- public sign-up UI absent;
- public signup disabled in Supabase configuration;
- Before User Created hook checks private invited-user ledger;
- invitation creation is platform-admin only;
- invitation expiration and revocation;
- Supabase Auth rate limits reviewed/configured, including project-wide email-send limits;
- CAPTCHA/bot protection enabled for sign-in and password-recovery forms in production;
- WAF rate limits on login/recovery/callback-adjacent routes;
- generic responses avoid account enumeration;
- no public “request invite” form initially.

## 4. Row Level Security baseline

- RLS on every exposed table;
- no blanket authenticated-all policy for workspace data;
- policy tests use at least two users and two workspaces;
- indexed membership predicates;
- private schemas excluded from API exposure;
- catalog human role is read-only;
- inventory balances writable only through approved functions;
- immutable history insert/update/delete denied except trusted functions;
- no authorization based on `user_metadata` controlled by the user.

## 5. Secret management

### Browser-safe only

- Supabase URL;
- publishable key;
- non-secret app configuration.

### Server/worker secrets

- Supabase secret/service key;
- direct database URL;
- device credential pepper if used;
- future provider API keys;
- signing or SMTP credentials.

Rules:

- `.env.example` lists names only;
- secrets never committed;
- logs redact auth headers, cookies, signed URLs, and payload secrets;
- preview and production secrets are separate;
- rotate after suspected disclosure;
- no secret-bearing data in client bundles or `NEXT_PUBLIC_*` variables.

## 6. Device security

- high-entropy credentials shown once;
- digest only at rest;
- independent rotation/revocation;
- explicit collection grants;
- request size and rate bounds;
- idempotency body hashing;
- timestamp validation with reasonable clock skew for high-risk operations;
- no remote-motion command endpoint;
- failed auth attempts do not reveal whether a prefix exists;
- device last-seen updates are throttled to avoid a write per request when unnecessary.

## 7. External-service cost guard

Any feature that calls a service billed per request, token, image, transformation, or compute unit must use a server adapter implementing:

1. feature-enabled check;
2. authenticated admitted principal;
3. workspace/device authorization;
4. per-request validation and maximum size;
5. atomic quota reservation;
6. cache lookup;
7. bounded timeout;
8. bounded retry policy;
9. circuit breaker/global kill switch;
10. usage and cost-unit recording;
11. sanitized error mapping.

No component may instantiate a paid-provider SDK directly.

## 8. Initial cost-avoidance decisions

- catalog search runs in PostgreSQL, not a paid search SaaS;
- catalog ingestion uses bulk files, not per-card live requests;
- full image corpus is not mirrored eagerly;
- card images are not proxied through serverless functions;
- paid image transformations are disabled by default;
- no Realtime subscription is required for the initial app;
- no anonymous dynamic catalog;
- no AI/provider integration in the initial release;
- large catalog work never runs in a user request;
- dashboards use aggregate functions/summaries instead of repeated N+1 reads.

## 9. Platform controls

### Vercel

Before production:

- enable WAF rate-limit/challenge rules for sensitive and machine routes;
- configure Spend Management notifications and, when appropriate, automatic production pause behavior;
- monitor function invocations, duration, memory, transfer, and image usage;
- set deployment/function region close to Supabase;
- avoid broad function bundles.

### Supabase

Before production:

- enable Spend Cap where supported;
- review auth rate limits and enable CAPTCHA/bot protection;
- verify database/Storage/Function usage dashboards;
- set storage upload limits and MIME restrictions;
- verify backups;
- review every exposed table and policy;
- disable unused Auth providers, anonymous users, Realtime, and extensions;
- use a custom SMTP provider only when needed and configured safely.

## 10. Application rate limits

Layer limits:

1. WAF/source-rate limit before function execution where possible.
2. Principal/device limits in application code.
3. External-service unit quotas in PostgreSQL.
4. Provider-specific limits in adapter code.

Limit categories:

- login/recovery attempts;
- admin invite issuance;
- catalog search rate/page size;
- CSV file size and rows;
- device heartbeat;
- device batches and lines;
- snapshot downloads;
- catalog sync trigger;
- future metered providers.

Return `429` with safe retry guidance. Do not retry internally in a way that multiplies costs.

## 11. Input and file safety

- validate all request bodies with generated/runtime schemas;
- enforce content type and byte size before parsing;
- CSV uploads private, bounded, and malware/content scanned where appropriate before broader release;
- formula-injection-safe CSV export;
- no user-controlled storage paths;
- signed URLs short-lived;
- normalize filenames and retain original name only as display metadata;
- sanitize Markdown/HTML; initial notes should be plain text unless a safe renderer is selected.

## 12. Web security baseline

- secure, HTTP-only auth cookies through Supabase SSR flow;
- CSRF-safe same-origin mutations and framework protections;
- strict Content Security Policy compatible with card-image hosts;
- security headers: HSTS in production, nosniff, frame restrictions, referrer policy, permissions policy;
- no dangerous HTML injection;
- dependency update/scanning workflow;
- server-side validation for every mutation;
- stable generic errors for auth.

## 13. Observability

Every server/device request has a correlation ID.

Record:

- route/action;
- result code;
- duration;
- admitted user/device ID after auth;
- workspace/resource reference where safe;
- idempotent replay;
- rate/quota denial category;
- catalog import/snapshot stage and counts.

Do not record:

- credentials/tokens/cookies;
- full card image data;
- raw CSV content by default;
- full device batch payload by default;
- database connection strings;
- signed download URLs.

## 14. Backups and recovery

- user inventory, transactions, decks, membership, and device data require tested backups;
- catalog is reproducible but active source/snapshot metadata should still be backed up;
- storage imports and catalog artifacts need retention/recovery policy;
- every migration applies from an empty database;
- destructive migrations include rollback/restore plan;
- snapshot artifacts retain at least the current and previous compatible version;
- quarterly private-beta restore rehearsal is recommended after real user data exists.

## 15. Retention defaults

Initial recommendations:

- immutable inventory transactions: retain;
- device sync batch identity/result: retain at least 12 months, review later;
- safe run summaries: retain according to workspace setting later, default 100 most recent or 12 months;
- raw CSV upload: purge after 30 days or sooner after successful commit;
- import staging rows/error reports: purge after 30 days unless user downloads;
- catalog import logs: retain 90 days plus last successful records;
- revoked credential metadata: retain for audit without secret;
- application logs: bounded by provider/plan and sensitivity.

## 16. Security test matrix

### Admission

- unknown email blocked by hook;
- expired/revoked invite blocked;
- valid invite accepted;
- callback email/metadata mismatch blocked;
- finalization replay safe;
- suspended profile denied.

### RLS

For each workspace resource:

- anonymous denied;
- admitted non-member denied;
- viewer read/write denied as appropriate;
- editor mutation allowed/member management denied;
- admin device/member operations allowed;
- owner destructive/transfer rules;
- cross-workspace foreign-key attempts rejected.

### Inventory

- negative result rejected;
- history immutable;
- transaction atomicity;
- reversal correctness;
- stale concurrent edits resolve correctly.

### Device

- valid/invalid/revoked credential;
- grant denied;
- oversized body;
- duplicate replay;
- conflicting replay;
- unknown printing;
- rate/quota denial;
- no secret in logs.

### Catalog

- malformed source;
- failed validation;
- old catalog preserved;
- snapshot integrity;
- source timestamps/price null behavior;
- import idempotency.

## 17. Incident switches

The system must support rapid server-side disablement of:

- all new invitations;
- device inventory writes;
- snapshot downloads;
- catalog sync;
- each future external metered provider;
- selected high-cost routes.

Disabling a feature must fail closed and return a stable maintenance code.

---

<!-- SOURCE: 12 - Roadmap and Acceptance Criteria.md -->

# 12 — Roadmap and Acceptance Criteria

Version: 1.0.22  
Status: Locked implementation sequence

## 1. Delivery strategy

The web platform is built concurrently with the robot. The cloud milestones therefore prioritize a usable independent vertical slice and stable robot contracts early.

Codex may execute the entire roadmap from one master prompt, but implementation must still preserve phase checkpoints, tests, and reviewable commits.

## 2. Phase 0 — Greenfield repository and tooling

Deliver:

- a dedicated clean platform repository (preferred), or an archive branch/tag before resetting a deliberately selected legacy platform repository;
- no deletion or rewrite of the separate active robot repository;
- clean platform branch with historical platform implementation removed when applicable;
- repository layout from architecture canon;
- Next.js/TypeScript web scaffold;
- CSS token and primitive foundation;
- Supabase local project scaffold;
- Python catalog-worker scaffold;
- contracts package;
- lint, type-check, unit-test, Playwright, Python test, and migration scripts;
- CI from a clean checkout;
- canonical docs copied into repo.

Acceptance:

- no old runtime code is imported;
- `npm install` and documented Python setup work on Windows;
- clean build/test scripts pass;
- app renders responsive Talence shell and static landing;
- no Tailwind or privileged secret in client code.

## 3. Phase 1 — Invite-only identity and workspace foundation

Deliver:

- admission/private schemas and migrations;
- invited-user hook/function;
- admin invite CLI and admin page;
- Supabase invite callback flow;
- admission finalization function;
- login/logout/recovery;
- profiles, workspaces, memberships, preferences;
- personal workspace/default collection provisioning;
- RLS helpers and test suite;
- app route guards and workspace context.

Acceptance:

- unknown email cannot become an application user;
- valid invite works end to end;
- finalization is atomic/idempotent;
- no registration route;
- production sign-in/recovery bot protection and auth rate-limit setup are documented and wired;
- cross-workspace isolation tests pass;
- inactive profile denied;
- first bootstrap administrator procedure documented.

## 4. Phase 2 — Catalog, pricing, and browse vertical slice

Deliver:

- catalog and operation migrations;
- fixture-driven Python importer;
- live bulk metadata/download mode;
- staging, validation, promotion;
- search indexes/functions;
- daily/manual workflow scaffold;
- catalog list/search/filter/detail UI;
- multi-face printing UI;
- source/freshness display;
- admin catalog status.

Acceptance:

- tests do not require live network;
- import handles representative layouts/languages;
- failed import preserves old active catalog;
- null price is never zero;
- ordinary users cannot write catalog;
- catalog pages are usable on phone;
- search is bounded and indexed.

## 5. Phase 3 — Collection inventory and audit

Deliver:

- collection, balance, transaction, line, and import migrations;
- atomic inventory functions;
- collection list/detail views;
- structured/gallery modes (Analytical web view retired in 1.0.22);
- add/edit/remove and transaction history;
- collection summary and valuation;
- CSV stage/preview/commit/export;
- archive/restore/delete behavior;
- concurrency/idempotency tests.

Acceptance:

- no direct balance mutation;
- negative quantity impossible;
- transaction and balances commit atomically;
- reversal produces compensating transaction;
- imported ambiguity requires review;
- mobile editing is complete;
- totals use finish-specific price and show unpriced quantity.

## 6. Phase 4 — Deck builder

Deliver:

- format/deck/entry/source migrations;
- deck list and editor;
- search/add/edit/zone controls;
- preferred printing;
- ownership/missing calculations;
- valuation;
- baseline format validation;
- text import/export where scoped;
- compact and wide layouts.

Acceptance:

- deck entry is oracle-level;
- ownership sums across printings in selected collections;
- exact preferred-printing ownership shown separately;
- validation explanations are deterministic;
- all actions work without drag-and-drop;
- editor usable on phone.

## 7. Phase 5 — Device API and robot snapshot

Deliver:

- device, private credential, grants, sync batch, run summary, snapshot migrations;
- device registration/credential/grant UI;
- `/api/v1/device` auth and endpoints;
- OpenAPI/JSON Schema validation;
- atomic inventory batch integration;
- catalog SQLite generator;
- immutable artifact upload/manifest;
- reference client/fixture tests.

Acceptance:

- raw credential never stored;
- revoked/suspended device denied;
- collection grant enforced;
- replay safe and conflict detected;
- unknown printing returns actionable catalog error;
- SQLite passes integrity and checksum;
- cloud catalog and snapshot sampled IDs match;
- no robot movement state in cloud schema.

## 8. Phase 6 — Hardening and deployment

Deliver:

- complete RLS regression suite;
- Playwright critical-flow suite;
- WAF/spend-cap operational checklist;
- security headers/CSP;
- rate/size/quota enforcement;
- logging/correlation IDs;
- backup/restore and incident docs;
- performance/accessibility pass;
- Vercel/Supabase production configuration instructions;
- canonical-to-implementation audit.

Acceptance:

- all CI checks pass from clean checkout;
- migrations apply from blank local Supabase;
- seeded test environment repeatable;
- no anonymous app data;
- no secret in client bundle/log fixture;
- key phone flows pass Playwright;
- production checklist explicit;
- deferred features absent.

## 9. Private-beta release definition

The platform is release-ready when an invited tester can:

1. accept an invitation;
2. log in on phone and desktop;
3. browse/search the catalog;
4. see exact printing and price freshness;
5. add/import a collection;
6. edit inventory with visible history;
7. create a deck and see owned/missing cards;
8. register a device and grant a collection;
9. post a fixture device inventory batch safely;
10. download/verify a catalog snapshot;
11. recover from expected errors without admin database edits.

## 10. Pull-request and commit standard

Even when Codex runs from one prompt:

- one branch for the greenfield build;
- checkpoint commits by phase;
- no merge until CI passes;
- each phase includes a dev log with files, decisions, tests, and manual checks;
- schema/API behavior changes update canon/contracts in the same commit or adjacent checkpoint;
- no generated artifacts or local secrets committed unintentionally.

## 11. Human-only setup gates

Codex can scaffold but cannot supply private production credentials. The product owner must:

- create/link Supabase and Vercel projects;
- choose regions;
- configure redirect URLs/site URL;
- activate the auth hooks after migrations;
- store secrets;
- configure email delivery;
- enable WAF and spend controls;
- bootstrap the first platform administrator;
- run/approve first live catalog import;
- review licensing before wider/commercial access.

---

<!-- SOURCE: 13 - Decision Ledger.md -->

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

---

<!-- SOURCE: 14 - Historical Source Reconciliation.md -->

# 14 — Historical Source Reconciliation

Version: 1.0.0  
Status: Evidence record only

## 1. Purpose

Record which concepts were recovered from older Talence documents and conversations without making those documents part of the new authority chain.

## 2. Retained product intent

- catalog separates oracle cards from printings;
- collection inventory tracks printing, finish, condition, and quantity;
- price freshness is visible;
- robots are trusted/registered clients, not the backend itself;
- cloud stores thin run outcomes rather than physical execution internals;
- mobile-friendly collection and deck workflows;
- shared reusable components and disciplined styling;
- structured global shell;
- restrained Arcane-Tech / Precision Tool identity;
- navy, gold, and neutral palette;
- workspaces/multi-user/store expansion as long-term direction;
- catalog source is Scryfall;
- robot uses local SQLite and offline catalog;
- deterministic run pricing may be snapshot locally;
- machine mutations must be idempotent;
- no remote motion start in the first version.

## 3. Retained robot-domain evidence only

- LIFO bins;
- Scan → Plan → Execute;
- full composite sort ordering;
- correctness over utilization/move minimization;
- input and unrecognized system bins;
- pinned bin/value/copy settings as future robot policy concerns;
- restart-safe local execution.

These are not cloud database requirements except where the robot API needs shared identity or collection data.

## 4. Rejected/superseded architecture

### MongoDB

Rejected for the new cloud platform. Relational constraints, transactions, RLS, and audit ledgers favor PostgreSQL.

### Custom human auth

Rejected. Supabase Auth owns credentials/sessions. Talence owns admission and authorization.

### Public registration

Rejected for private beta. Admission requires invited-user ledger and admin invitation.

### Old one-owner resource model

Replaced by workspace ownership and membership from day one.

### Generic list-as-deck model

Replaced by first-class decks and oracle-level entries.

### Prices embedded directly on printing

Replaced by normalized current observations keyed by provider/currency/finish with source timestamps.

### Desktop-first UI

Rejected. Mobile is primary.

### Vue 3/Vite cloud lock

Superseded by the greenfield Next.js App Router decision for Vercel integration and server-side composition.

### Existing SQLite/robot schema as cloud truth

Rejected. SQLite remains an edge/runtime/snapshot technology only.

### Existing endpoints and milestone numbers

Not preserved. New contracts and implementation phases start from this package.

## 5. Historical-file use rule

Do not copy old files into active Codex context except as clearly labeled evidence. This package contains the retained decisions in current form.

---

<!-- SOURCE: 15 - Official References.md -->

# 15 — Official References

Version: 1.0.9
Status: Informational; verify again before production changes

These references informed the greenfield decisions. Product canon remains in the numbered documents.

## Supabase

- Documentation: https://supabase.com/docs
- Auth users and admin invitations: https://supabase.com/docs/guides/auth/users
- Before User Created hook: https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook
- Custom Access Token hook: https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook
- Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Auth rate limits: https://supabase.com/docs/guides/auth/rate-limits
- CAPTCHA/bot protection: https://supabase.com/docs/guides/auth/auth-captcha
- Production email/custom SMTP: https://supabase.com/docs/guides/auth/auth-smtp
- Next.js/Supabase SSR guide: https://supabase.com/nextjs
- Cost control / Spend Cap: https://supabase.com/docs/guides/platform/cost-control
- Storage bandwidth/egress: https://supabase.com/docs/guides/storage/serving/bandwidth
- Storage image transformations: https://supabase.com/docs/guides/storage/serving/image-transformations

## Next.js and Vercel

- Next.js App Router: https://nextjs.org/docs/app
- Next.js installation: https://nextjs.org/docs/app/getting-started/installation
- Vercel Functions: https://vercel.com/docs/functions
- Vercel Firewall and DDoS controls: https://vercel.com/docs/vercel-firewall
- Vercel WAF rate limiting: https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting
- Vercel Spend Management: https://vercel.com/docs/spend-management
- Vercel limits: https://vercel.com/docs/limits
- FastAPI on Vercel, for a possible future API extraction: https://vercel.com/docs/frameworks/backend/fastapi

## Scryfall

- API access/rate-limit guidance: https://scryfall.com/docs/faqs/i-m-having-trouble-accessing-the-scryfall-api-or-i-m-blocked-17
- Bulk data reference: https://scryfall.com/docs/api/bulk-data
- API base: https://api.scryfall.com

## MTGJSON and TCGCSV

- MTGJSON files: https://mtgjson.com/downloads/all-files/
- MTGJSON price lists: https://mtgjson.com/data-models/price/price-list/
- MTGJSON price points: https://mtgjson.com/data-models/price/price-points/
- MTGJSON printed fields, card faces, foreign data, and rulings: https://mtgjson.com/data-models/card/card-set/
- MTGJSON exact identifiers: https://mtgjson.com/data-models/identifiers/
- MTGJSON FAQ and use: https://mtgjson.com/faq/
- TCGCSV source, endpoints, and caching/request rules: https://tcgcsv.com/docs

## Wizards of the Coast

- Fan Content Policy: https://company.wizards.com/en/legal/fancontentpolicy
- Terms: https://company.wizards.com/en/legal/terms

Commercial launch requires current legal review; these links do not substitute for legal advice.

---
