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
