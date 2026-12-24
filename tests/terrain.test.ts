import { expect, spyOn, test } from "bun:test";
import type { HillshadeLayerSpecification, RasterDEMSourceSpecification } from "maplibre-gl";
import {
  HILLSHADE_DETAIL_LAYER,
  HILLSHADE_LAYER,
  RELIEF_DETAIL_DEM_SOURCE,
  SATELLITE_LAYER,
  SATELLITE_SOURCE,
  buildMapStyle,
  computeImageryBlend,
  satelliteOpacityExpression,
} from "../lib/map-style";
import { TERRAIN_PATH, terrainTiles } from "../lib/terrain";
import {
  SANCHI_DETAIL_CENTER,
  TERRAIN_DETAIL_BOUNDS,
  TERRAIN_DETAIL_PAD_DEG,
  TERRAIN_DETAIL_TILE_KEYS,
  TERRAIN_DETAIL_TILE_SET,
  TERRAIN_DETAIL_ZOOM,
  TERRAIN_EMPTY_TILE_URL,
  computeDetailTileKeys,
  parseDetailTileKey,
  terrainDetailTiles,
  transformTerrainRequest,
} from "../lib/terrain-detail";
import { fetchTerrainTile, validateTerrainPng } from "../scripts/fetch-terrain";

test("the committed snapshot contains every required terrain tile", async () => {
  const baseTiles = terrainTiles();
  const detailTiles = terrainDetailTiles();
  expect(baseTiles.length).toBe(502);
  expect(detailTiles.length).toBeGreaterThanOrEqual(9);
  expect(TERRAIN_DETAIL_TILE_SET.size).toBe(TERRAIN_DETAIL_TILE_KEYS.length);

  const tiles = [...baseTiles, ...detailTiles];
  expect(new Set(tiles.map(({ z, x, y }) => `${z}/${x}/${y}`)).size).toBe(tiles.length);
  for (const { z, x, y } of tiles) {
    expect(x).toBeGreaterThanOrEqual(0);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThan(2 ** z);
    expect(y).toBeLessThan(2 ** z);
    const path = `${import.meta.dir}/../public${TERRAIN_PATH}/${z}/${x}/${y}.png`;
    validateTerrainPng(new Uint8Array(await Bun.file(path).arrayBuffer()), path);
  }
});

test("computeDetailTileKeys covers ±0.25deg per site, retains Sanchi 3x3, deduplicates, and sorts", () => {
  const sampleCoords: [number, number][] = [
    [77.74, 23.48], // Sanchi
    [77.74, 23.48], // duplicate
    [83.021, 25.381], // Sarnath
    [75.703, 20.552], // Ajanta
  ];
  const keys = computeDetailTileKeys(sampleCoords);
  const reversed = computeDetailTileKeys([...sampleCoords].reverse());
  expect(keys).toEqual(reversed);
  expect(new Set(keys).size).toBe(keys.length);

  // Original Sanchi 3x3 neighborhood must always be preserved.
  for (const x of [732, 733, 734]) {
    for (const y of [442, 443, 444]) {
      expect(keys).toContain(`${TERRAIN_DETAIL_ZOOM}/${x}/${y}`);
    }
  }

  // Every sample coordinate's ±0.25deg corners must be covered.
  const keySet = new Set(keys);
  const z = TERRAIN_DETAIL_ZOOM;
  const worldSize = 2 ** z;
  const toX = (lng: number) => Math.floor(((lng + 180) / 360) * worldSize);
  const toY = (lat: number) =>
    Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * worldSize) / 2);
  for (const [lng, lat] of sampleCoords) {
    for (const dx of [-TERRAIN_DETAIL_PAD_DEG, TERRAIN_DETAIL_PAD_DEG]) {
      for (const dy of [-TERRAIN_DETAIL_PAD_DEG, TERRAIN_DETAIL_PAD_DEG]) {
        expect(keySet.has(`${z}/${toX(lng + dx)}/${toY(lat + dy)}`)).toBe(true);
      }
    }
  }
});

test("transformTerrainRequest rewrites missing z10 gaps to an empty no-data URI and leaves covered tiles & other zooms untouched", () => {
  expect(TERRAIN_EMPTY_TILE_URL).toBe("data:application/octet-stream;base64,");

  const coveredKey = TERRAIN_DETAIL_TILE_KEYS[0];
  expect(coveredKey).toBeDefined();
  const coveredRel = `${TERRAIN_PATH}/${coveredKey}.png`;
  const coveredAbs = `https://atlas.example${coveredRel}`;
  expect(transformTerrainRequest(coveredRel)).toEqual({ url: coveredRel });
  expect(transformTerrainRequest(coveredAbs)).toEqual({ url: coveredAbs });

  // Missing gap tile at z10 (not in coverage manifest) rewrites to an empty no-data URI
  // so MapLibre marks the tile loaded without a DEM (no network call and no 0m backfill seam).
  const gapKey = `${TERRAIN_DETAIL_ZOOM}/700/490`;
  expect(TERRAIN_DETAIL_TILE_SET.has(gapKey)).toBe(false);
  expect(transformTerrainRequest(`${TERRAIN_PATH}/${gapKey}.png`)).toEqual({
    url: "data:application/octet-stream;base64,",
  });
  expect(transformTerrainRequest(`https://atlas.example${TERRAIN_PATH}/${gapKey}.png`)).toEqual({
    url: "data:application/octet-stream;base64,",
  });

  // Base z0–z6 terrain tiles, the empty data URI itself, and non-terrain URLs pass through unchanged.
  const z6Url = `${TERRAIN_PATH}/6/45/27.png`;
  expect(transformTerrainRequest(z6Url)).toEqual({ url: z6Url });
  expect(transformTerrainRequest(TERRAIN_EMPTY_TILE_URL)).toEqual({ url: TERRAIN_EMPTY_TILE_URL });
  expect(transformTerrainRequest("/geo/land.geojson")).toEqual({ url: "/geo/land.geojson" });
});

test("detail bounds tightly enclose the covered z10 tile envelope", () => {
  const tiles = terrainDetailTiles();
  const [west, south, east, north] = TERRAIN_DETAIL_BOUNDS;
  const [sanchiLng, sanchiLat] = SANCHI_DETAIL_CENTER;
  expect(sanchiLng).toBeGreaterThan(west);
  expect(sanchiLng).toBeLessThan(east);
  expect(sanchiLat).toBeGreaterThan(south);
  expect(sanchiLat).toBeLessThan(north);

  const worldSize = 2 ** TERRAIN_DETAIL_ZOOM;
  const mercatorX = (lng: number) => (lng + 180) / 360;
  const mercatorY = (lat: number) =>
    (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;

  const expectedMinX = Math.min(...tiles.map((t) => t.x));
  const expectedMaxX = Math.max(...tiles.map((t) => t.x));
  const expectedMinY = Math.min(...tiles.map((t) => t.y));
  const expectedMaxY = Math.max(...tiles.map((t) => t.y));

  expect(Math.floor(mercatorX(west) * worldSize)).toBe(expectedMinX);
  expect(Math.ceil(mercatorX(east) * worldSize)).toBe(expectedMaxX + 1);
  expect(Math.floor(mercatorY(north) * worldSize)).toBe(expectedMinY);
  expect(Math.ceil(mercatorY(south) * worldSize)).toBe(expectedMaxY + 1);

  // Manifest keys must be strictly sorted by (z, x, y).
  for (let i = 1; i < TERRAIN_DETAIL_TILE_KEYS.length; i++) {
    const prev = parseDetailTileKey(TERRAIN_DETAIL_TILE_KEYS[i - 1]);
    const curr = parseDetailTileKey(TERRAIN_DETAIL_TILE_KEYS[i]);
    expect(prev.z < curr.z || prev.x < curr.x || (prev.x === curr.x && prev.y < curr.y)).toBe(true);
  }
});

test("supplemental detail hillshade source and layer are bounded, ordered, and tuned", () => {
  const style = buildMapStyle();
  const detailSource = style.sources[RELIEF_DETAIL_DEM_SOURCE] as RasterDEMSourceSpecification;
  expect(detailSource).toBeDefined();
  expect(detailSource.type).toBe("raster-dem");
  expect(detailSource.encoding).toBe("terrarium");
  expect(detailSource.tileSize).toBe(256);
  expect(detailSource.minzoom).toBe(10);
  expect(detailSource.maxzoom).toBe(10);
  expect(detailSource.tiles).toEqual([`${TERRAIN_PATH}/{z}/{x}/{y}.png`]);
  expect(detailSource.bounds).toEqual(TERRAIN_DETAIL_BOUNDS);

  const layerIds = style.layers.map((layer) => layer.id);
  const baseHillshadeIndex = layerIds.indexOf(HILLSHADE_LAYER);
  const detailHillshadeIndex = layerIds.indexOf(HILLSHADE_DETAIL_LAYER);
  const oceanIndex = layerIds.indexOf("ocean");
  const riversIndex = layerIds.indexOf("rivers");
  expect(baseHillshadeIndex).toBeGreaterThan(-1);
  expect(detailHillshadeIndex).toBeGreaterThan(baseHillshadeIndex);
  expect(detailHillshadeIndex).toBeLessThan(oceanIndex);
  expect(detailHillshadeIndex).toBeLessThan(riversIndex);

  const detailLayer = style.layers[detailHillshadeIndex] as HillshadeLayerSpecification;
  expect(detailLayer.type).toBe("hillshade");
  expect(detailLayer.source).toBe(RELIEF_DETAIL_DEM_SOURCE);
  expect(detailLayer.minzoom).toBe(9);
  expect(detailLayer.paint?.["hillshade-exaggeration"]).toEqual([
    "interpolate",
    ["linear"],
    ["zoom"],
    9, 0,
    9.8, 0.48,
    11, 0.68,
    12.5, 0.73,
  ]);
});

test("cached terrain does not require the upstream service", async () => {
  const unavailableFetch = Object.assign(() => Promise.reject(new Error("Network unavailable")), {
    preconnect: fetch.preconnect,
  });
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(unavailableFetch);
  try {
    expect((await fetchTerrainTile({ z: 0, x: 0, y: 0 })).downloaded).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  } finally {
    fetchSpy.mockRestore();
  }
});

test("terrain validation rejects an error document and a truncated tile", async () => {
  const tile = new Uint8Array(
    await Bun.file(`${import.meta.dir}/../public${TERRAIN_PATH}/0/0/0.png`).arrayBuffer(),
  );
  expect(() =>
    validateTerrainPng(new TextEncoder().encode("<html>Unavailable</html>"), "error.png"),
  ).toThrow("error.png");
  expect(() => validateTerrainPng(tile.subarray(0, tile.length - 12), "partial.png")).toThrow(
    "partial.png",
  );
});

test("historical satellite layer sits between base and local hillshade beneath ocean mask", () => {
  const style = buildMapStyle();
  expect(style.sources[SATELLITE_SOURCE]).toBeDefined();
  const ids = style.layers.map((l) => l.id);
  const baseIdx = ids.indexOf(HILLSHADE_LAYER);
  const satIdx = ids.indexOf(SATELLITE_LAYER);
  const detailIdx = ids.indexOf(HILLSHADE_DETAIL_LAYER);
  const oceanIdx = ids.indexOf("ocean");
  expect(satIdx).toBeGreaterThan(baseIdx);
  expect(satIdx).toBeLessThan(detailIdx);
  expect(satIdx).toBeLessThan(oceanIdx);

  expect(computeImageryBlend()).toBe(1);
  expect(Array.isArray(satelliteOpacityExpression())).toBe(true);

  const satLayer = style.layers[satIdx] as { minzoom?: number; layout?: { visibility?: string } };
  expect(satLayer.minzoom).toBe(0);
  expect(satLayer.layout?.visibility).toBe("visible");
});
