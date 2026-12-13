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
 *   land.geojson       worldwide continuous physical land cover (incl. subcontinent & islands)
 *   ocean.geojson      banded worldwide ocean mask; hides terrain relief outside land
 *   coastline.geojson  single-geometry regional physical shoreline lines, zero inland seams
 *   rivers.geojson     major rivers of the subcontinent and surroundings (Natural Earth)
 */
import { existsSync } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const CACHE = join(ROOT, ".cache/geo");
const WORK = join(CACHE, "work");
const OUT = join(ROOT, "public/geo");
const MAPSHAPER = join(ROOT, "node_modules/.bin/mapshaper");

/** [west, south, east, north]. Ocean coverage reaches the Web Mercator latitude limits. */
const WORLD_BBOX = [-180, -85, 180, 85] as const;
const OCEAN_BAND_COUNT = 32;
const COASTLINE_BBOX = [36, -20, 128, 54] as const;
const RIVER_BBOX = [58, -1, 102, 40] as const;

/** Seals any sub-10 km2 frontier slivers when dissolving countries into continuous physical land. */
const GAP_FILL_AREA = "10km2";
/** Exploding before weighted simplification lets keep-shapes preserve every island & atoll. */
const LAND_SIMPLIFY_INTERVAL_M = 1100;
const GEOJSON_PRECISION = "0.001";
const MAX_RIVER_SCALERANK = 7;
const RIVER_SIMPLIFY = "30%";

const NATURAL_EARTH = "https://naciscdn.org/naturalearth";

const OUTPUT_FILES = [
  "land.geojson",
  "ocean.geojson",
  "coastline.geojson",
  "rivers.geojson",
] as const;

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

  // Dissolve all 1:10m countries into continuous physical land, explode so keep-shapes protects
  // every individual island/atoll during simplification, then re-dissolve into one geometry.
  await mapshaper(
    join(CACHE, "ne_10m_admin_0_countries/ne_10m_admin_0_countries.shp"),
    "-filter-fields",
    "-clean", `gap-fill-area=${GAP_FILL_AREA}`,
    "-dissolve",
    "-explode",
    "-simplify", "weighted", `interval=${LAND_SIMPLIFY_INTERVAL_M}`, "keep-shapes",
    "-dissolve",
    ...geojson(join(OUT, "land.geojson")),
  );

  // Separate longitude bands keep island holes in independent polygons. MapLibre retains at
  // most 500 rings per polygon; one world polygon loses small Maldives islands at low zoom.
  const [west, south, east, north] = WORLD_BBOX;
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

  await mapshaper(
    join(CACHE, "ne_10m_rivers_lake_centerlines/ne_10m_rivers_lake_centerlines.shp"),
    "-clip", `bbox=${RIVER_BBOX.join(",")}`,
    "-filter", `featurecla == 'River' && scalerank <= ${MAX_RIVER_SCALERANK}`,
    "-simplify", "weighted", RIVER_SIMPLIFY,
    "-filter-fields", "name,scalerank",
    ...geojson(join(OUT, "rivers.geojson")),
  );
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
