# Collection backgrounds

Open a collection and choose the gear beside its name. Editors can change
the name, description and background together. Viewers can inspect the settings.
Choose an image and select **Save changes** to apply it to the collection page and
its card on the Collections overview. Backgrounds belong to the collection, so all
its members see the same choice. Both surfaces share the individual card view's 6px
blur and overscan, with a light scrim to keep text readable.

The picker offers the default Talence background, published site backgrounds and
searchable catalog artwork. Catalog choices retain an exact printing and face, prefer
the art crop, and fall back to the normal card image. No upload or arbitrary URL is
needed. A retired printing or withdrawn site background displays the default instead.

Type a card name, such as Jace; results update after a short pause. Exact/prefix names
come first, every word must match, English representatives are preferred and known
repeated illustrations are grouped. More artwork loads another page; refine broad
searches after 120 choices. Set names and rules text cannot admit unrelated artwork.

## Publishing curated backgrounds later

The curated list starts empty. Add your selected images to
`apps/web/public/backgrounds/`, then publish their records with a new SQL migration.
Deploy the image files before enabling their registry entries. Use simple letters,
digits, hyphens, underscores and folders in paths; supported suffixes are `avif`,
`webp`, `png`, `jpg`, `jpeg` and `svg`.

For example, after adding `apps/web/public/backgrounds/forest-dusk.webp`:

```sql
insert into app_private.collection_backgrounds (id, name, image_path)
values ('forest-dusk', 'Forest at dusk', '/backgrounds/forest-dusk.webp');
```

Apply the new migration locally from PowerShell:

```powershell
npx.cmd supabase migration up --local
```

Use the normal reviewed deployment process for hosted environments. The registry is
private, with RLS and no client/service-role write permissions; publication requires
the database migration role. This release adds no asset upload or publication UI.

Set `published_at` to a future timestamp to schedule availability, or `active = false`
to withdraw an asset. Keep referenced rows and image paths stable; changing an asset
updates every collection using it. The picker lists up to 100 active published entries
in name order. Reload the collection after publishing to refresh its choices.

The settings migration is
`supabase/migrations/20261128020000_collection_settings_backgrounds.sql`. It adds
background references to workspace-scoped collections and the
`collection_settings_update` RPC. Settings save atomically with the metadata timestamp;
a concurrent edit, revoked permission or unavailable selection rejects the whole save.
Existing cover printing, inventory balances, history and device contracts are preserved.
