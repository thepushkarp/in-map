import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { neighbors } from "topojson-client";
import { topology } from "topojson-server";
import type { GeometryCollection } from "topojson-specification";
import { CITIES } from "../data/cities";
import { STATE_WASHES } from "../lib/palette";

type States = FeatureCollection<Polygon | MultiPolygon, { name: string; colorIndex: number }>;

const states: States = JSON.parse(
  readFileSync(join(import.meta.dir, "../public/geo/states.geojson"), "utf8"),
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
      const inside = rings(geometry).some((ring) => insideRing(city.coordinates, ring));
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
