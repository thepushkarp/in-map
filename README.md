# Indian Subcontinent Atlas

An interactive map of India, Pakistan, Afghanistan, Bhutan, Nepal, Bangladesh, Sri Lanka and the Maldives. Country borders, India's current states, rivers and relief form the base for exploring the region. Indian city cards include ancient names and short historical notes; places elsewhere can be added as research arrives.

Next.js (App Router), React 19, MapLibre GL, bun.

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
| `bun run build:geo` | Rebuild `public/geo/*` from source data (needs network on first run) |
| `bun run fetch:terrain` | Download missing tiles for the versioned terrain snapshot |
| `bun run check:terrain` | Compare every committed terrain tile with AWS without changing local files |

`dev` and `build` first copy MapLibre's worker script into `public/vendor/` (git-ignored). MapLibre finds its worker relative to its own module, which the bundler moves, so the copy is served as a static file and `AtlasMap.tsx` points `setWorkerUrl` at it.

## Layout

```
app/                 page, layout, fonts, global styles and colour tokens
components/          AtlasMap (map, markers, selection), PlacePanel, MapControls, CityMarker
data/cities.ts       The cities and their text
lib/                 map style, palette, camera constants, state colouring
scripts/             Geographic data and terrain snapshot builders, MapLibre worker copy
public/geo/          Generated map layers, committed
public/terrain/      Versioned terrain snapshot, committed
tests/               Checks on the generated data and the cities
docs/                Sources for the city text, writing guide
```

A selected city lives in the URL (`?place=prayagraj`), so any card can be shared as a link.

## Map data

`bun run build:geo` produces the layers in `public/geo/`:

- **Indian states and union territories:** DataMeet `States/Admin2` (CC BY 4.0). The territorial extent was checked against the [Survey of India's 2026 political map](https://surveyofindia.gov.in/UserFiles/files/POLMAP_ENGLISH-2026.pdf), including the full Jammu & Kashmir, Ladakh and Arunachal Pradesh boundaries. The displayed linework is generalized from DataMeet rather than an official Survey of India vector.
- **Countries:** [Natural Earth Admin 0, 1:10m](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/) (public domain) for the seven neighbours. India's outline comes from the dissolved DataMeet states. Neighbouring polygons are erased against that outline to prevent overlapping claims; borders have no dashed disputed styling. Country labels appear in the regional view and fade as state and city detail becomes visible.
- **Land and rivers:** Natural Earth (public domain). Worldwide context land and neighbouring countries share the same simplified 1:10m country topology so their coastlines agree. Full context coverage avoids clipped land edges in short, wide browser windows.
- **Relief:** hillshade drawn from a committed snapshot of Mapzen / AWS Terrain Tiles (Terrarium encoding), served by the app itself. The snapshot contains 502 tiles (40 MB), covering the subcontinent and surrounding area through tile zoom 6 with neighbouring tiles for hillshade edge samples. Distant pan context stays flat. Higher zooms reuse these tiles, so close-up relief is softer.

Browsers and builds do not contact AWS for terrain. Vercel serves the committed tiles alongside the map layers; versioned terrain URLs have a one-year immutable cache. If terrain is unavailable, boundaries, rivers, cities and interactions still work without relief shading. Failed boundary or ocean layers instead show the map's retry message.

Startup waits for the smaller country/state boundary layers. Large land, ocean and terrain assets continue downloading while the map remains usable, so a slow ocean transfer cannot trigger the 30-second startup timeout.

To download a new terrain snapshot, change `TERRAIN_PATH` to a new version in `lib/terrain.ts`, then run `bun run fetch:terrain`. The downloader validates cached and downloaded PNGs, retries failed requests, and writes each tile atomically. Review and commit the new snapshot before deploying. Keep existing versioned tile bytes unchanged while browsers can still cache their URLs.

Before a planned data refresh, run `bun run check:terrain`. It compares SHA-256 hashes against AWS, lists changed tile paths, and exits with status 1 if differences exist. An upstream failure is reported as a failed check, not as a match. This checks byte changes, not whether an upstream dataset is geographically more accurate.

For boundaries and rivers, `build:geo` reuses `.cache/geo/`. Move that cache aside before rebuilding to fetch current DataMeet and Natural Earth sources, then inspect the `public/geo/` diff and run the data tests. Changes to boundaries, names and geometry need review before committing; deployment never silently refreshes them.

Small Indian islands are simplified separately from large polygons. Country polygons use a 300-metre simplification tolerance to retain Maldives' islands, which are also included in the ocean mask so their fills remain visible.

The ocean mask uses these same coastlines without further simplification during rendering. Extra tile simplification can corrupt island holes and draw ocean strips over land. Separate longitude bands keep island holes below the renderer's per-polygon ring limit in the regional view.

The initial view and reset button frame all eight countries. The camera has no regional pan clamp: restricting the whole viewport would force a closer zoom in short, wide windows and crop the region. Clicking the compass restores north-up without changing the map's centre or zoom.

Map labels use dark ink over light fills and light ink over the sea background. Their backgrounds are sampled from the topmost rendered fill after camera movement and surface loading; coastlines use the majority of three samples across each label. Contrast remains correct while context assets are downloading.

## Adding & editing sites (Curator Studio)

The canonical catalogue lives in `data/catalogue.json` (with photographs in `public/sites/`). Historians and editors can manage everything — sites, map placement (drag/click pin or Google Maps URL paste), architectural motif icons, Gupta vs. regional badges, historical motives, descriptions, photographs, bibliography sources, sections, and revision restores — at **`/admin`** without editing code.

### Environment setup

Copy `.env.example` to `.env.local`:

- `ADMIN_PASSWORD`: shared passcode for `/admin` login.
- `ADMIN_SESSION_SECRET`: independent 32+ character signing secret for session cookies and photo staging receipts (required in production).
- `GITHUB_TOKEN`: fine-grained GitHub Personal Access Token scoped strictly to **Contents: Read and write** on this repository (`GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH` default to `thepushkarp/in-map` on `main`).
- `APP_ORIGIN` (optional): canonical production origin for strict CSRF origin checking.

In **local development** (when `GITHUB_TOKEN` is unset), `/admin` reads and writes `data/catalogue.json` and `public/sites/` directly on disk and saves revision snapshots in `.cache/admin-revisions/`. In **production** (Vercel), `/admin` commits atomically to GitHub via the Git Data API and immediately revalidates the live catalogue cache while Vercel triggers an automatic rebuild. For multi-instance brute-force protection on `/api/admin/auth/login` in production, pair with a Vercel Firewall rate-limiting rule.
