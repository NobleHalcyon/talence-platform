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
