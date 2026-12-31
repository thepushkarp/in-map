# Remnants of the Gupta Age

An interactive 3D physical map of **153 catalogue entries** across the Indian subcontinent — temples, rock-cut caves, inscriptions, and archaeological sites from the Gupta period and regional / later traditions (319–675 CE).

Next.js (App Router), React 19, MapLibre GL 6.16, Three.js (lazy-loaded for close-range 3D miniatures), bun.

## Run it

```sh
bun install
bun run dev        # http://localhost:3000
```

Other scripts:

| Script | What it does |
|---|---|
| `bun run build` | Production build |
| `bun run typecheck` | `tsc --noEmit` |
| `bun run lint` | ESLint |
| `bun test` | Data and logic tests |
| `bun run build:geo` | Rebuild `public/geo/*` from Natural Earth physical data (needs network on first run) |
| `bun run fetch:terrain` | Download missing terrain tiles, encode lossless WebP, and update the coverage manifests |
| `bun run check:terrain` | Validate the local snapshot and compare its decoded elevation samples with AWS |

`dev` and `build` run `predev` / `prebuild` to copy MapLibre's worker script into `public/vendor/` (git-ignored) and regenerate the media manifest. MapLibre resolves its worker relative to its own module URL, which the bundler relocates, so the copy is served as a static file and pointed to via `setWorkerUrl`.

## Layout

```
app/                 page, layout, fonts, global styles, colour tokens, and /admin Curator Studio
components/          AtlasMap, ExploreSites, MotifCanvas, PlacePanel, MapControls, Compass, Credits, MapFailure, SiteCategoryIcon, SiteChooser
data/catalogue.json  Canonical editable site catalogue (129 entries across 112 locations)
data/sites.ts        Derived static catalogue exports for server fallback and tests
lib/                 map style, palette, camera constants & bounds (`camera.ts`), motif & family resolution (`motifs.ts`, `motif-families.ts`), terrain detail manifest (`terrain-coverage.json`), catalogue helpers, lazy Three.js 3D scene (`atlas-scene.ts`)
scripts/             Physical geo layer builder, terrain snapshot & sparse z10 coverage generator, media manifest & MapLibre worker copy
public/geo/          Generated Natural Earth physical layers (land, ocean, coastline, rivers), committed
public/sites/        Freely-licensed monument photographs, committed
public/terrain/      Versioned lossless WebP elevation tiles and sparse relief snapshots, committed
tests/               Checks on catalogue data, geo layers, terrain snapshot, camera bounds, and Curator Studio logic
docs/                Source guide and editorial references
```

A selected site lives in the URL (`?site=001`), so any catalogue card can be shared directly as a link.

The homepage and site-selection URLs share the canonical URL `https://www.indianhistoryatlas.com/`. `/sitemap.xml` lists the homepage, and `/robots.txt` points crawlers to the sitemap. Set `NEXT_PUBLIC_SITE_URL` to override the public origin used for search and social metadata.

## Map architecture & data

The atlas renders a **physical-only** MapLibre GL 6.16 base map with **no modern political layers, no map settings panel, and no marker clusters**:

- **Land, ocean mask, coastline, and rivers:** built by `bun run build:geo` from [Natural Earth](https://www.naturalearthdata.com/) (public domain) into `public/geo/`:
  - `land.geojson` — continuous dissolved physical land surface.
  - `ocean.geojson` — world minus the continuous dissolved land cover, split into longitude bands to stay below MapLibre's 500-ring per-polygon fill limit and loaded with `tolerance: 0` so island holes remain intact.
  - `coastline.geojson` — continuous physical shoreline derived from the dissolved land cover with no inland seams.
  - `rivers.geojson` — subcontinental river network.
- **Elevation shading & real 3D terrain:** [Mapzen / AWS Open Data Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) are served as lossless WebP under `public/terrain/mapzen-v2/`. The Terrarium RGB channels encode elevation, so the generator checks that the decoded samples match the upstream PNG byte for byte.
  - **Base 3D mesh and relief (`z0–z6`):** 502 tiles with neighbouring edge tiles across `[30, -8, 136, 48]` drive two separate `raster-dem` sources. `terrain` supplies the 3D mesh and `relief-dem` supplies the overview hillshade.
  - **Sparse relief snapshot:** the committed `z7–z8` and `z10` tiles are indexed by `lib/terrain-mid-coverage.json` and `lib/terrain-coverage.json`. For sparse sources, `transformTerrainRequest` converts uncovered tile URLs to an empty data URI so MapLibre recognizes missing elevation without fetching a tile or drawing a seam.
  - **Startup and caching:** `next.config.ts` serves the versioned terrain path with `Cache-Control: public, max-age=31536000, immutable` and excludes the terrain directory from serverless function bundles. Browsers and builds read the committed snapshot. The map loads the viewport's overview tiles during the opening screen. Startup waits for the land layer, and the atlas can display the basemap and sites if relief is unavailable.
- **Close-range 3D miniatures (`lib/atlas-scene.ts`):** as the viewer zooms in, `lib/atlas-scene.ts` lazily loads Three.js to render 3D architectural miniatures directly on the 3D terrain. Sites are never hidden behind cluster bubbles — zooming in separates closely spaced locations and resolves ambiguity, while at maximum zoom any overlapping or co-located entries can be chosen from a list.
- **Controls, site filters & hover info:**
  - **Expandable site list & architectural families (`ExploreSites`, `lib/motif-families.ts`):** the top-left expandable panel filters the map by **7 illustrated architectural families** (Temples, Caves, Stupas, Monasteries, Pillars, Inscriptions, Remains), rendered with `MotifCanvas` and resolved dynamically from each site's miniature (`resolveMotif`), independent of the stored 4-category catalogue taxonomy. A separate **Period** filter (Gupta vs. Regional) narrows by commission scope alongside the live filtered count and reset control.
  - **Bottom bar & map tools:** zoom/reset/scale controls, a north-reset compass, an **icon-only dice** button that jumps to a random site in the current filtered set, a 2D/3D tilt toggle, and the Credits modal.
  - **Hover info:** delegated global tooltips surface concise hover and focus hints across interactive buttons and links (via `data-tooltip`, accessible labels, or text, without duplicate native browser `title` popups).
- **Navigation & geographical limits (`ATLAS_BOUNDS`):** tap or click a site to inspect its card, drag to pan, right-drag (or two-finger drag) to tilt and rotate the 3D terrain, and click the compass to reset orientation to north. The initial view and reset button frame the subcontinent (`REGION_BOUNDS`), while MapLibre `maxBounds` (`ATLAS_BOUNDS = [36, -6, 128, 46]`) with `renderWorldCopies={false}` and a pitch/bearing-aware camera constraint (`constrainCameraToBounds` via `setTransformCameraUpdate`) keep both overhead and tilted 3D views inside the shaded terrain and coastline coverage—letting viewers zoom out across all of India and surrounding regional context without drifting into empty world space, unpainted tilted horizons, or repeated world copies.

### Refreshing terrain & geo layers

Run `bun run fetch:terrain` to fill missing terrain tiles or extend the sparse coverage. The script downloads 256px Terrarium PNGs from AWS, checks the lossless WebP conversion, writes tiles atomically, and updates both sparse coverage manifests. Bump `TERRAIN_PATH` in `lib/terrain.ts` when refreshing tile bytes because browsers cache versioned URLs as immutable.

Run `bun run check:terrain` to compare the decoded RGB samples in the local snapshot with the upstream PNGs. The check reports changed tiles and coverage manifest drift, exits with status 1 for changed elevation samples, and leaves the snapshot untouched.

For physical land, coastline, ocean mask, and rivers, `build:geo` reuses `.cache/geo/`. Move that cache aside before rebuilding to fetch fresh Natural Earth sources, then inspect the `public/geo/` diff and run `bun test`. Deployment never silently refreshes geographic assets.

### Reader performance timings

The browser measures the first overview frame after the opening clears, the first site panel rendered after selection, and the first panel rendered from a direct link. Measures appear in DevTools under `atlas.*`. The browser batches each measure at most once per page and honors Global Privacy Control and Do Not Track. Look for `atlas_performance` in Vercel runtime logs to see the measure name, duration, and compact or wide viewport class. The report contains only those three fields.

## Adding & editing sites (Curator Studio)

Map previews, site panels, and comparisons request responsive photo sizes through Next.js. The photograph viewer loads the original for full-resolution inspection.

The canonical catalogue lives in `data/catalogue.json` (with photographs in `public/sites/`). Historians and editors can manage everything at **`/admin`** without editing code: sites, map placement (click/drag pin within `ATLAS_BOUNDS` or Google Maps URL paste), stored category taxonomy, Gupta vs. regional badges, historical motives, descriptions, main and detail photographs, paired inscriptions, bibliography sources, sections, and revision restores. The site rail supports searching by ID, name, location, patron, dating, historical purpose, or map miniature name alongside Section, Category, Period, and Verdict filters with a one-click **Clear** reset, while the editor header provides a **Jump to** selector to navigate directly to any section.

Curators manage the **4 stored catalogue categories** (Temple, Cave, Inscription, Archaeological site) alongside an **optional, separate reusable 3D miniature selector** with visual previews (while the public atlas groups sites into 7 illustrated filter families resolved automatically from each site's miniature):

- **15 reusable architectural motifs** can be optionally assigned per site.
- **5 bespoke miniatures** are assigned automatically for landmark sites **`001`**, **`004`**, **`005`**, **`050`**, and **`055`**.

### Environment setup

Copy `.env.example` to `.env.local`:

- `ADMIN_PASSWORD`: password for `/admin` login.
- `ADMIN_SESSION_SECRET`: independent 32+ character signing secret for session cookies and photo staging receipts (required in production).
- `GITHUB_TOKEN`: fine-grained GitHub Personal Access Token scoped strictly to **Contents: Read and write** on this repository (`GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH` default to `thepushkarp/in-map` on `main`).
- `APP_ORIGIN` (optional): canonical production origin for strict CSRF origin checking.

In **local development** (when `GITHUB_TOKEN` is unset), `/admin` reads and writes `data/catalogue.json` and `public/sites/` directly on disk and saves revision snapshots in `.cache/admin-revisions/`. In **production** (Vercel), `/admin` commits atomically to GitHub via the Git Data API and immediately revalidates the live catalogue cache while Vercel triggers an automatic rebuild. For multi-instance brute-force protection on `/api/admin/auth/login` in production, pair with a Vercel Firewall rate-limiting rule.
