import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { FeatureCollection, GeometryCollection as GeoGeometryCollection, MultiPolygon, Polygon } from "geojson";
import { neighbors } from "topojson-client";
import { topology } from "topojson-server";
import type { GeometryCollection } from "topojson-specification";
import { CITIES } from "../data/cities";
import { STATE_WASHES } from "../lib/palette";
import { REGION_BOUNDS } from "../lib/camera";

type States = FeatureCollection<Polygon | MultiPolygon, { name: string; colorIndex: number }>;

const states: States = JSON.parse(
  readFileSync(join(import.meta.dir, "../public/geo/states.geojson"), "utf8"),
);
const countries: FeatureCollection<Polygon | MultiPolygon, { name: string; colorIndex: number; code: string }> = JSON.parse(
  readFileSync(join(import.meta.dir, "../public/geo/countries.geojson"), "utf8"),
);

function rings(geometry: Polygon | MultiPolygon): number[][][] {
  return geometry.type === "Polygon"
    ? geometry.coordinates
    : geometry.coordinates.flatMap((polygon) => polygon);
}

function insideRing(point: number[], ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > point[1] !== yj > point[1] && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function contains(point: number[], geometry: Polygon | MultiPolygon): boolean {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some(([outer, ...holes]) =>
    insideRing(point, outer) && !holes.some((hole) => insideRing(point, hole)),
  );
}

/** Distance in degrees from the point to the nearest vertex of the state's rings. */
function nearestVertex(point: number[], geometry: Polygon | MultiPolygon): number {
  let best = Infinity;
  for (const ring of rings(geometry)) {
    for (const [x, y] of ring) best = Math.min(best, Math.hypot(x - point[0], y - point[1]));
  }
  return best;
}

describe("states.geojson", () => {
  test("contains all 36 states and union territories with unique names", () => {
    expect(states.features).toHaveLength(36);
    expect(new Set(states.features.map((f) => f.properties.name)).size).toBe(36);
  });

  test("gives every state a numeric id and a valid wash index", () => {
    states.features.forEach((feature, index) => {
      expect(feature.id).toBe(index);
      expect(feature.properties.colorIndex).toBeGreaterThanOrEqual(0);
      expect(feature.properties.colorIndex).toBeLessThan(STATE_WASHES.length);
    });
  });

  test("never gives two bordering states the same wash", () => {
    const topo = topology({ states });
    const adjacency = neighbors((topo.objects.states as GeometryCollection).geometries);
    const borders = adjacency.reduce((sum, list) => sum + list.length, 0) / 2;
    expect(borders).toBeGreaterThan(40);
    adjacency.forEach((list, index) => {
      for (const other of list) {
        expect(states.features[index].properties.colorIndex).not.toBe(
          states.features[other].properties.colorIndex,
        );
      }
    });
  });
});

describe("cities", () => {
  const byName = new Map(states.features.map((f) => [f.properties.name, f]));

  test("have unique ids", () => {
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(CITIES.length);
  });

  test("name a state that exists in the boundary data", () => {
    for (const city of CITIES) {
      expect(byName.has(city.state), `${city.name}: unknown state "${city.state}"`).toBe(true);
    }
  });

  test("sit inside (or within 0.15 degrees of) their stated state", () => {
    // The tolerance absorbs coastlines and borders that the build simplifies.
    for (const city of CITIES) {
      const geometry = byName.get(city.state)!.geometry;
      const inside = contains(city.coordinates, geometry);
      const distance = inside ? 0 : nearestVertex(city.coordinates, geometry);
      expect(distance, `${city.name} is ${distance.toFixed(2)} degrees outside ${city.state}`).toBeLessThan(0.15);
    }
  });

  test("give every ancient name a Devanagari spelling", () => {
    for (const city of CITIES) {
      if (city.ancientName) {
        expect(city.ancientName.latin.length).toBeGreaterThan(0);
        expect(city.ancientName.devanagari).toMatch(/\p{Script=Devanagari}/u);
      }
    }
  });
});

describe("countries.geojson", () => {
  test("keeps every ocean polygon within MapLibre's 500-ring fill limit", () => {
    const ocean: FeatureCollection<Polygon | MultiPolygon> = JSON.parse(
      readFileSync(join(import.meta.dir, "../public/geo/ocean.geojson"), "utf8"),
    );
    for (const feature of ocean.features) {
      const polygons = feature.geometry.type === "Polygon" ? [feature.geometry.coordinates] : feature.geometry.coordinates;
      for (const polygon of polygons) expect(polygon.length).toBeLessThanOrEqual(500);
    }
  });

  test("keeps the ocean outside Malé and removes coarse background land beyond Sri Lanka's coastline", () => {
    const ocean: FeatureCollection<Polygon | MultiPolygon> = JSON.parse(
      readFileSync(join(import.meta.dir, "../public/geo/ocean.geojson"), "utf8"),
    );
    const land: GeoGeometryCollection = JSON.parse(
      readFileSync(join(import.meta.dir, "../public/geo/land.geojson"), "utf8"),
    );
    const male = [73.5044, 4.1747];
    const offJaffna = [80.14134, 9.48869];
    expect(ocean.features.some((feature) => contains(male, feature.geometry))).toBe(false);
    expect(ocean.features.some((feature) => contains(offJaffna, feature.geometry))).toBe(true);
    expect(land.geometries.some((geometry) => contains(offJaffna, geometry as Polygon | MultiPolygon))).toBe(false);
    expect(countries.features.some((feature) => contains(male, feature.geometry))).toBe(true);
  });

  test("covers all eight countries within the regional camera bounds, including Maldives' southern islands", () => {
    expect(countries.features.map((feature) => feature.properties.name).sort()).toEqual([
      "Afghanistan", "Bangladesh", "Bhutan", "India", "Maldives", "Nepal", "Pakistan", "Sri Lanka",
    ]);
    const [west, south, east, north] = REGION_BOUNDS;
    for (const feature of countries.features) {
      expect(feature.properties.colorIndex).toBeGreaterThanOrEqual(0);
      expect(feature.properties.colorIndex).toBeLessThan(STATE_WASHES.length);
      const coordinates = rings(feature.geometry).flat();
      expect(Math.min(...coordinates.map(([x]) => x))).toBeGreaterThanOrEqual(west);
      expect(Math.max(...coordinates.map(([x]) => x))).toBeLessThanOrEqual(east);
      expect(Math.min(...coordinates.map(([, y]) => y))).toBeGreaterThanOrEqual(south);
      expect(Math.max(...coordinates.map(([, y]) => y))).toBeLessThanOrEqual(north);
    }
    const maldives = countries.features.find((feature) => feature.properties.code === "MDV")!;
    expect(rings(maldives.geometry).flat().some(([, latitude]) => latitude < -0.5)).toBe(true);
  });

  test("preserves the official Indian outline's boundary coordinates", () => {
    const outline: import("geojson").GeometryCollection = JSON.parse(
      readFileSync(join(import.meta.dir, "../public/geo/india-outline.geojson"), "utf8"),
    );
    const india = countries.features.find((feature) => feature.properties.code === "IND")!;
    // Polygon rings may begin at a different vertex after the country topology is joined.
    const boundary = (geometry: Polygon | MultiPolygon) => new Set(
      rings(geometry).map((ring) => JSON.stringify(ring.slice(0, -1).map((point) => point.join(",")).sort())),
    );
    expect(boundary(india.geometry)).toEqual(boundary(outline.geometries[0] as Polygon | MultiPolygon));
  });
});
