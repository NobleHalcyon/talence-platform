# Card art background — 2026-11-26

## Final behavior

The name, selected-printing controls, prices, card image, and card information
now share one continuous panel. The card, legalities, rulings, history, and
price panels use **90% opaque white backgrounds**, as clarified by the user.
Text, card images, and controls retain their own opacity.

The exact selected face's Scryfall art crop fills the fixed viewport behind
the page. It is centered, enlarged to cover, and blurred by **6px**, following
the user's two requests to reduce blur. The background underneath is dark gray
`#282a2e`; missing or failed artwork leaves that fallback. A small overscan
keeps the blur from exposing empty image edges.

A smooth WUBRG gradient replaces the sunburst. Its fade reaches **48% of the
viewport height**, following the user's request to double the initial 20%
coverage and then extend it by another 20%. Enchantment constellations and
artifact texture remain inside that fade. The constellation overlay is spread
to 1.6× scale and lightly blurred
by 1.8px (80% less than the earlier 9px setting). Its animal outlines were
removed from the source artwork, retaining sharp star points and abstract
connections. The card artwork covers the rest of the viewport and stays fixed as the
content scrolls. Prices retain their placement and existing interactions.

## Files and data

- `apps/web/components/catalog/unified-card.tsx`: one shared name/information
  surface and decorative art tied to the selected face.
- `unified-card.module.css`: fixed background layers, centered 6px blur,
  dark-gray fallback, 48vh/48dvh gradient mask, 90%-opaque panel backgrounds,
  and the new constellation texture.
- `apps/web/features/catalog/card-detail.ts`: smooth WUBRG linear gradients
  without rays or a conic fan.
- `card-detail-preview.ts`: accurate Doubling Season art-crop fixture.
- `apps/web/public/textures/constellations-abstract.png`: new generated
  celestial artwork, 2172 × 724 pixels, with a real alpha channel.
- Updated `tests/card-detail.test.ts`, `e2e/unified-card.spec.ts`, README, and
  canon 1.0.11 (03/09/13, changelog, combined reading copy, and manifest).

No migrations, functions, policies, dependencies, or device contracts changed.
Existing stored art-crop URLs supply the exact-printing background. No catalog
refresh or manual local setup is required. The development server remains
running; hosted publication requires a normal web deployment.

## Verification

- Focused Vitest tests: **24 passed** for unified-card parsing, controls,
  printing/face selection, and gradient order.
- Playwright: **8 desktop/mobile scenarios passed**, with the final two background
  scenarios rerun and passing after the last visual adjustment. Checks include fixed background
  bounds before/after scrolling, 48%-viewport fade, art selection, panel opacity,
  text toggles, prices, printing previews, touch navigation, and axe checks.
- Production Next build, TypeScript, web ESLint, Prettier, and `git diff --check`
  passed. Canon validation, architecture guard, repository secret scan, and
  the production browser-bundle secret scan passed.

Commands included focused `npx vitest run --configLoader native --pool=forks
--maxWorkers=1 --no-file-parallelism`, `npx playwright test
e2e/unified-card.spec.ts --workers=2`, the final `--grep 'fixed card art'` browser
rerun, `npx tsc --noEmit -p apps/web/tsconfig.json`, `npm run lint --workspace
@talence/web`, the isolated Next build, `npm run format:check`, and repository
guards. Build/test output used `.next/preview`; the normal development route-type
import was restored afterward. No open blockers remain.

Screenshots are under `apps/web/test-results/unified-card-*/`, including
`constellation-header.png` and `legality-pills.png`. They use the explicitly
marked static preview. The in-app browser had no available connection, so
repository Playwright supplied visual checks. Routes remain
`/app/catalog/printings/[printingId]`, with legacy Oracle routes resolving
into the same view.

## Generated asset and prompt

Created with the built-in **image-generation tool**, not the fallback API CLI,
and copied into the repository at:
`apps/web/public/textures/constellations-abstract.png`.

The original generated PNG was retained in the generator's output directory.
The initial generation prompt was:

> Use case: stylized-concept. Asset type: a refined photographic-fantasy constellation overlay for an enchantment card web page, a panoramic 3:1 raster texture with TRUE transparent background. Create original celestial artwork: a deep layered field of tiny, irregularly scattered stars and cosmic dust, several much brighter luminous white-violet stars with soft optical halos, delicate faintly glowing curved connections joining the important stars into sophisticated constellation figures. Wisps of silver and muted violet nebular gas add atmospheric depth, mostly translucent and dissolving into transparency. Reference mood: richly layered astronomical photography and enchanted celestial card art, with depth, delicate detail and convincing luminous stars. Composition: panoramic horizontal arrangement of multiple connected star groupings, the important stars and most elegant connections concentrated within the central horizontal third so a shallow website header crop still shows complete connected shapes. Keep generous transparent negative space between groups; avoid an opaque purple rectangle. Fine filigree-like celestial chart arcs may appear very faintly in the depth. Not a simple flat vector polygon graph. No people, text, labels, logos, UI, watermarks, solid background, sunburst, radial rays, striped beams, large geometric polygons, symmetrical repeating dots, or cartoon stars. Render the translucent nebula and star glows with real alpha.

The final edit prompt was:

> Use case: precise-object-edit. Edit target: the attached transparent panoramic celestial texture. Keep its wide 3:1 composition, true transparent background, cool silver-violet palette, fine cosmic dust, translucent nebula and crisp luminous stars. Change ONLY the constellation patterns: completely remove the recognizable animal and bird silhouettes made by the connected stars (the quadruped at left, the bird in the center and the creature at right). Replace them with widely spaced, irregular, abstract asterisms: gently curving open chains and branching connections between stars, with no closed outlines or recognizable animals, faces, people, letters, symbols or objects. Keep several different star brightnesses, fine sharp points and subtle halos. Keep the starfield and connection traces reasonably sharp; do not solve this by blurring the whole asset. Avoid regular grids, repetitive polygons and large bright haze patches. Preserve the atmospheric layered depth and the alpha channel, including transparent gaps between the groups and around all edges. No text, logos or opaque background.
