/**
 * Builds the static map layers in public/geo/ from public source data.
 *
 *   bun run build:geo
 *
 * Sources are downloaded once into .cache/geo/ and reused on later runs.
 *
 * Boundary authority: state polygons come from DataMeet `States/Admin2`, which follows India's
 * official external boundary (full J&K and Ladakh including Gilgit-Baltistan and Aksai Chin, and
 * all of Arunachal Pradesh). Its dissolved outline was compared with the Survey of India outline
 * in DataMeet `Country/india-soi.geojson` (Survey of India data as digitised by DataMeet): the net
 * area differs by about 0.07% and the two outlines disagree on about 0.4% of the area in total.
 * That residual is coastal slivers (Rann of Kachchh, Lakshadweep, deltas), not the northern claim
 * lines. The map deliberately has one version of the boundary: no dashed "disputed" styling and
 * no neighbouring-country borders or labels. The neighbour layer is plain land fill drawn beneath
 * the states, which cover the whole official extent.
 *
 * Output layers:
 *   states.geojson         36 states/UTs with numeric ids, `name` and `colorIndex`
 *   india-outline.geojson  states dissolved into the national outline
 *   land.geojson           surrounding land (Natural Earth), context only
 *   ocean.geojson          world minus (states + land); hides relief outside the land data
 *   rivers.geojson         major rivers (Natural Earth)
 *   state-labels.json      label anchor and first zoom level per state
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import polylabel from "polylabel";
import { neighbors as findNeighbors } from "topojson-client";
import { topology } from "topojson-server";
import type { GeometryCollection } from "topojson-specification";
import { colorGraph } from "../lib/color-states";

const ROOT = resolve(import.meta.dir, "..");
const CACHE = join(ROOT, ".cache/geo");
const WORK = join(CACHE, "work");
const OUT = join(ROOT, "public/geo");
const MAPSHAPER = join(ROOT, "node_modules/.bin/mapshaper");

const EXPECTED_STATE_COUNT = 36;
/** Fewer shared borders than this means topology detection failed, not that India has few borders. */
const MIN_STATE_BORDERS = 40;

/** [west, south, east, north]. Wider than the camera's maxBounds so panning never reveals an edge. */
const LAND_BBOX = [40, -12, 120, 52];
/**
 * The ocean polygon spans the world, not LAND_BBOX: the hillshade covers the whole planet, and
 * anything outside the land data must be painted over or raw relief of distant countries shows.
 */
const WORLD_BBOX = [-180, -85, 180, 85];
const RIVER_BBOX = [58, 2, 102, 40];
/**
 * State polygons are simplified in two independent parts. Rings smaller than SMALL_RING_AREA_KM2
 * (the atolls of Lakshadweep, small islands of Andaman & Nicobar and the Sundarbans) vanish under
 * the percentage used for large rings, so they get a gentle distance-based tolerance instead.
 * Together the parts keep states.geojson near 250 KB at 0.001° precision.
 */
const SMALL_RING_AREA_KM2 = 100;
/**
 * Simplifying the large and small parts separately leaves slivers where they meet (about 245 of
 * them), which would show as holes in the washes and as stray rings in the national outline.
 * Gaps below this area are filled; the legitimate enclaves are far larger.
 */
const GAP_FILL_AREA = "10km2";
const LARGE_RING_SIMPLIFY = "1.1%";
const SMALL_RING_TOLERANCE_M = 300;
const MAX_RIVER_SCALERANK = 7;
const RIVER_SIMPLIFY = "30%";

const DATAMEET = "https://raw.githubusercontent.com/datameet/maps/master/States";
const NATURAL_EARTH = "https://naciscdn.org/naturalearth";

/**
 * Display names where the dataset name is too long, abbreviated or out of date for a map label.
 * The dataset name stays the join key everywhere else (cities, tests); only the label changes.
 * Kerala became "Keralam" officially on 25 August 2026, after the boundary data was published.
 */
const LABEL_OVERRIDES: Record<string, string> = {
  Kerala: "Keralam",
  "Andaman & Nicobar": "Andaman & Nicobar Islands",
  "Dadra and Nagar Haveli and Daman and Diu": "Dadra & Nagar Haveli and Daman & Diu",
};

type StateProps = { name: string };
type StateFeature = Feature<Polygon | MultiPolygon, StateProps>;
type StateCollection = FeatureCollection<Polygon | MultiPolygon, StateProps>;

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

  for (const ext of ["shp", "shx", "dbf", "prj", "cpg"]) {
    const dest = join(CACHE, `Admin2.${ext}`);
    if (!existsSync(dest)) await download(`${DATAMEET}/Admin2.${ext}`, dest);
  }

  const naturalEarth = [
    { name: "ne_50m_land", scale: "50m" },
    { name: "ne_10m_rivers_lake_centerlines", scale: "10m" },
  ];
  for (const { name, scale } of naturalEarth) {
    const shp = join(CACHE, name, `${name}.shp`);
    if (existsSync(shp)) continue;
    const zip = join(CACHE, `${name}.zip`);
    await download(`${NATURAL_EARTH}/${scale}/physical/${name}.zip`, zip);
    await run(["unzip", "-oq", zip, "-d", join(CACHE, name)]);
  }
}

async function buildMapshaperLayers() {
  await rm(WORK, { recursive: true, force: true });
  await mkdir(WORK, { recursive: true });
  await mkdir(OUT, { recursive: true });

  const geojson = (path: string) => [`-o`, path, `format=geojson`, `precision=0.001`];

  // Mapshaper simplifies every layer that shares an arc dataset with the target, so the two
  // parts must be separate datasets (separate invocations) to take different settings.
  await mapshaper(
    join(CACHE, "Admin2.shp"),
    "-filter-fields", "ST_NM",
    "-rename-fields", "name=ST_NM",
    "-explode",
    "-each", `small = $.area < ${SMALL_RING_AREA_KM2}e6`,
    ...geojson(join(WORK, "parts.geojson")),
  );
  await mapshaper(
    join(WORK, "parts.geojson"),
    "-filter", "!small",
    "-simplify", "weighted", LARGE_RING_SIMPLIFY, "keep-shapes",
    "-filter-fields", "name",
    ...geojson(join(WORK, "large.geojson")),
  );
  await mapshaper(
    join(WORK, "parts.geojson"),
    "-filter", "small",
    "-simplify", "weighted", `interval=${SMALL_RING_TOLERANCE_M}`, "keep-shapes",
    "-filter-fields", "name",
    ...geojson(join(WORK, "small.geojson")),
  );
  await mapshaper(
    "-i", join(WORK, "large.geojson"), join(WORK, "small.geojson"), "combine-files",
    "-merge-layers", "target=large,small", "name=states",
    "-dissolve", "fields=name",
    "-clean", `gap-fill-area=${GAP_FILL_AREA}`,
    ...geojson(join(WORK, "states.geojson")),
  );

  await mapshaper(
    join(CACHE, "ne_50m_land/ne_50m_land.shp"),
    "-clip", `bbox=${LAND_BBOX.join(",")}`,
    "-filter-fields",
    ...geojson(join(WORK, "land.geojson")),
  );

  await mapshaper(
    join(WORK, "states.geojson"),
    "-dissolve",
    "-filter-fields",
    ...geojson(join(OUT, "india-outline.geojson")),
  );

  await mapshaper(
    join(CACHE, "ne_10m_rivers_lake_centerlines/ne_10m_rivers_lake_centerlines.shp"),
    "-clip", `bbox=${RIVER_BBOX.join(",")}`,
    "-filter", `featurecla == 'River' && scalerank <= ${MAX_RIVER_SCALERANK}`,
    "-simplify", "weighted", RIVER_SIMPLIFY,
    "-filter-fields", "name,scalerank",
    ...geojson(join(OUT, "rivers.geojson")),
  );

  // A property on the bbox makes mapshaper write a FeatureCollection instead of a bare
  // GeometryCollection. The coverage layer holds no attributes so the merge cannot conflict.
  const [west, south, east, north] = WORLD_BBOX;
  await writeFile(
    join(WORK, "bbox.geojson"),
    JSON.stringify({
      type: "Feature",
      properties: { name: "ocean" },
      geometry: {
        type: "Polygon",
        coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]],
      },
    }),
  );
  await mapshaper(
    "-i", join(WORK, "bbox.geojson"), join(WORK, "states.geojson"), join(WORK, "land.geojson"),
    "combine-files",
    "-filter-fields", "target=states,land",
    "-merge-layers", "target=states,land", "name=cover",
    "-dissolve", "target=cover",
    "-erase", "target=bbox", "source=cover",
    ...geojson(join(OUT, "ocean.geojson")).concat("target=bbox"),
  );

  await Bun.write(join(OUT, "land.geojson"), Bun.file(join(WORK, "land.geojson")));
}

/** Planar ring area in square degrees; used only to rank polygons, never as a real area. */
function ringArea(ring: number[][]): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(sum) / 2;
}

function polygonsOf(feature: StateFeature): number[][][][] {
  const { geometry } = feature;
  return geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
}

/** Larger states are named from a lower zoom; small UTs wait until there is room. */
function labelMinZoom(area: number): number {
  if (area >= 8) return 3.5;
  if (area >= 2) return 4.4;
  return 5.8;
}

async function finishStates() {
  const states: StateCollection = JSON.parse(
    await readFile(join(WORK, "states.geojson"), "utf8"),
  );
  const names = states.features.map((f) => f.properties.name);

  if (states.features.length !== EXPECTED_STATE_COUNT) {
    throw new Error(
      `Expected ${EXPECTED_STATE_COUNT} states/UTs, found ${states.features.length}: ${names.join(", ")}`,
    );
  }
  if (new Set(names).size !== names.length || names.some((n) => !n)) {
    throw new Error(`State names must be unique and non-empty: ${names.join(", ")}`);
  }

  const topo = topology({ states });
  const adjacency = findNeighbors((topo.objects.states as GeometryCollection).geometries);
  const borders = adjacency.reduce((sum, list) => sum + list.length, 0) / 2;
  if (borders < MIN_STATE_BORDERS) {
    throw new Error(
      `Found only ${borders} shared state borders (expected at least ${MIN_STATE_BORDERS}); ` +
        `shared edges are not matching after simplification`,
    );
  }
  const colors = colorGraph(adjacency);

  const labels = states.features.map((feature) => {
    const polygons = polygonsOf(feature);
    const area = polygons.reduce((sum, rings) => sum + ringArea(rings[0]), 0);
    const largest = polygons.reduce((a, b) => (ringArea(a[0]) >= ringArea(b[0]) ? a : b));
    const [x, y] = polylabel(largest as [number, number][][], 0.01);
    const { name } = feature.properties;
    return { name, label: LABEL_OVERRIDES[name] ?? name, coordinates: [x, y], minZoom: labelMinZoom(area) };
  });

  const out: StateCollection = {
    type: "FeatureCollection",
    features: states.features.map((feature, id) => ({
      ...feature,
      id,
      properties: { name: feature.properties.name, colorIndex: colors[id] },
    })),
  };
  await writeFile(join(OUT, "states.geojson"), JSON.stringify(out));
  await writeFile(join(OUT, "state-labels.json"), JSON.stringify(labels));
}

async function report() {
  const files = [
    "states.geojson", "india-outline.geojson", "land.geojson",
    "ocean.geojson", "rivers.geojson", "state-labels.json",
  ];
  for (const file of files) {
    const { size } = await stat(join(OUT, file));
    console.log(`${file.padEnd(24)} ${(size / 1024).toFixed(0).padStart(5)} KB`);
  }
}

await fetchSources();
await buildMapshaperLayers();
await finishStates();
await report();
