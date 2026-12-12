/**
 * Builds the static map layers in public/geo/ from public source data.
 *
 *   bun run build:geo
 *
 * Sources are downloaded once into .cache/geo/ and reused on later runs.
 *
 * Boundary authority: state polygons come from DataMeet `States/Admin2`, which follows India's
 * official external boundary (full J&K and Ladakh including Gilgit-Baltistan and Aksai Chin, and
 * all of Arunachal Pradesh). The territorial extent matches the Survey of India political map;
 * displayed linework is generalized from DataMeet rather than an official Survey of India vector.
 * Neighbouring countries use Natural Earth, erased against this Indian outline to avoid
 * overlapping claims. National borders are drawn without dashed disputed-boundary styling.
 *
 * Output layers:
 *   states.geojson         36 states/UTs with numeric ids, `name` and `colorIndex`
 *   india-outline.geojson  states dissolved into the national outline
 *   countries.geojson     eight countries with numeric ids, names, codes and colour indices
 *   country-labels.json   country label anchors
 *   land.geojson           surrounding land (Natural Earth), context only
 *   ocean.geojson          world minus continuous physical land cover; hides relief outside land
 *   coastline.geojson      continuous physical shoreline lines (regional extent), zero inland seams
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
const NEIGHBOUR_CODES = ["PAK", "AFG", "BTN", "NPL", "BGD", "LKA", "MDV"];
/** Fewer shared borders than this means topology detection failed, not that India has few borders. */
const MIN_STATE_BORDERS = 40;

/** [west, south, east, north]. Ocean coverage reaches the Web Mercator latitude limits. */
const WORLD_BBOX = [-180, -85, 180, 85];
const OCEAN_BAND_COUNT = 32;
const COASTLINE_BBOX = [36, -20, 128, 54];
const RIVER_BBOX = [58, -1, 102, 40];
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
    { name: "ne_10m_rivers_lake_centerlines", scale: "10m", category: "physical" },
    { name: "ne_10m_admin_0_countries", scale: "10m", category: "cultural" },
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
    join(CACHE, "ne_10m_admin_0_countries/ne_10m_admin_0_countries.shp"),
    "-rename-fields", "name=ADMIN,code=ADM0_A3",
    "-filter-fields", "name,code",
    // Simplify one shared topology so country and context coastlines agree at every zoom.
    "-simplify", "weighted", "interval=300", "keep-shapes",
    ...geojson(join(WORK, "country-source.geojson")),
  );
  await mapshaper(
    join(WORK, "country-source.geojson"),
    "-filter", `!${JSON.stringify(["IND", ...NEIGHBOUR_CODES])}.includes(code)`,
    "-dissolve",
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
    join(WORK, "states.geojson"),
    "-dissolve",
    "-each", "name = 'India'; code = 'IND'",
    ...geojson(join(WORK, "india-country.geojson")),
  );
  await mapshaper(
    join(WORK, "country-source.geojson"),
    "-filter", `${JSON.stringify(NEIGHBOUR_CODES)}.includes(code)`,
    "-erase", join(OUT, "india-outline.geojson"),
    ...geojson(join(WORK, "neighbours.geojson")),
  );
  await mapshaper(
    "-i", join(WORK, "india-country.geojson"), join(WORK, "neighbours.geojson"), "combine-files",
    "-merge-layers", "name=countries",
    ...geojson(join(WORK, "countries.geojson")),
  );

  await mapshaper(
    join(CACHE, "ne_10m_rivers_lake_centerlines/ne_10m_rivers_lake_centerlines.shp"),
    "-clip", `bbox=${RIVER_BBOX.join(",")}`,
    "-filter", `featurecla == 'River' && scalerank <= ${MAX_RIVER_SCALERANK}`,
    "-simplify", "weighted", RIVER_SIMPLIFY,
    "-filter-fields", "name,scalerank",
    ...geojson(join(OUT, "rivers.geojson")),
  );

  // Separate longitude bands keep island holes in independent polygons. MapLibre retains at
  // most 500 rings per polygon; one world polygon loses small Maldives islands at low zoom.
  // The coverage layer holds no attributes so the merge cannot conflict.
  const [west, south, east, north] = WORLD_BBOX;
  await writeFile(
    join(WORK, "bbox.geojson"),
    JSON.stringify({
      type: "FeatureCollection",
      features: Array.from({ length: OCEAN_BAND_COUNT }, (_, index) => {
        const left = west + index * (east - west) / OCEAN_BAND_COUNT;
        const right = west + (index + 1) * (east - west) / OCEAN_BAND_COUNT;
        return {
          type: "Feature",
          properties: { name: "ocean" },
          geometry: {
            type: "Polygon",
            coordinates: [[[left, south], [right, south], [right, north], [left, north], [left, south]]],
          },
        };
      }),
    }),
  );
  // Build a continuous physical land cover from the full Natural Earth world topology merged with
  // DataMeet's India outline so inland political frontier differences never create ocean slivers.
  await mapshaper(
    "-i", join(WORK, "bbox.geojson"), join(WORK, "country-source.geojson"), join(WORK, "india-country.geojson"),
    "combine-files",
    "-filter-fields", "target=country-source,india-country",
    "-merge-layers", "target=country-source,india-country", "name=cover",
    "-dissolve", "target=cover",
    "-erase", "target=bbox", "source=cover",
    ...geojson(join(OUT, "ocean.geojson")).concat("target=bbox"),
    // Convert dissolved physical land boundaries to lines BEFORE clipping so the regional bbox
    // never introduces artificial straight edge lines.
    "-lines", "target=cover",
    "-clip", `bbox=${COASTLINE_BBOX.join(",")}`, "target=cover",
    ...geojson(join(OUT, "coastline.geojson")).concat("target=cover"),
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
    "ocean.geojson", "coastline.geojson", "rivers.geojson",
    "state-labels.json", "countries.geojson", "country-labels.json",
  ];
  for (const file of files) {
    const { size } = await stat(join(OUT, file));
    console.log(`${file.padEnd(24)} ${(size / 1024).toFixed(0).padStart(5)} KB`);
  }
}

async function finishCountries() {
  const countries: FeatureCollection<Polygon | MultiPolygon, { name: string; code: string }> = JSON.parse(
    await readFile(join(WORK, "countries.geojson"), "utf8"),
  );
  const codes = countries.features.map((feature) => feature.properties.code);
  const expected = ["IND", ...NEIGHBOUR_CODES];
  if (codes.length !== expected.length || expected.some((code) => !codes.includes(code))) {
    throw new Error(`Expected countries ${expected.join(", ")}; found ${codes.join(", ")}`);
  }
  const topo = topology({ countries });
  const colors = colorGraph(findNeighbors((topo.objects.countries as GeometryCollection).geometries));
  const labels = countries.features.map((feature) => {
    const largest = polygonsOf(feature).reduce((a, b) => (ringArea(a[0]) >= ringArea(b[0]) ? a : b));
    return {
      name: feature.properties.name,
      coordinates: polylabel(largest as [number, number][][], 0.001).slice(0, 2),
    };
  });
  await writeFile(join(OUT, "countries.geojson"), JSON.stringify({
    type: "FeatureCollection",
    features: countries.features.map((feature, id) => ({
      ...feature, id, properties: { ...feature.properties, colorIndex: colors[id] },
    })),
  }));
  await writeFile(join(OUT, "country-labels.json"), JSON.stringify(labels));
}

await fetchSources();
await buildMapshaperLayers();
await finishStates();
await finishCountries();
await report();
