/**
 * Builds the static physical map layers in public/geo/ from Natural Earth data.
 *
 *   bun run build:geo
 *
 * Sources are downloaded once into .cache/geo/ and reused on later runs.
 * All country polygons from Natural Earth 1:10m are dissolved together into a single
 * continuous physical landmass so land, ocean mask, and coastlines share one seam-free
 * geometry with no political boundaries or inland frontier slivers.
 *
 * Output layers:
 *   land.geojson           regional continuous physical land cover (South Asia & surroundings)
 *   ocean.geojson          banded regional ocean mask; hides terrain relief outside land
 *   coastline.geojson      single-geometry regional physical shoreline lines, zero inland seams
 *   rivers.geojson         major rivers + Gupta heartland tributaries (Betwa, Son, Ken) with taper
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Feature, FeatureCollection, LineString, MultiLineString } from "geojson";

const ROOT = resolve(import.meta.dir, "..");
const CACHE = join(ROOT, ".cache/geo");
const WORK = join(CACHE, "work");
const OUT = join(ROOT, "public/geo");
const MAPSHAPER = join(ROOT, "node_modules/.bin/mapshaper");

/** [west, south, east, north]. Generous South Asia & surroundings envelope far outside ATLAS_BOUNDS. */
const LAND_BBOX = [24, -22, 144, 58] as const;
const OCEAN_BAND_COUNT = 12;
const COASTLINE_BBOX = [36, -20, 128, 54] as const;
const RIVER_BBOX = [58, -1, 102, 40] as const;

/** Seals any sub-10 km2 frontier slivers when dissolving countries into continuous physical land. */
const GAP_FILL_AREA = "10km2";
/** Exploding before weighted simplification lets keep-shapes preserve every island & atoll. */
const LAND_SIMPLIFY_INTERVAL_M = 1100;
const GEOJSON_PRECISION = "0.001";
const MAX_RIVER_SCALERANK = 7;
const EXTRA_HEARTLAND_RIVERS = ["Betwa", "Son"] as const;
const RIVER_SIMPLIFY = "55%";

const NATURAL_EARTH = "https://naciscdn.org/naturalearth";

const OUTPUT_FILES = [
  "land.geojson",
  "ocean.geojson",
  "coastline.geojson",
  "rivers.geojson",
] as const;

/**
 * Curated Ken (Karnavati) river course from the Kaimur hills near Ahirgawan past Panna,
 * Raneh Falls, Ajaigarh, and Banda to its confluence with the Yamuna at Chilla Ghat
 * ([80.511, 25.786], matching a vertex on the Natural Earth Yamuna polyline).
 */
const KEN_RIVER_COORDS: [number, number][] = [
  [80.19, 23.94],
  [80.14, 24.02],
  [80.07, 24.11],
  [80.02, 24.21],
  [79.98, 24.31],
  [79.94, 24.41],
  [79.95, 24.51],
  [79.98, 24.61],
  [80.01, 24.71],
  [80.03, 24.8],
  [80.07, 24.88],
  [80.13, 24.94],
  [80.18, 25.02],
  [80.22, 25.1],
  [80.26, 25.19],
  [80.28, 25.28],
  [80.3, 25.37],
  [80.32, 25.46],
  [80.34, 25.54],
  [80.38, 25.61],
  [80.43, 25.68],
  [80.47, 25.74],
  [80.511, 25.786],
];

/**
 * Known downstream/mouth anchor coordinates for major named rivers so headwater-to-mouth
 * reach tapering always widens smoothly toward the confluence or sea.
 */
const RIVER_MOUTH_ANCHORS: Readonly<Record<string, readonly [number, number]>> = {
  Ganges: [89.8, 22.8],
  Yamuna: [81.88, 25.42],
  Narmada: [72.6, 21.65],
  Indus: [67.4, 23.9],
  Brahmaputra: [89.7, 23.8],
  "Godävari": [82.2, 16.7],
  Krishna: [80.9, 15.8],
  "Mahäna Nadï": [86.7, 20.3],
  Betwa: [80.21, 25.92],
  Son: [84.88, 25.71],
  Ken: [80.511, 25.786],
  Chambal: [79.25, 26.49],
  "Ghäghara": [84.65, 25.74],
  Cauvery: [79.85, 11.14],
  Tapi: [72.68, 21.05],
};

const TAPER_STOPS = [0.58, 0.78, 0.98, 1.18] as const;

type RiverProps = {
  name: string;
  scalerank: number;
  taper?: number;
};

type RiverFC = FeatureCollection<LineString | MultiLineString, RiverProps>;

function distSq(a: readonly [number, number], b: readonly [number, number]): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return dx * dx + dy * dy;
}

function orientDownstream(
  coords: number[][],
  mouth: readonly [number, number],
): number[][] {
  if (coords.length < 2) return coords;
  const first = coords[0] as [number, number];
  const last = coords[coords.length - 1] as [number, number];
  return distSq(first, mouth) < distSq(last, mouth) ? [...coords].reverse() : coords;
}

function splitLineWithTaper(
  coords: number[][],
  props: RiverProps,
  mouth: readonly [number, number],
): Feature<LineString, RiverProps>[] {
  const ordered = orientDownstream(coords, mouth);
  if (ordered.length < 8) {
    return [
      {
        type: "Feature",
        properties: { ...props, taper: 0.92 },
        geometry: { type: "LineString", coordinates: ordered },
      },
    ];
  }

  // Compute cumulative arc length to split into 4 balanced reaches with shared endpoint joins.
  const cumLen: number[] = [0];
  for (let i = 1; i < ordered.length; i++) {
    const dx = ordered[i][0] - ordered[i - 1][0];
    const dy = ordered[i][1] - ordered[i - 1][1];
    cumLen.push(cumLen[i - 1] + Math.hypot(dx, dy));
  }
  const totalLen = cumLen[cumLen.length - 1] || 1;
  const cuts: number[] = [0];
  for (let k = 1; k < TAPER_STOPS.length; k++) {
    const target = (totalLen * k) / TAPER_STOPS.length;
    let idx = cuts[cuts.length - 1] + 1;
    while (idx < ordered.length - 2 && cumLen[idx] < target) idx++;
    cuts.push(Math.min(idx, ordered.length - 2));
  }
  cuts.push(ordered.length - 1);

  const out: Feature<LineString, RiverProps>[] = [];
  for (let s = 0; s < TAPER_STOPS.length; s++) {
    const startIdx = cuts[s];
    const endIdx = cuts[s + 1];
    if (endIdx <= startIdx) continue;
    out.push({
      type: "Feature",
      properties: { ...props, taper: TAPER_STOPS[s] },
      geometry: {
        type: "LineString",
        coordinates: ordered.slice(startIdx, endIdx + 1),
      },
    });
  }
  return out;
}

async function download(url: string, dest: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}) for ${url}`);
  await Bun.write(dest, res);
}

async function run(cmd: string[]) {
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) {
    throw new Error(`Command failed (exit ${code}): ${cmd.join(" ")}\n${stderr || stdout}`);
  }
}

const mapshaper = (...args: string[]) => run([MAPSHAPER, ...args]);

async function fetchSources() {
  await mkdir(CACHE, { recursive: true });

  const naturalEarth = [
    { name: "ne_10m_admin_0_countries", scale: "10m", category: "cultural" },
    { name: "ne_10m_rivers_lake_centerlines", scale: "10m", category: "physical" },
  ];
  for (const { name, scale, category } of naturalEarth) {
    const shp = join(CACHE, name, `${name}.shp`);
    if (existsSync(shp)) continue;
    const zip = join(CACHE, `${name}.zip`);
    await download(`${NATURAL_EARTH}/${scale}/${category}/${name}.zip`, zip);
    await run(["unzip", "-oq", zip, "-d", join(CACHE, name)]);
  }
}

async function enrichRivers(rawRiversPath: string, outPath: string) {
  const raw = JSON.parse(await readFile(rawRiversPath, "utf8")) as RiverFC;
  const features: Feature<LineString | MultiLineString, RiverProps>[] = [];

  for (const feature of raw.features) {
    const name = feature.properties?.name ?? "";
    const scalerank = feature.properties?.scalerank ?? 7;
    const mouth = RIVER_MOUTH_ANCHORS[name];

    if (mouth && feature.geometry.type === "LineString") {
      features.push(...splitLineWithTaper(feature.geometry.coordinates, { name, scalerank }, mouth));
    } else if (mouth && feature.geometry.type === "MultiLineString") {
      // Split the longest continuous stem for taper; keep minor distributary branches at mid-taper.
      let longestIdx = 0;
      let longestLen = -1;
      for (let i = 0; i < feature.geometry.coordinates.length; i++) {
        if (feature.geometry.coordinates[i].length > longestLen) {
          longestLen = feature.geometry.coordinates[i].length;
          longestIdx = i;
        }
      }
      for (let i = 0; i < feature.geometry.coordinates.length; i++) {
        const line = feature.geometry.coordinates[i];
        if (i === longestIdx) {
          features.push(...splitLineWithTaper(line, { name, scalerank }, mouth));
        } else {
          features.push({
            type: "Feature",
            properties: { name, scalerank, taper: 0.72 },
            geometry: { type: "LineString", coordinates: line },
          });
        }
      }
    } else {
      features.push({
        ...feature,
        properties: { name, scalerank, taper: scalerank <= 5 ? 0.92 : 0.78 },
      });
    }
  }

  // Append curated Ken river with downstream taper
  features.push(
    ...splitLineWithTaper(
      KEN_RIVER_COORDS,
      { name: "Ken", scalerank: 8 },
      RIVER_MOUTH_ANCHORS.Ken,
    ),
  );

  await writeFile(
    outPath,
    JSON.stringify({
      type: "FeatureCollection",
      features,
    }),
  );
}

async function buildMapshaperLayers() {
  await rm(WORK, { recursive: true, force: true });
  await mkdir(WORK, { recursive: true });
  await mkdir(OUT, { recursive: true });

  const geojson = (path: string, target?: string) => [
    "-o",
    path,
    "format=geojson",
    `precision=${GEOJSON_PRECISION}`,
    "geojson-type=FeatureCollection",
    ...(target ? [`target=${target}`] : []),
  ];

  // Clip to generous South Asia envelope, dissolve 1:10m countries into continuous physical land,
  // explode so keep-shapes protects every island/atoll during simplification, then re-dissolve.
  await mapshaper(
    join(CACHE, "ne_10m_admin_0_countries/ne_10m_admin_0_countries.shp"),
    "-filter-fields",
    "-clip", `bbox=${LAND_BBOX.join(",")}`,
    "-clean", `gap-fill-area=${GAP_FILL_AREA}`,
    "-dissolve",
    "-explode",
    "-simplify", "weighted", `interval=${LAND_SIMPLIFY_INTERVAL_M}`, "keep-shapes",
    "-dissolve",
    ...geojson(join(OUT, "land.geojson")),
  );

  // Separate longitude bands keep island holes in independent polygons. MapLibre retains at
  // most 500 rings per polygon; one big polygon loses small Maldives islands at low zoom.
  const [west, south, east, north] = LAND_BBOX;
  await writeFile(
    join(WORK, "bbox.geojson"),
    JSON.stringify({
      type: "FeatureCollection",
      features: Array.from({ length: OCEAN_BAND_COUNT }, (_, index) => {
        const left = west + (index * (east - west)) / OCEAN_BAND_COUNT;
        const right = west + ((index + 1) * (east - west)) / OCEAN_BAND_COUNT;
        return {
          type: "Feature",
          properties: {},
          geometry: {
            type: "Polygon",
            coordinates: [[[left, south], [right, south], [right, north], [left, north], [left, south]]],
          },
        };
      }),
    }),
  );

  // Derive both ocean mask and regional coastline directly from the dissolved physical land layer
  // so land fills, ocean masks and shoreline strokes align cleanly at every zoom.
  await mapshaper(
    "-i", join(WORK, "bbox.geojson"), join(OUT, "land.geojson"), "combine-files",
    "-erase", "target=bbox", "source=land",
    ...geojson(join(OUT, "ocean.geojson"), "bbox"),
    // Convert dissolved physical land boundaries to lines BEFORE clipping so the regional bbox
    // never introduces artificial straight edge lines.
    "-lines", "target=land",
    "-clip", `bbox=${COASTLINE_BBOX.join(",")}`, "target=land",
    "-filter-fields", "target=land",
    ...geojson(join(OUT, "coastline.geojson"), "land"),
  );

  const extraFilter = EXTRA_HEARTLAND_RIVERS.map((n) => `name == '${n}'`).join(" || ");
  const rawRiversPath = join(WORK, "rivers-raw.geojson");
  await mapshaper(
    join(CACHE, "ne_10m_rivers_lake_centerlines/ne_10m_rivers_lake_centerlines.shp"),
    "-clip", `bbox=${RIVER_BBOX.join(",")}`,
    "-filter", `featurecla == 'River' && (scalerank <= ${MAX_RIVER_SCALERANK} || ${extraFilter})`,
    "-simplify", "weighted", RIVER_SIMPLIFY,
    "-filter-fields", "name,scalerank",
    ...geojson(rawRiversPath),
  );
  await enrichRivers(rawRiversPath, join(OUT, "rivers.geojson"));
}

async function report() {
  for (const file of OUTPUT_FILES) {
    const { size } = await stat(join(OUT, file));
    console.log(`${file.padEnd(24)} ${(size / 1024).toFixed(0).padStart(5)} KB`);
  }
}

await fetchSources();
await buildMapshaperLayers();
await report();
