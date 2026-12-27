import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { REGION_BOUNDS } from "./camera";
import coverageManifest from "./terrain-coverage.json";
import midCoverageManifest from "./terrain-mid-coverage.json";
import { TERRAIN_BOUNDS, TERRAIN_PATH, TERRAIN_TILE_EXTENSION, type TerrainTile } from "./terrain";

/** Subcontinent mid-zoom hillshade envelope covering India, Himalayas, Sri Lanka, Pakistan, Nepal, Bangladesh. */
export const TERRAIN_MID_BOUNDS: [number, number, number, number] = [64, 5, 98, 37];

/** Mid-zoom hillshade zoom range (Mapzen Terrarium z7–z8). */
export const TERRAIN_MID_MIN_ZOOM = 7;
export const TERRAIN_MID_MAX_ZOOM = 8;

/** Supplemental local hillshade zoom level (Mapzen Terrarium z10 ~140m/px). */
export const TERRAIN_DETAIL_ZOOM = 10;

/** Half-width buffer around every mapped site coordinate in degrees (both axes). */
export const TERRAIN_DETAIL_PAD_DEG = 0.25;

/** Sanchi focal coordinates ([lng, lat] = 77.74°E, 23.48°N); retains full 3x3 neighborhood. */
export const SANCHI_DETAIL_CENTER: readonly [number, number] = [77.74, 23.48];

/**
 * Empty data URI returned for uncovered z7/z8/z10 gap tiles. MapLibre 6 decodes a zero-byte image
 * response as `{ data: null }`, marking the `raster-dem` tile loaded with no DEM so it neither
 * hits the network nor backfills a fake 0m cliff seam into neighboring real DEM tiles.
 */
export const TERRAIN_EMPTY_TILE_URL = "data:application/octet-stream;base64,";

/** Tiny inset in tile units so MapLibre TileBounds floor/ceil never spills outside covered bounds. */
const BOUNDS_TILE_EPSILON = 1e-4;
const MAX_MERCATOR_LAT = 85.0511;

const ESCAPED_TERRAIN_PATH = TERRAIN_PATH.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TERRAIN_TILE_URL_RE = new RegExp(
  `^(?:https?:\\/\\/[^/?#]+)?${ESCAPED_TERRAIN_PATH}\\/((\\d+)\\/\\d+\\/\\d+)\\.${TERRAIN_TILE_EXTENSION}(?:[?#].*)?$`,
);

export type LandPolygonsInput =
  | FeatureCollection<Polygon | MultiPolygon>
  | readonly number[][][][];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lngToTileX(longitude: number, z: number): number {
  const count = 2 ** z;
  const clamped = clamp(longitude, -180, 180);
  return clamp(Math.floor(((clamped + 180) / 360) * count), 0, count - 1);
}

function latToTileY(latitude: number, z: number): number {
  const count = 2 ** z;
  const clamped = clamp(latitude, -MAX_MERCATOR_LAT, MAX_MERCATOR_LAT);
  const radians = (clamped * Math.PI) / 180;
  const y = Math.floor(((1 - Math.asinh(Math.tan(radians)) / Math.PI) * count) / 2);
  return clamp(y, 0, count - 1);
}

function tileXToLng(x: number, z: number): number {
  return (x / 2 ** z) * 360 - 180;
}

function tileYToLat(y: number, z: number): number {
  const n = Math.PI * (1 - (2 * y) / 2 ** z);
  return (Math.atan(Math.sinh(n)) * 180) / Math.PI;
}

export function parseDetailTileKey(key: string): TerrainTile {
  const match = key.match(/^(\d+)\/(\d+)\/(\d+)$/);
  if (!match) throw new Error(`Invalid terrain detail tile key: ${key}`);
  return { z: Number(match[1]), x: Number(match[2]), y: Number(match[3]) };
}

function compareTileKeys(a: string, b: string): number {
  const ta = parseDetailTileKey(a);
  const tb = parseDetailTileKey(b);
  return ta.z - tb.z || ta.x - tb.x || ta.y - tb.y;
}

type IndexedPolygon = {
  rings: number[][][];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

function extractPolygons(input: LandPolygonsInput, clipBounds: readonly [number, number, number, number]): IndexedPolygon[] {
  const rawPolygons: readonly number[][][][] = "features" in input
    ? input.features.flatMap((feature) =>
        feature.geometry.type === "Polygon"
          ? [feature.geometry.coordinates]
          : feature.geometry.coordinates,
      )
    : input;

  const [clipWest, clipSouth, clipEast, clipNorth] = clipBounds;
  const indexed: IndexedPolygon[] = [];
  for (const rings of rawPolygons) {
    const outer = rings[0];
    if (!outer || outer.length < 3) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of outer) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (maxX >= clipWest && minX <= clipEast && maxY >= clipSouth && minY <= clipNorth) {
      indexed.push({ rings, minX, maxX, minY, maxY });
    }
  }
  return indexed;
}

function pointInRing(px: number, py: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx1: number,
  ry1: number,
  rx2: number,
  ry2: number,
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - rx1, rx2 - x1, y1 - ry1, ry2 - y1];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

function tileIntersectsLand(
  west: number,
  south: number,
  east: number,
  north: number,
  polygons: readonly IndexedPolygon[],
): boolean {
  const cx = (west + east) / 2;
  const cy = (south + north) / 2;
  for (const poly of polygons) {
    if (poly.maxX < west || poly.minX > east || poly.maxY < south || poly.minY > north) continue;
    for (const ring of poly.rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        if (
          segmentIntersectsRect(
            ring[j][0],
            ring[j][1],
            ring[i][0],
            ring[i][1],
            west,
            south,
            east,
            north,
          )
        ) {
          return true;
        }
      }
    }
    if (
      pointInRing(cx, cy, poly.rings[0]) &&
      !poly.rings.slice(1).some((hole) => pointInRing(cx, cy, hole))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Computes the deterministic, deduplicated, sorted mid-zoom tile-key list:
 * - All z7 tiles covering `TERRAIN_MID_BOUNDS` with a 1-tile edge margin (~240 tiles).
 * - All z8 tiles covering `REGION_BOUNDS`, filtered (when `landPolygons` is supplied) to tiles
 *   intersecting land plus a 1-tile coastal buffer inside `REGION_BOUNDS` (~464 tiles).
 */
export function computeMidTileKeys(landPolygons?: LandPolygonsInput): string[] {
  const keys = new Set<string>();

  // z7: full TERRAIN_MID_BOUNDS with 1-tile margin for hillshade edge sampling.
  const z7 = TERRAIN_MID_MIN_ZOOM;
  const z7Count = 2 ** z7;
  const [midWest, midSouth, midEast, midNorth] = TERRAIN_MID_BOUNDS;
  const minX7 = Math.max(0, lngToTileX(midWest, z7) - 1);
  const maxX7 = Math.min(z7Count - 1, lngToTileX(midEast, z7) + 1);
  const minY7 = Math.max(0, latToTileY(midNorth, z7) - 1);
  const maxY7 = Math.min(z7Count - 1, latToTileY(midSouth, z7) + 1);
  for (let x = minX7; x <= maxX7; x++) {
    for (let y = minY7; y <= maxY7; y++) {
      keys.add(`${z7}/${x}/${y}`);
    }
  }

  // z8: REGION_BOUNDS filtered to land-intersecting tiles + 1-tile coastal buffer.
  const z8 = TERRAIN_MID_MAX_ZOOM;
  const [regWest, regSouth, regEast, regNorth] = REGION_BOUNDS;
  const minX8 = lngToTileX(regWest, z8);
  const maxX8 = lngToTileX(regEast, z8);
  const minY8 = latToTileY(regNorth, z8);
  const maxY8 = latToTileY(regSouth, z8);

  if (!landPolygons) {
    for (let x = minX8; x <= maxX8; x++) {
      for (let y = minY8; y <= maxY8; y++) {
        keys.add(`${z8}/${x}/${y}`);
      }
    }
  } else {
    const indexed = extractPolygons(landPolygons, REGION_BOUNDS);
    for (let x = minX8; x <= maxX8; x++) {
      for (let y = minY8; y <= maxY8; y++) {
        const west = tileXToLng(x, z8);
        const east = tileXToLng(x + 1, z8);
        const north = tileYToLat(y, z8);
        const south = tileYToLat(y + 1, z8);
        if (!tileIntersectsLand(west, south, east, north, indexed)) continue;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= minX8 && nx <= maxX8 && ny >= minY8 && ny <= maxY8) {
              keys.add(`${z8}/${nx}/${ny}`);
            }
          }
        }
      }
    }
  }

  return Array.from(keys).sort(compareTileKeys);
}

/**
 * Computes the deterministic, deduplicated, sorted sparse z10 tile-key list covering
 * ±0.25° around every mapped coordinate plus the original 3x3 grid around Sanchi.
 */
export function computeDetailTileKeys(
  coordinates: readonly (readonly [number, number])[],
): string[] {
  const keys = new Set<string>();
  const z = TERRAIN_DETAIL_ZOOM;
  const count = 2 ** z;

  for (const [lng, lat] of coordinates) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    const minX = lngToTileX(lng - TERRAIN_DETAIL_PAD_DEG, z);
    const maxX = lngToTileX(lng + TERRAIN_DETAIL_PAD_DEG, z);
    const minY = latToTileY(lat + TERRAIN_DETAIL_PAD_DEG, z);
    const maxY = latToTileY(lat - TERRAIN_DETAIL_PAD_DEG, z);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        keys.add(`${z}/${x}/${y}`);
      }
    }
  }

  // Always retain the original 3x3 z10 neighborhood around Sanchi.
  const [sanchiLng, sanchiLat] = SANCHI_DETAIL_CENTER;
  const cx = lngToTileX(sanchiLng, z);
  const cy = latToTileY(sanchiLat, z);
  for (let x = Math.max(0, cx - 1); x <= Math.min(count - 1, cx + 1); x++) {
    for (let y = Math.max(0, cy - 1); y <= Math.min(count - 1, cy + 1); y++) {
      keys.add(`${z}/${x}/${y}`);
    }
  }

  return Array.from(keys).sort(compareTileKeys);
}

/** Checked-in mid-zoom z7–z8 tile keys loaded by the browser without bundling land.geojson. */
export const TERRAIN_MID_TILE_KEYS: readonly string[] = midCoverageManifest;

export const TERRAIN_MID_TILE_SET: ReadonlySet<string> = new Set(TERRAIN_MID_TILE_KEYS);

/** Returns the committed mid-zoom z7–z8 tiles from the checked-in coverage manifest. */
export function terrainMidTiles(): TerrainTile[] {
  return TERRAIN_MID_TILE_KEYS.map(parseDetailTileKey);
}

/**
 * Single geographic bounding box `[west, south, east, north]` tightly enclosing the mid-zoom
 * tiles (falling back to `TERRAIN_MID_BOUNDS` when the manifest is empty).
 */
export function terrainMidCoverageBounds(
  tiles: readonly TerrainTile[] = terrainMidTiles(),
): [number, number, number, number] {
  if (tiles.length === 0) return TERRAIN_MID_BOUNDS;
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const tile of tiles) {
    const tWest = tileXToLng(tile.x + BOUNDS_TILE_EPSILON, tile.z);
    const tEast = tileXToLng(tile.x + 1 - BOUNDS_TILE_EPSILON, tile.z);
    const tNorth = tileYToLat(tile.y + BOUNDS_TILE_EPSILON, tile.z);
    const tSouth = tileYToLat(tile.y + 1 - BOUNDS_TILE_EPSILON, tile.z);
    if (tWest < west) west = tWest;
    if (tSouth < south) south = tSouth;
    if (tEast > east) east = tEast;
    if (tNorth > north) north = tNorth;
  }
  return [west, south, east, north];
}

export const TERRAIN_MID_COVERAGE_BOUNDS: [number, number, number, number] =
  terrainMidCoverageBounds();

/** Checked-in sparse z10 tile keys loaded by the browser without bundling catalogue.json. */
export const TERRAIN_DETAIL_TILE_KEYS: readonly string[] = coverageManifest;

export const TERRAIN_DETAIL_TILE_SET: ReadonlySet<string> = new Set(TERRAIN_DETAIL_TILE_KEYS);

/** Returns the committed supplemental z10 tiles from the checked-in coverage manifest. */
export function terrainDetailTiles(): TerrainTile[] {
  return TERRAIN_DETAIL_TILE_KEYS.map(parseDetailTileKey);
}

/**
 * Single geographic bounding box `[west, south, east, north]` enclosing the sparse z10 coverage,
 * inset slightly inside outer tile edges so MapLibre never probes beyond the coverage envelope.
 */
export function terrainDetailBounds(
  tiles: readonly TerrainTile[] = terrainDetailTiles(),
): [number, number, number, number] {
  if (tiles.length === 0) return TERRAIN_BOUNDS;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const tile of tiles) {
    if (tile.x < minX) minX = tile.x;
    if (tile.x > maxX) maxX = tile.x;
    if (tile.y < minY) minY = tile.y;
    if (tile.y > maxY) maxY = tile.y;
  }
  return [
    tileXToLng(minX + BOUNDS_TILE_EPSILON, TERRAIN_DETAIL_ZOOM),
    tileYToLat(maxY + 1 - BOUNDS_TILE_EPSILON, TERRAIN_DETAIL_ZOOM),
    tileXToLng(maxX + 1 - BOUNDS_TILE_EPSILON, TERRAIN_DETAIL_ZOOM),
    tileYToLat(minY + BOUNDS_TILE_EPSILON, TERRAIN_DETAIL_ZOOM),
  ];
}

export const TERRAIN_DETAIL_BOUNDS: [number, number, number, number] = terrainDetailBounds();

/**
 * MapLibre `transformRequest` hook for sparse z7/z8 and z10 relief: rewrites uncovered gap tile
 * URLs to an empty data URI so MapLibre marks them loaded without a DEM (no 404s, no network
 * request, and no 0m border-backfill cliff seam), while leaving z0–z6 base tiles and covered
 * tiles untouched.
 */
export function transformTerrainRequest(url: string): { url: string } {
  const match = url.match(TERRAIN_TILE_URL_RE);
  if (!match) return { url };
  const tileKey = match[1];
  const zoom = Number(match[2]);
  if (zoom >= TERRAIN_MID_MIN_ZOOM && zoom <= TERRAIN_MID_MAX_ZOOM) {
    return TERRAIN_MID_TILE_SET.has(tileKey) ? { url } : { url: TERRAIN_EMPTY_TILE_URL };
  }
  if (zoom === TERRAIN_DETAIL_ZOOM) {
    return TERRAIN_DETAIL_TILE_SET.has(tileKey) ? { url } : { url: TERRAIN_EMPTY_TILE_URL };
  }
  return { url };
}
