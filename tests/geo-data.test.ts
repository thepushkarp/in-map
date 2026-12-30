import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type {
  FeatureCollection,
  LineString,
  MultiLineString,
  MultiPolygon,
  Polygon,
} from "geojson";
import { REGION_BOUNDS } from "../lib/camera";

type LandCollection = FeatureCollection<Polygon | MultiPolygon>;
type OceanCollection = FeatureCollection<Polygon | MultiPolygon>;
type CoastlineCollection = FeatureCollection<LineString | MultiLineString>;
type RiverCollection = FeatureCollection<
  LineString | MultiLineString,
  { name: string; scalerank: number }
>;

const GEO_DIR = join(import.meta.dir, "../public/geo");
const COASTLINE_BBOX = [36, -20, 128, 54] as const;
const RIVER_BBOX = [58, -1, 102, 40] as const;

const readGeo = <T>(file: string): T =>
  JSON.parse(readFileSync(join(GEO_DIR, file), "utf8")) as T;

const land = readGeo<LandCollection>("land.geojson");
const ocean = readGeo<OceanCollection>("ocean.geojson");
const coastline = readGeo<CoastlineCollection>("coastline.geojson");
const rivers = readGeo<RiverCollection>("rivers.geojson");

function polygonsOf(geometry: Polygon | MultiPolygon): number[][][][] {
  return geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
}

function ringsOf(geometry: Polygon | MultiPolygon): number[][][] {
  return polygonsOf(geometry).flat();
}

function linesOf(geometry: LineString | MultiLineString): number[][][] {
  return geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
}

function insideRing(point: readonly [number, number], ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (
      yi > point[1] !== yj > point[1] &&
      point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function contains(point: readonly [number, number], geometry: Polygon | MultiPolygon): boolean {
  return polygonsOf(geometry).some(
    ([outer, ...holes]) =>
      insideRing(point, outer) && !holes.some((hole) => insideRing(point, hole)),
  );
}

function collectionContains(
  point: readonly [number, number],
  collection: FeatureCollection<Polygon | MultiPolygon>,
): boolean {
  return collection.features.some((feature) => contains(point, feature.geometry));
}

function boundsOf(coords: Iterable<number[]>) {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of coords) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return { minLon, maxLon, minLat, maxLat };
}

describe("physical geo outputs", () => {
  test("ships only physical layers and removes obsolete political outputs", () => {
    for (const file of ["land.geojson", "ocean.geojson", "coastline.geojson", "rivers.geojson"]) {
      expect(existsSync(join(GEO_DIR, file)), `missing ${file}`).toBe(true);
    }
    for (const obsolete of [
      "states.geojson",
      "india-outline.geojson",
      "countries.geojson",
      "state-labels.json",
      "country-labels.json",
    ]) {
      expect(existsSync(join(GEO_DIR, obsolete)), `obsolete ${obsolete} still present`).toBe(false);
    }
  });

  test("keeps streamlined GeoJSON payloads within load-size budgets", () => {
    expect(statSync(join(GEO_DIR, "land.geojson")).size).toBeLessThan(3_200_000);
    expect(statSync(join(GEO_DIR, "ocean.geojson")).size).toBeLessThan(3_200_000);
    expect(statSync(join(GEO_DIR, "coastline.geojson")).size).toBeLessThan(650_000);
    expect(statSync(join(GEO_DIR, "rivers.geojson")).size).toBeLessThan(220_000);
    expect(existsSync(join(GEO_DIR, "india-states.geojson"))).toBe(true);
    expect(statSync(join(GEO_DIR, "india-states.geojson")).size).toBeLessThan(150_000);
    const indiaStates = readGeo<FeatureCollection<Polygon | MultiPolygon, { name: string }>>(
      "india-states.geojson",
    );
    expect(indiaStates.features).toHaveLength(36);
    const stateNames = new Set(indiaStates.features.map((f) => f.properties.name));
    expect(stateNames.has("Gujarat")).toBe(true);
    expect(stateNames.has("Madhya Pradesh")).toBe(true);
    expect(stateNames.has("Jammu and Kashmir")).toBe(true);
    expect(stateNames.has("Ladakh")).toBe(true);
  });
});

describe("land.geojson and ocean.geojson", () => {
  test("exports regional continuous physical land in a single dissolved feature", () => {
    expect(land.type).toBe("FeatureCollection");
    expect(land.features).toHaveLength(1);
    const { minLon, maxLon, minLat, maxLat } = boundsOf(
      land.features.flatMap((feature) => ringsOf(feature.geometry).flat()),
    );
    expect(minLon).toBeLessThanOrEqual(24);
    expect(maxLon).toBeGreaterThanOrEqual(144);
    expect(minLat).toBeLessThanOrEqual(-22);
    expect(maxLat).toBeGreaterThanOrEqual(58);
  });

  test("keeps ocean bands regional and within MapLibre's 500-ring fill limit", () => {
    expect(ocean.type).toBe("FeatureCollection");
    expect(ocean.features).toHaveLength(12);
    for (const feature of ocean.features) {
      for (const polygon of polygonsOf(feature.geometry)) {
        expect(polygon.length).toBeLessThanOrEqual(500);
      }
    }
    const { minLon, maxLon, minLat, maxLat } = boundsOf(
      ocean.features.flatMap((feature) => ringsOf(feature.geometry).flat()),
    );
    expect(minLon).toBe(24);
    expect(maxLon).toBe(144);
    expect(minLat).toBeLessThanOrEqual(-22);
    expect(maxLat).toBe(58);
  });

  test("covers the full subcontinent without inland political slivers", () => {
    const subcontinentPoints: readonly [string, readonly [number, number]][] = [
      ["Delhi", [77.21, 28.61]],
      ["Pataliputra", [85.14, 25.61]],
      ["Ujjain", [75.78, 23.18]],
      ["Ajanta", [75.7, 20.55]],
      ["Bengaluru", [77.59, 12.97]],
      ["Ladakh", [77.58, 34.15]],
      ["Kashmir", [74.8, 34.08]],
      ["Arunachal", [94.5, 28.0]],
      ["Thar frontier", [69.92, 27.5]],
      ["Indus plain", [74.35, 31.55]],
      ["Kabul", [69.17, 34.53]],
      ["Kathmandu", [85.32, 27.72]],
      ["Dhaka", [90.41, 23.81]],
    ];

    for (const [label, point] of subcontinentPoints) {
      expect(collectionContains(point, land), `${label} should be land`).toBe(true);
      expect(collectionContains(point, ocean), `${label} should not be ocean`).toBe(false);
    }
  });

  test("preserves regional islands and keeps open seas and Jaffna lagoon in ocean", () => {
    const islandPoints: readonly [string, readonly [number, number]][] = [
      ["Sri Lanka", [80.7, 7.8]],
      ["Malé", [73.5044, 4.1747]],
      ["Great Nicobar", [93.8, 7.0]],
    ];
    for (const [label, point] of islandPoints) {
      expect(collectionContains(point, land), `${label} should be land`).toBe(true);
      expect(collectionContains(point, ocean), `${label} should not be ocean`).toBe(false);
    }

    const landVertices = land.features.flatMap((feature) => ringsOf(feature.geometry).flat());
    expect(
      landVertices.some(([lon, lat]) => lon >= 72.5 && lon <= 74.0 && lat < -0.5),
      "southern Maldives atolls should be preserved",
    ).toBe(true);
    expect(
      landVertices.some(([lon, lat]) => lon >= 92.1 && lon <= 93.3 && lat >= 10.5 && lat <= 13.7),
      "Andaman islands should be preserved",
    ).toBe(true);

    const waterPoints: readonly [string, readonly [number, number]][] = [
      ["Arabian Sea", [68.0, 15.0]],
      ["Bay of Bengal", [88.0, 15.0]],
      ["off Jaffna", [80.14134, 9.48869]],
    ];
    for (const [label, point] of waterPoints) {
      expect(collectionContains(point, ocean), `${label} should be ocean`).toBe(true);
      expect(collectionContains(point, land), `${label} should not be land`).toBe(false);
    }
  });
});

describe("coastline.geojson", () => {
  test("exports a single regional physical shoreline geometry without bbox edge artifacts", () => {
    expect(coastline.type).toBe("FeatureCollection");
    expect(coastline.features).toHaveLength(1);

    const lines = linesOf(coastline.features[0].geometry);
    expect(lines.length).toBeGreaterThan(0);

    const [cWest, cSouth, cEast, cNorth] = COASTLINE_BBOX;
    const [rWest, rSouth, rEast, rNorth] = REGION_BOUNDS;
    const eps = 0.001;
    let hasRegionalVertex = false;

    for (const line of lines) {
      for (let i = 0; i < line.length; i++) {
        const [lon, lat] = line[i];
        expect(lon).toBeGreaterThanOrEqual(cWest - eps);
        expect(lon).toBeLessThanOrEqual(cEast + eps);
        expect(lat).toBeGreaterThanOrEqual(cSouth - eps);
        expect(lat).toBeLessThanOrEqual(cNorth + eps);
        if (lon >= rWest && lon <= rEast && lat >= rSouth && lat <= rNorth) {
          hasRegionalVertex = true;
        }
        if (i > 0) {
          const [prevLon, prevLat] = line[i - 1];
          const onVerticalEdge =
            (Math.abs(lon - cWest) < eps && Math.abs(prevLon - cWest) < eps) ||
            (Math.abs(lon - cEast) < eps && Math.abs(prevLon - cEast) < eps);
          const onHorizontalEdge =
            (Math.abs(lat - cSouth) < eps && Math.abs(prevLat - cSouth) < eps) ||
            (Math.abs(lat - cNorth) < eps && Math.abs(prevLat - cNorth) < eps);
          if (onVerticalEdge) expect(Math.abs(lat - prevLat)).toBeLessThan(0.01);
          if (onHorizontalEdge) expect(Math.abs(lon - prevLon)).toBeLessThan(0.01);
        }
      }
    }

    expect(hasRegionalVertex).toBe(true);
  });
});

describe("rivers.geojson", () => {
  test("preserves major subcontinental rivers and metadata within regional bounds", () => {
    expect(rivers.type).toBe("FeatureCollection");
    expect(rivers.features.length).toBeGreaterThanOrEqual(40);

    const names = new Set<string>();
    const [west, south, east, north] = RIVER_BBOX;
    const eps = 0.001;

    for (const feature of rivers.features) {
      expect(typeof feature.properties.name).toBe("string");
      expect(typeof feature.properties.scalerank).toBe("number");
      expect(feature.properties.scalerank).toBeLessThanOrEqual(9);
      names.add(feature.properties.name);

      const lines = linesOf(feature.geometry);
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        for (const [lon, lat] of line) {
          expect(lon).toBeGreaterThanOrEqual(west - eps);
          expect(lon).toBeLessThanOrEqual(east + eps);
          expect(lat).toBeGreaterThanOrEqual(south - eps);
          expect(lat).toBeLessThanOrEqual(north + eps);
        }
      }
    }

    for (const majorRiver of [
      "Ganges",
      "Yamuna",
      "Narmada",
      "Indus",
      "Brahmaputra",
      "Godävari",
      "Krishna",
      "Mahäna Nadï",
      "Betwa",
      "Son",
      "Ken",
    ]) {
      expect(names.has(majorRiver), `missing major river ${majorRiver}`).toBe(true);
    }

    const taperedFeatures = rivers.features.filter(
      (f) => typeof (f.properties as { taper?: number }).taper === "number",
    );
    expect(taperedFeatures.length).toBeGreaterThan(20);
  });
});
