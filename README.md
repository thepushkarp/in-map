# Gupta India

An interactive 3D physical map of **130 catalogue entries at 115 locations** across the Indian subcontinent — temples, rock-cut caves, inscriptions, and archaeological sites from the Gupta period and regional / later traditions (319–675 CE).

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
| `bun run fetch:terrain` | Download missing base (`z0–z6`) and sparse site (`z10`) terrain tiles and update `lib/terrain-coverage.json` |
| `bun run check:terrain` | Validate local terrain assets and compare every committed tile with AWS without changing local files |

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
public/terrain/      Versioned terrain snapshot (900 local tiles — 502 base z0–z6 and 398 sparse z10 site tiles, 53.9 MB), committed
tests/               Checks on catalogue data, geo layers, terrain snapshot, camera bounds, and Curator Studio logic
docs/                Source guide and editorial references
```

A selected site lives in the URL (`?site=001`), so any catalogue card can be shared directly as a link.

## Map architecture & data

The atlas renders a **physical-only** MapLibre GL 6.16 base map with **no modern political layers, no map settings panel, and no marker clusters**:

- **Land, ocean mask, coastline, and rivers:** built by `bun run build:geo` from [Natural Earth](https://www.naturalearthdata.com/) (public domain) into `public/geo/`:
  - `land.geojson` — continuous dissolved physical land surface.
  - `ocean.geojson` — world minus the continuous dissolved land cover, split into longitude bands to stay below MapLibre's 500-ring per-polygon fill limit and loaded with `tolerance: 0` so island holes remain intact.
  - `coastline.geojson` — continuous physical shoreline derived from the dissolved land cover with no inland seams.
  - `rivers.geojson` — subcontinental river network.
- **Elevation shading & real 3D terrain:** driven by **900 committed local tiles (53.9 MB)** from [Mapzen / AWS Open Data Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Terrarium RGB encoding, derived from SRTM, GMTED, NED, and ETOPO1 public-domain elevation sources) served directly from `public/terrain/mapzen-v1/`:
  - **Base 3D mesh & relief (`z0–z6`):** **502** tiles with neighbouring edge tiles across `[30, -8, 136, 48]` drive two separate `raster-dem` sources — `terrain` for the real 3D elevation mesh and `relief-dem` for overview `color-relief` and multidirectional `hillshade`.
  - **Close-range local relief (`z10`):** **398** sparse tiles feed a supplemental hillshade-only `raster-dem` source (`relief-detail-dem`, `minzoom = maxzoom = 10`, `tileSize = 256`, active from map zoom 9+ above the base hillshade and below water/rivers) covering every mapped coordinate in `data/catalogue.json` plus adjacent tiles needed for a `±0.25°` buffer on both axes (preserving the full 3×3 neighborhood around Sanchi), constrained to a single enclosing bounding box.
  - **Manifest & zero-404 no-data fallback:** `bun run fetch:terrain` writes a deterministic sorted tile-key list to `lib/terrain-coverage.json`. The browser reads only `lib/terrain-coverage.json` (never the full catalogue), and `transformTerrainRequest` in `lib/terrain-detail.ts` rewrites requests for uncovered `z10` gap tiles—or newly added sites edited in `/admin` before terrain regeneration—to an empty data URI (`data:application/octet-stream;base64,`). MapLibre 6 treats an empty response body as a loaded tile with no DEM, preventing 404s, network requests, and border-backfill seams where sparse `z10` coverage ends.
- **Startup, caching & resilience:** browsers and builds never contact AWS for terrain. `next.config.ts` serves everything under `TERRAIN_PATH` (`public/terrain/mapzen-v1/*`) with `Cache-Control: public, max-age=31536000, immutable` and excludes `public/terrain/**` from serverless function bundles. Startup waits for the essential **land** layer and shows the map's retry screen (`MapFailure`) if WebGL cannot start or essential land data cannot be fetched. If terrain tiles are unavailable, the physical map, rivers, sites, and interactions continue working cleanly without 3D relief or shading.
- **Close-range 3D miniatures (`lib/atlas-scene.ts`):** as the viewer zooms in, `lib/atlas-scene.ts` lazily loads Three.js to render 3D architectural miniatures directly on the 3D terrain. Sites are never hidden behind cluster bubbles — zooming in separates closely spaced locations and resolves ambiguity, while at maximum zoom any overlapping or co-located entries can be chosen from a list.
- **Controls, site filters & hover info:**
  - **Expandable site list & architectural families (`ExploreSites`, `lib/motif-families.ts`):** the top-left expandable panel filters the map by **7 illustrated architectural families** (Temples, Caves, Stupas, Monasteries, Pillars, Inscriptions, Remains), rendered with `MotifCanvas` and resolved dynamically from each site's miniature (`resolveMotif`), independent of the stored 4-category catalogue taxonomy. A separate **Period** filter (Gupta vs. Regional) narrows by commission scope alongside the live filtered count and reset control.
  - **Bottom bar & map tools:** zoom/reset/scale controls, a north-reset compass, an **icon-only dice** button that jumps to a random site in the current filtered set, a 2D/3D tilt toggle, and the Credits modal.
  - **Hover info:** delegated global tooltips surface concise hover and focus hints across interactive buttons and links (via `data-tooltip`, accessible labels, or text, without duplicate native browser `title` popups).
- **Navigation & geographical limits (`ATLAS_BOUNDS`):** tap or click a site to inspect its card, drag to pan, right-drag (or two-finger drag) to tilt and rotate the 3D terrain, and click the compass to reset orientation to north. The initial view and reset button frame the subcontinent (`REGION_BOUNDS`), while MapLibre `maxBounds` (`ATLAS_BOUNDS = [36, -6, 128, 46]`) with `renderWorldCopies={false}` and a pitch/bearing-aware camera constraint (`constrainCameraToBounds` via `setTransformCameraUpdate`) keep both overhead and tilted 3D views inside the shaded terrain and coastline coverage—letting viewers zoom out across all of India and surrounding regional context without drifting into empty world space, unpainted tilted horizons, or repeated world copies.

### Refreshing terrain & geo layers

To download a new terrain snapshot or extend close-range `z10` coverage after adding sites to `data/catalogue.json`, run `bun run fetch:terrain` (bump `TERRAIN_PATH` in `lib/terrain.ts` when replacing existing cached tile bytes). The script computes the deduplicated `±0.25°` sparse `z10` set from `data/catalogue.json`, downloads missing base (`z0–z6`) and local (`z10`) tiles from AWS with retries and 256px PNG validation, writes tiles atomically, and updates `lib/terrain-coverage.json`. Review and commit the updated tiles and manifest before deploying, keeping existing versioned tile bytes unchanged while browsers cache their URLs.

Before a planned terrain refresh, run `bun run check:terrain`. It validates local PNGs, compares SHA-256 hashes of every committed base and `z10` tile against AWS, lists changed tile paths (and notes if `lib/terrain-coverage.json` differs from `data/catalogue.json`), and exits with status 1 if upstream tile differences exist. An upstream failure is reported as a failed check, not a match.

For physical land, coastline, ocean mask, and rivers, `build:geo` reuses `.cache/geo/`. Move that cache aside before rebuilding to fetch fresh Natural Earth sources, then inspect the `public/geo/` diff and run `bun test`. Deployment never silently refreshes geographic assets.

## Adding & editing sites (Curator Studio)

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
