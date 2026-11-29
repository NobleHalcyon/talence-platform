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
