# Catalog and collection filtering

Date: 2026-08-01

## Architecture

Catalog and collection inventory use the same `FilterGroup` / `FilterRule` tree from `apps/web/features/filters/model.ts`. Normal controls produce a root AND group. Logic mode adds OR groups and explicit rule/group negation, with two nested group levels. The validator bounds IDs, text, arrays, children, depth, and serialized URL size before the tree reaches a database RPC.

The complete tree is encoded in the `filters` URL parameter. Search, scope, sort field, sort direction, cursor, result view, and responsive page size remain separate parameters. The catalog sort fields are Name, Mana Value, Latest Printing Date, First Printing Date, and Price; direction is independently selectable and defaults to ascending. Legacy catalog and collection parameters are translated into the shared model where reasonable; retired price-availability and currency filter parameters are ignored and are never emitted.

The browser does not filter the complete catalog. `catalog_filter_search` and `collection_inventory_filter_page` validate and evaluate the tree inside PostgreSQL. Values are passed as JSON data and are never concatenated into raw SQL.

Repeated quick-filter selections update pills immediately and debounce into one server navigation. This keeps a multi-select open, avoids overlapping catalog scans, and preserves a single stable URL/history entry for the completed selection burst.

## Database and ingestion

Additive migrations normalize:

- Oracle and face `supertypes`, `card_types`, and `subtypes`;
- face `power_numeric`, `toughness_numeric`, and `loyalty_numeric` while preserving raw text;
- distinct printing/face `artists`;
- existing canonical keywords and legalities for indexed filtering.

The catalog worker performs the same normalization on network-free fixtures. Database derivation triggers keep promoted rows and additive backfills consistent. GIN, trigram, and numeric indexes cover justified array, artist-search, and range paths.

Filter execution reads a rebuildable, flattened materialized projection with one document per active printing. The document carries normalized Oracle, face, printing, legality, and first-printing fields, while canonical catalog tables remain authoritative. Successful catalog-version/search-index promotion refreshes the projection; ordinary browser reads never rebuild it.

Direct positive root-AND rules are extracted as typed values and applied to the indexed projection before the recursive logic evaluator runs. The complete filter tree is still evaluated against every candidate, so this optimization cannot weaken AND/OR/NOT semantics. Each RPC materializes eligible keys once for exact count, sort, and pagination instead of invoking the filter pipeline repeatedly. First/latest printing dates are maintained at Oracle-card level instead of recomputed for every result. The legacy price-floor RPC retains its `{ cards: ... }` envelope, but browse rendering now uses the chosen printing's own observations so its image, price, and unified-card link agree.

Exact counts are cached for five minutes by the normalized query/filter/scope plus active catalog and search-index versions. Count cache entries are derived data, never canonical catalog or inventory data, and obsolete versions are pruned after promotion. The existing admitted-user application result cache remains a separate 45-second process-local optimization.

Authenticated database work currently has a bounded 30-second statement timeout as a private-beta operational safety ceiling. It is deliberately not calculated from user-supplied filter complexity: dynamic timeouts are unpredictable, weaken capacity controls, and can reward pathological queries. The production target is to reduce the ceiling to 12–15 seconds after representative-volume plans remain below that range. PostgreSQL timeout (`57014`), rate-limit, invalid-response, and service-unavailable failures have distinct application states and request-correlated safe retry guidance.

Run `npm run benchmark:catalog-filters` against the populated local database for the representative broad-filter matrix. The command refuses non-local databases unless explicitly allowed, uses a unique cold-count scope followed by a cached-count pass, enforces a 15-second default ceiling, and verifies that catalog, Auth, inventory-balance, and inventory-transaction row counts are unchanged.

`catalog_filter_facets` supplies bounded, searchable catalog-derived options for sets, languages, types, subtypes, artists, keywords, formats, rarities, and finishes. Set and mana SVGs are fetched only by same-origin Talence routes from allowlisted Scryfall SVG hosts, cached for 30 days by the framework/upstream response policy, checked for bounded SVG content, and given a Talence fallback where appropriate. No browser hotlinks an option asset indefinitely.

## Matching semantics

Catalog text search runs after 500ms of idle typing; Enter searches immediately. Empty input restores browse, single-character input waits, and IME composition completes before a request. Active filters/scope/sort/view/page size are retained and cursors reset. Eager navigation replaces the current history entry without scrolling; older responses cannot overwrite newer typing. Browser Back restores the URL query. Collection search remains explicitly submitted.

Multiword queries use full-text conjunction or the normalized name prefix. Trigram typo tolerance applies only to single-word queries, preventing an `Esper Sentinel` query from admitting unrelated Sentinel/Esper names. The same matcher covers Oracle, printing, and face indexes. Migration `20261126050000_catalog_conjunctive_search.sql` replaces that private helper and invalidates derived count caches without changing RPC signatures or permissions.

Oracle-level fields are colors, identity, normalized types, mana value, P/T/L, keywords, rules text, and legalities. Printing-level fields are set, language, rarity, finish, artist, and release date. Printing-level rules select eligible printings before Oracle representative ranking, so a displayed representative satisfies every active printing rule.

Multi-face type arrays are the union of normalized face values at Oracle level. Each P/T/L rule matches when at least one face satisfies that rule; separate rules may be satisfied by different faces. Numeric projections accept negative, fractional, and unusually high values. `*`, `X`, and expressions remain nonnumeric and are included only when an active P/T/L rule explicitly enables `includeVariable`.

One legality rule requires every selected format to have the selected legality state. More complex combinations use separate rules in logic mode.

Collection filtering runs against owned balance rows. Catalog fields describe the owned printing/card, while finish, condition, and owned quantity use the balance identity and quantity. Ownership semantics and all inventory mutation functions are unchanged.

## UI contract

- Search remains primary.
- Search, quick filters, and active chips occupy one bounded control surface.
- Quick popovers expose color identity, supertype, card type, subtype, set, rarity, and mana value.
- Open quick-filter popovers use overlay stacking and do not participate in page layout or create a toolbar scrollbar.
- Active rules remain synchronized and appear as removable chips.
- The Advanced Filters count includes active scope controls.
- Desktop uses a 37 rem side panel; mobile uses a full-viewport sheet.
- Sections collapse independently and footer actions remain sticky.
- Sort stays beside result view controls, with an independent Ascending/Descending selector.
- Searchable multi-selects remain open for repeated selection, cap rendered options, and support arrow keys, Enter/Space, Escape, visible focus, accessible labels, and non-color-only selection states.
- CSP continues to require nonces for inline scripts and explicitly permits same-origin external Next.js script elements so filter URL navigation is not blocked by a nonce generated for a later route request.

## Public application RPCs and routes

- `catalog_filter_search`
- `catalog_filter_price_floors`
- `catalog_filter_facets`
- `collection_inventory_filter_page`
- `collection_filter_analytics`
- `GET /api/catalog/facets`
- `GET /api/catalog/assets/set/[code]`
- `GET /api/catalog/assets/mana/[symbol]`

All remain admitted-user-only through existing authentication/RLS assertions. Device `/api/v1` contracts are unchanged.

## Known limits

- Logic mode intentionally has no raw Scryfall query language.
- No saved searches, presets, price ranges, flavor-text filtering, or artist-image browsing are included.
- Slider tracks use practical visual bounds, while their numeric inputs accept values outside those bounds.
- Materialized filter projections refresh synchronously at successful catalog promotion; import promotion time therefore includes the projection rebuild.
- Exact-count caching is process-independent but intentionally short-lived and invalidated by catalog/search version scope rather than user identity.

## Supplemental cards

Default catalog browse excludes playtest-tagged cards in any set, silver-border/acorn joke cards, nonplayable cards in Scryfall funny sets, art-series inserts, pack-front layouts, memorabilia (including celebration and collector/display reproductions), tokens/emblems, and oversized objects. A funny set alone does not hide a card that is legal or restricted in a supported format. Playable Secret Lair Artist Series cards remain ordinary printings. The quick-filter boolean Show supplemental cards reuses nondefault=1, restores the retained objects, and composes with search, filters, sorting, and incremental loading. It does not imply digital inclusion. Exact detail links and existing collection holdings remain available.

Classification is set/layout/provider metadata, not a card-name blacklist and not a blanket ban on cards with no current format legality. For example, 17-Year Cicadas is funny, A Girl and Her Dogs has promo_types=playtest inside the masters-category Mystery Booster 2, and 1996 World Champion belongs to memorabilia. The worker preserves these exclusions on later imports. Backfills refresh the materialized printing filter documents and invalidate count caches; the process-local result cache expires normally.

## Infinite scrolling

Catalog grid and table results use infinite scrolling rather than Previous/Next controls. The first batch is server-rendered; approaching the end appends another bounded cursor batch through the admitted-only GET /api/catalog/search route. Keep a keyboard-accessible Load more fallback, loading feedback, and an explicit Retry after failures without removing loaded cards. Only one continuation request may run at a time. Search, filters, scope, sort, view, or responsive batch-size changes reset the loaded list and cancel stale continuations. Catalog generation, count, or currency changes and repeated cursors require a reload instead of mixing results.

Recent loaded results are retained only in bounded browser memory, keyed by admitted viewer, workspace, and complete query, for up to five minutes, six queries, and 2,000 retained items in total. An admitted server response with matching first-batch identity/prices, catalog version, currency, and count is required before restoring a tail. Restore saved scroll position after those rows render; expired or evicted entries start from the server batch. Appending does not advance the URL cursor or create history entries. Existing keyset RPC bounds, RLS, admission, and search quotas still apply.

The continuation endpoint validates the same bounded URL query contract as the page and returns private, no-store JSON. Uncached batches consume the existing catalog_search quota; admission is checked before reading any server cache. Grid batches match the responsive 6/12/18/24/30 sizes. The observer uses the desktop main-content scroller or the document viewport as appropriate, with a 600px loading margin. Deduplicate by Oracle identity in grouped mode and exact printing in all-variants mode. Collection/deck actions and source/freshness data remain attached to each appended item.
