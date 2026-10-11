import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type {
  Feature,
  FeatureCollection,
  GeometryCollection,
  MultiPolygon,
  Polygon,
} from "geojson";

/**
 * The map must show India's official external boundary: all of J&K and Ladakh (including
 * Gilgit-Baltistan and Aksai Chin) and all of Arunachal Pradesh. These checks pin the shipped
 * data to that extent, so a data rebuild that drops a region fails here rather than in review.
 */

type Geometry = Polygon | MultiPolygon;
type States = FeatureCollection<Geometry, { name: string }>;

const readJson = <T>(file: string): T =>
  JSON.parse(readFileSync(join(import.meta.dir, "../public/geo", file), "utf8"));

const states = readJson<States>("states.geojson");
// With no attributes left, mapshaper writes the dissolved outline as a bare GeometryCollection.
const outline = readJson<GeometryCollection>("india-outline.geojson");

const polygonsOf = (geometry: Geometry): number[][][][] =>
  geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;

/** Spherical ring area in square metres (Chamberlain and Duquette). */
function ringArea(ring: number[][]): number {
  const R = 6_378_137;
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    sum +=
      ((x2 - x1) * Math.PI) / 180 *
      (2 + Math.sin((y1 * Math.PI) / 180) + Math.sin((y2 * Math.PI) / 180));
  }
  return Math.abs((sum * R * R) / 2);
}

const polygonArea = (rings: number[][][]): number =>
  ringArea(rings[0]) - rings.slice(1).reduce((sum, hole) => sum + ringArea(hole), 0);

function extent(feature: Feature<Geometry>) {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const polygon of polygonsOf(feature.geometry)) {
    for (const [x, y] of polygon[0]) {
      west = Math.min(west, x);
      east = Math.max(east, x);
      south = Math.min(south, y);
      north = Math.max(north, y);
    }
  }
  return { west, south, east, north };
}

const byName = (name: string) => {
  const feature = states.features.find((f) => f.properties.name === name);
  if (!feature) throw new Error(`No state named ${name} in states.geojson`);
  return feature;
};

function contains(geometry: Geometry, [x, y]: number[]): boolean {
  const inRing = (ring: number[][]) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  return polygonsOf(geometry).some(([outer, ...holes]) => inRing(outer) && !holes.some(inRing));
}

describe("official boundary extent", () => {
  test("retains the claimed northern territories and both ends of Arunachal Pradesh", () => {
    const regions = [
      { name: "Jammu & Kashmir", points: [[73.47, 34.37], [73.75, 33.15]] }, // Muzaffarabad, Mirpur
      { name: "Ladakh", points: [[74.29, 35.92], [75.63, 35.3], [79.5, 35.1]] }, // Gilgit, Skardu, Aksai Chin
      { name: "Arunachal Pradesh", points: [[91.87, 27.58], [97.02, 28.13]] }, // Tawang, Walong
    ];
    for (const { name, points } of regions) {
      for (const point of points) expect(contains(byName(name).geometry, point), `${name}: ${point}`).toBe(true);
    }
  });

  test("states total within 0.3% of India's official area of 3,287,263 km2", () => {
    const km2 =
      states.features.reduce(
        (sum, f) => sum + polygonsOf(f.geometry).reduce((s, p) => s + polygonArea(p), 0),
        0,
      ) / 1e6;
    expect(Math.abs(km2 / 3_287_263 - 1)).toBeLessThan(0.003);
  });

  test("Ladakh spans Gilgit-Baltistan and Aksai Chin", () => {
    const { west, east, north } = extent(byName("Ladakh"));
    expect(west).toBeLessThan(72.7);
    expect(east).toBeGreaterThan(80);
    expect(north).toBeGreaterThan(36.9);
  });

  test("Arunachal Pradesh reaches the full north-eastern border", () => {
    const { east, north } = extent(byName("Arunachal Pradesh"));
    expect(east).toBeGreaterThan(97.3);
    expect(north).toBeGreaterThan(29.3);
  });

  test("the national outline has no holes, so no gaps between states", () => {
    const polygons = outline.geometries.flatMap((g) => polygonsOf(g as Geometry));
    const holes = polygons.reduce((count, polygon) => count + polygon.length - 1, 0);
    expect(holes).toBe(0);
  });
});
