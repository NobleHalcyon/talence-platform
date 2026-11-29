# Artifact decoration transparency

Date: 2026-11-26

Reduced the stone overlay's opacity from 80% to 30% in
`apps/web/components/catalog/unified-card.module.css`. Updated canon 03/09/13,
changelog, combined copy, and manifest to version 1.0.16.

Verification: both existing desktop/mobile artifact checks passed with
`npm run test:e2e --workspace @talence/web -- unified-card.spec.ts --grep
'muted multicolor artifact' --workers=2`. Reviewed the resulting desktop screenshot.
Changed-file Prettier, `npm run canon:validate`, and `git diff --check` passed.

Route: `/app/catalog/printings/e960ff2c-1863-40cb-9ebf-49e2ea5480dc` (Reaper King).
No migrations, functions, policies, APIs, or data changed. No manual setup,
deviations, or open blockers. No deployment performed.
