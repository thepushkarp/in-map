// Bump the version when refreshing tile bytes; these URLs are cached as immutable assets.
export const TERRAIN_PATH = "/terrain/mapzen-v2";
export const TERRAIN_TILE_EXTENSION = "webp";
export const TERRAIN_TILE_URL = `${TERRAIN_PATH}/{z}/{x}/{y}.${TERRAIN_TILE_EXTENSION}`;
export const TERRAIN_MAX_ZOOM = 6;
export const TERRAIN_TILE_SIZE = 256;
export const TERRAIN_ENCODING = "terrarium" as const;

/** Relief covers the subcontinent and its surroundings; distant pan context stays flat. */
export const TERRAIN_BOUNDS: [number, number, number, number] = [30, -8, 136, 48];

/**
 * Default 3D vertical exaggeration tuned for country-scale pitched viewing of the Himalayas,
 * Deccan, and Western Ghats while keeping z6 Terrarium upsampling smooth at close site zoom.
 */
export const TERRAIN_EXAGGERATION = 2.4;

/** Softer vertical exaggeration at close site zoom so upsampled z6 DEM hills don't bulge like pillows. */
export const TERRAIN_CLOSE_EXAGGERATION = 1.15;

/** Zoom boundary where 3D terrain mesh transitions from country-scale relief to close-range site relief. */
export const TERRAIN_CLOSE_ZOOM_THRESHOLD = 8.5;

export function terrainExaggerationForZoom(zoom: number): number {
  return zoom >= TERRAIN_CLOSE_ZOOM_THRESHOLD ? TERRAIN_CLOSE_EXAGGERATION : TERRAIN_EXAGGERATION;
}

export type TerrainTile = { z: number; x: number; y: number };

/** Include one neighbouring tile on every side for hillshade's edge samples. */
export function terrainTiles(): TerrainTile[] {
  const [west, south, east, north] = TERRAIN_BOUNDS;
  const tiles: TerrainTile[] = [];
  for (let z = 0; z <= TERRAIN_MAX_ZOOM; z++) {
    const count = 2 ** z;
    const x = (longitude: number) => Math.floor(((longitude + 180) / 360) * count);
    const y = (latitude: number) => {
      const radians = (latitude * Math.PI) / 180;
      return Math.floor(((1 - Math.asinh(Math.tan(radians)) / Math.PI) * count) / 2);
    };
    for (let column = Math.max(0, x(west) - 1); column <= Math.min(count - 1, x(east) + 1); column++) {
      for (let row = Math.max(0, y(north) - 1); row <= Math.min(count - 1, y(south) + 1); row++) {
        tiles.push({ z, x: column, y: row });
      }
    }
  }
  return tiles;
}
