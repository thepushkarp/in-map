# Gupta Atlas

An interactive map of India: current states, rivers, relief and major cities, each with its ancient name and a short note on why it matters. It is the base for a map of Gupta-period sites, inscriptions and coin hoards.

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

`dev` and `build` first copy MapLibre's worker script into `public/vendor/` (git-ignored). MapLibre finds its worker relative to its own module, which the bundler moves, so the copy is served as a static file and `AtlasMap.tsx` points `setWorkerUrl` at it.

## Layout

```
app/                 page, layout, fonts, global styles and colour tokens
components/          AtlasMap (map, markers, selection), PlacePanel, MapControls, CityMarker
data/cities.ts       The cities and their text
lib/                 map style, palette, camera constants, state colouring
scripts/             build-geo.ts (boundary and terrain data), copy-maplibre-worker.ts
public/geo/          Generated map layers, committed
tests/               Checks on the generated data and the cities
docs/                Sources for the city text, writing guide
```

A selected city lives in the URL (`?place=prayagraj`), so any card can be shared as a link.

## Map data

`bun run build:geo` produces the layers in `public/geo/`:

- **States and union territories:** DataMeet `States/Admin2` (CC BY 4.0). Its outline was checked against DataMeet's digitisation of the Survey of India outline: the net area differs by about 0.07% and the outlines disagree on about 0.4% of the area in total, all of it coastal slivers rather than the northern borders. The map shows one version of the boundary: no dashed or "disputed" styling and no neighbouring-country borders or labels.
- **Land and rivers:** Natural Earth (public domain).
- **Relief:** hillshade drawn in the browser from AWS Terrain Tiles (Terrarium encoding). These tiles load slowly from some regions, so relief fills in after the rest of the map.

Small islands (Lakshadweep, Andaman and Nicobar) are kept by simplifying them separately from large polygons; a single global simplification removes them.

## Adding places

Add an entry to `data/cities.ts`. `state` must match a name in `public/geo/states.geojson`; the tests check this, and that each point lies inside (or within 0.15 degrees of) its state. Markers appear by `tier`: 1 always, 2 from zoom 4.8, 3 from zoom 5.6 (`lib/camera.ts`).
