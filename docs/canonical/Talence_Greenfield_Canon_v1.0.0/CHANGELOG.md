# Talence Greenfield Canon Changelog

## 1.0.22 - 2026-11-28

- Compact gallery cards and a shared selection/sort/table-grid/Import/Export toolbar.
- Retired Analytical view and section tabs; moved History into settings and simplified
  the history header.
- Added quantity autosave through the existing immutable ledger, serialized guarded
  writes, exact-payload retries and a cancellable three-second zero-removal grace period.

## 1.0.21 - 2026-11-28

- Added name-only artwork search, illustration grouping, bounded continuation and shared
  blurred collection-page/overview backgrounds.
- Moved settings beside the collection name and aligned collection search and metadata
  filtering with Catalog while retaining exact owned-balance filters.
- Added immediate sorting, icon view controls, header Select All, compact identity pills
  and columns, and hover/focus price provenance.

## 1.0.20 - 2026-11-28

- Simplified collection detail to a full-width name/date header, two large totals and
  a settings modal containing metadata, CSV and lifecycle actions.
- Added shared saved backgrounds from published site assets or exact catalog artwork,
  with bounded search, previews, safe image origins and unavailable-asset fallback.
- Added an atomic workspace/editor-authorized settings RPC, private publication
  registry and collection-detail daily baseline; preserved inventory and cover data.

## 1.0.19 - 2026-11-28

- Removed the collection card's inline source/price-date row. Provenance and unpriced
  coverage remain in the value tooltip and accessible description; incomplete amounts
  are labeled Partial Estimated Value.

## 1.0.18 - 2026-11-28

- Redesigned the collection overview with a status select, Add New dialog, linked cards,
  default/private icons, compact value/freshness, and confirmed lifecycle actions in an ellipsis menu.
- Added a workspace-checked personal Set as Default action, available to every admitted member.
- Added a nullable previous-day collection valuation derived from immutable inventory changes
  and matching Scryfall history, with no trend inferred from missing or partial prices.

## 1.0.17 - 2026-11-27

- Added a local admin service-status row for Docker, Supabase, and Integration Worker with live, accessible indicators.
- Added automatic, duplicate-safe background worker startup and graceful stop, with a local heartbeat covering idle and active work.
- Kept host diagnostics out of hosted deployments and preserved database, authorization, and device contracts.

## 1.0.16 - 2026-11-26

- Reduced the artifact stone decoration from 80% to 30% opacity.

## 1.0.15 - 2026-11-26

- Added supplied color-identity SVG pennants over the card panel's top-right edge in WUBRG order, with colorless support.
- Aligned prices right beside printing controls, moved the text selector into the information column, and lifted the card image.
- Set card-page panels to 85% opacity and darkened borders/lines by 10%.

## 1.0.14 - 2026-11-26

- Replaced catalog page navigation with automatic bounded continuation in grid and table views, plus accessible loading/retry controls.
- Preserved filters and actions while adding stale-request cancellation and recent loaded-result/scroll restoration on Back.
- Kept existing admission, search quotas, cursor RPCs, RLS, and device contracts.

## 1.0.13 - 2026-11-26

- Added default supplemental-card exclusions and a quick-filter opt-in, including playtest tags in ordinary sets and memorabilia.
- Preserved provider variant treatments and recovered missing originals only through matching, reciprocal same-art metadata with explicit provenance.
- Fixed collector-number truncation, aligned the text toggle, and softened horizontal/vertical multicolor blending.

## 1.0.12 - 2026-11-26

- Compacted the card header, moved the back link and legalities inside the main panel, aligned prices top-right, and reduced selectors/image around a thin divider.
- Made white ivory and black near-black purple, muted larger color identities, and strengthened artifact stone relief.
- Added 500ms eager catalog search with immediate Enter submission and stable browse/input state.
- Restricted fuzzy matching to single-word searches so multiword queries retain every word; invalidated derived count caches.

## 1.0.11 - 2026-11-26

- Merged the name and card information into one continuous panel and set major content surfaces to 90% opacity.
- Replaced sunburst rays with centered card-art backgrounds fixed in the viewport, using the user's final 6px blur and dark-gray base.
- Confined the smooth identity gradient and detailed constellation/stone overlays to a fading 48% viewport band, following the user's adjustment from 20%.
- Kept art changes tied to the selected exact printing/face and preserved price placement and existing interactions.

## 1.0.10 - 2026-11-26

- Confined vivid identity sunbursts, constellation lines/dots, and artifact texture to the fading top fifth of card detail.
- Compacted selectors, moved the sliding finish control beside them, retained price placement, and made Printed/Oracle a toggle at every width.
- Replaced legality rows with readable status pills and added exact-printing image previews and row navigation to All prices.
- Exposed nullable first-face image URLs through the existing admitted-only all-prices read RPC; permissions and device contracts are unchanged.

## 1.0.9 - 2026-11-26

- Unified Oracle and printing detail around one exact printing with set/language selection and matching catalog image/link/prices.
- Added responsive Printed/Oracle views, MTGJSON original-wording/rulings ingestion, and identity backgrounds.
- Added icon-only provider quotes, genuine daily/previous-refresh comparisons, bounded history charts, and English-first finish-level price comparisons.
- Kept metadata publication atomic with validated price imports and added admitted-only bounded read RPCs.

## 1.0.8 - 2026-11-26

- Added MTGJSON daily prices/manual 90-day backfill and TCGCSV Magic prices to integrations, schedules, and logs.
- Added immutable, deduplicated price observations with bounded admitted-user history reads and transactional Scryfall capture.
- Kept feed, marketplace, price kind, currency, finish, observation precision, and ingestion time distinct; default valuation and robot snapshots still use Scryfall estimates.
- Required exact many-to-many identifiers, checksum/build validation, bounded caching and staging, and atomic publication for the new feeds.
- Added a filterable Prices & history view linked from printing detail.

## 1.0.7 - 2026-11-26

- Replaced Catalog administration with Integrations Status, Scheduler, and filterable Logs in a shared admin context pane.
- Added workspace-scoped, admin-only UTC schedules with optimistic revisions, auditing, deduplicated queueing, missed-interval coalescing, and worker execution.
- Added a focused Scryfall set-metadata refresh while retaining atomic full catalog/price promotion and immutable snapshots.
- Defined concise status columns, bounded history pagination, and the narrow desktop statistics panel.

## 1.0.6 - 2026-11-25

- Defined Oracle keywords as sorted, distinct values so equivalent printing observations do not conflict solely because their keyword arrays use different ordering or repeat a keyword.
- Retained rejection of actual Oracle keyword membership conflicts, with normalization independent of source order and staging batch boundaries.

## 1.0.5 - 2026-08-30

- Updated the Scryfall `all_cards` source contract for the provider's gzip-compressed `jsonl_download_uri` artifact while retaining provider-advertised legacy JSON-array compatibility.
- Required raw-byte size, media-type, gzip-signature, decompression, JSON-object, and truncated-stream validation before catalog promotion.
- Defined deterministic Oracle-card legality aggregation across printing observations using `banned > restricted > legal > not_legal`.
- Restricted the globally unique external-ID registry to current one-to-one Scryfall core and MTGO identifiers, excluding reused Cardmarket, TCGplayer, Arena, and Multiverse values.
- Required compact cross-batch identity indexing to validate repeated Oracle-level observations without redundant database staging writes.
- Required worker database sessions to declare read-write transaction intent explicitly for mutating import functions.
- Required price/printing finish agreement and defined a virtual `nonfoil` normalization only for Arena-only digital previews whose provider finish list is empty.
- Defined conflicting provider `foil_only` plus `nonfoil_only` set metadata as neither coarse flag, while retaining authoritative printing-level finishes such as `etched`.
- Required worker and database search normalization to preserve punctuation-only names with the same deterministic UTF-8 hexadecimal sentinel.

## 1.0.4 - 2026-08-01

- Replaced the one-level catalog drawer contract with shared progressive quick, advanced, and two-level logic filtering for catalog and collection inventory.
- Added a URL-serialized, server-validated AND/OR/NOT filter tree and required printing-level filtering before Oracle representative selection.
- Normalized types, numeric P/T/L projections, multi-artist identity, legalities, and data-derived bounded facets.
- Established searchable human-readable set/language selectors, accessible mana/set symbols, numeric range behavior, and removal of price-availability/currency filters.

## 1.0.3 — 2026-08-01

- Made Grid the catalog default for every bare-route visit while retaining Table as an explicit URL-addressable view.
- Replaced grid information panels with image detail links and hover/focus Oracle names, compact foil/nonfoil prices, and collection/deck quick actions, with touch-accessible equivalents.
- Removed catalog ingestion metadata and the redundant Oracle-mode explanation from browse results.
- Added admitted-user-scoped short-term result caching and session scroll restoration for reliable browser-Back continuity.
- Defined Oracle price floors across eligible printings, including set-constrained floors and exact-printing prices in all-variants mode.

## 1.0.2 — 2026-07-31

- Made catalog browse open directly on populated grid results, with the result-view controls ordered Grid then Table.
- Consolidated all catalog filters into one drawer launched beside Search at every viewport width.
- Aligned the one-to-five-column grid with bounded 6/12/18/24/30-result page sizes so catalog pages form six complete rows when enough matches exist.
- Made Oracle-card results the default, added the opt-in **Return all variants** control, and made representative selection honor every active filter including set code.
- Enlarged the authenticated header and identity controls, reduced primary navigation to Catalog, Collections, and Decks, and moved workspace switching, Devices, authorized Admin access, Settings, and Log Out into the profile submenu.

## 1.0.1 — 2026-07-29

- Amended private-beta authentication to accept an admitted handle or email while keeping password/session authority in Supabase Auth and handle mapping on the trusted server.
- Replaced the anonymous marketing landing with the focused Talence brand/sign-in entrance and direct authenticated dashboard routing.
- Established the supplied gold emblem as the canonical web brand asset and documented the narrow entrance-only color, geometry, gradient, and typography exceptions.
- Carried the canonical emblem and celestial linework into the authenticated shell with a deep-navy header and one continuously aligned gold-to-dark-gray ornament field.
- Removed the persistent active-workspace rail, consolidated Settings fields into one aligned responsive grid, and standardized single-line text/select control heights.

## 1.0.0 — 2026-07-26

Initial greenfield authority package.

- Replaced all legacy implementation authority with a clean-sheet product and architecture canon.
- Selected Next.js/Vercel, Supabase Auth/Postgres/Storage/RLS, and a separate Python catalog worker.
- Established invite-only admission through a private invited-user ledger and Supabase Before User Created hook.
- Established workspace-rooted ownership, fixed initial roles, and separate device credentials.
- Defined Scryfall catalog/pricing ingestion and immutable robot SQLite snapshots.
- Defined auditable collection inventory, first-class decks, device API contracts, mobile UX, security/cost controls, and phased private-beta delivery.
