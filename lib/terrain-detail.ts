import coverageManifest from "./terrain-coverage.json";
import { TERRAIN_BOUNDS, TERRAIN_PATH, type TerrainTile } from "./terrain";

/** Supplemental local hillshade zoom level (Mapzen Terrarium z10 ~140m/px). */
export const TERRAIN_DETAIL_ZOOM = 10;

/** Half-width buffer around every mapped site coordinate in degrees (both axes). */
export const TERRAIN_DETAIL_PAD_DEG = 0.25;

/** Sanchi focal coordinates ([lng, lat] = 77.74°E, 23.48°N); retains full 3x3 neighborhood. */
export const SANCHI_DETAIL_CENTER: readonly [number, number] = [77.74, 23.48];

/**
 * Empty data URI returned for uncovered z10 gap tiles. MapLibre 6 decodes a zero-byte image
 * response as `{ data: null }`, marking the `raster-dem` tile loaded with no DEM so it neither
 * hits the network nor backfills a fake 0m cliff seam into neighboring real DEM tiles.
 */
export const TERRAIN_EMPTY_TILE_URL = "data:application/octet-stream;base64,";

/** Tiny inset in tile units so MapLibre TileBounds floor/ceil never spills outside covered bounds. */
const BOUNDS_TILE_EPSILON = 1e-4;
const MAX_MERCATOR_LAT = 85.0511;

const ESCAPED_TERRAIN_PATH = TERRAIN_PATH.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const DETAIL_TILE_URL_RE = new RegExp(
  `^(?:https?:\\/\\/[^/?#]+)?${ESCAPED_TERRAIN_PATH}\\/(${TERRAIN_DETAIL_ZOOM}\\/\\d+\\/\\d+)\\.png(?:[?#].*)?$`,
);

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
 * MapLibre `transformRequest` hook for sparse z10 relief: rewrites uncovered z10 tile URLs
 * inside the coverage bounding box to an empty data URI so MapLibre marks them loaded without
 * a DEM (no 404s, no network request, and no 0m border-backfill cliff seam).
 */
export function transformTerrainRequest(url: string): { url: string } {
  const match = url.match(DETAIL_TILE_URL_RE);
  if (!match) return { url };
  const tileKey = match[1];
  if (TERRAIN_DETAIL_TILE_SET.has(tileKey)) return { url };
  return { url: TERRAIN_EMPTY_TILE_URL };
}
