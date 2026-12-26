import { expect, spyOn, test } from "bun:test";
import { RELIEF_DEM_SOURCE, RELIEF_TILE_SIZE, TERRAIN_MESH_OFF_ZOOM, TERRAIN_MESH_ON_ZOOM } from "../lib/terrain-style";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type {
  ColorReliefLayerSpecification,
  FillLayerSpecification,
  GeoJSONSourceSpecification,
  HillshadeLayerSpecification,
  LineLayerSpecification,
  RasterDEMSourceSpecification,
} from "maplibre-gl";
import {
  COLOR_RELIEF_LAYER,
  EMPIRE_EDGE_BLUR_LAYER,
  EMPIRE_EDGE_DASH_LAYER,
  EMPIRE_FILL_LAYER,
  EMPIRES_SOURCE,
  HILLSHADE_DETAIL_LAYER,
  HILLSHADE_LAYER,
  HILLSHADE_MID_LAYER,
  RELIEF_DETAIL_DEM_SOURCE,
  RELIEF_MID_DEM_SOURCE,
  SATELLITE_FAR_LAYER,
  SATELLITE_FAR_SOURCE,
  SATELLITE_HANDOVER_ZOOM,
  SATELLITE_LAYER,
  SATELLITE_SOURCE,
  TERRAIN_SOURCE,
  buildMapStyle,
  computeImageryBlend,
  detailHillshadeExaggerationExpression,
  midHillshadeExaggerationExpression,
  satelliteOpacityExpression,
} from "../lib/map-style";
import {
  TERRAIN_BOUNDS,
  TERRAIN_CLOSE_EXAGGERATION,
  TERRAIN_CLOSE_ZOOM_THRESHOLD,
  TERRAIN_EXAGGERATION,
  TERRAIN_MAX_ZOOM,
  TERRAIN_PATH,
  terrainExaggerationForZoom,
  terrainTiles,
} from "../lib/terrain";
import {
  SANCHI_DETAIL_CENTER,
  TERRAIN_DETAIL_BOUNDS,
  TERRAIN_DETAIL_PAD_DEG,
  TERRAIN_DETAIL_TILE_KEYS,
  TERRAIN_DETAIL_TILE_SET,
  TERRAIN_DETAIL_ZOOM,
  TERRAIN_EMPTY_TILE_URL,
  TERRAIN_MID_BOUNDS,
  TERRAIN_MID_COVERAGE_BOUNDS,
  TERRAIN_MID_MAX_ZOOM,
  TERRAIN_MID_MIN_ZOOM,
  TERRAIN_MID_TILE_KEYS,
  TERRAIN_MID_TILE_SET,
  computeDetailTileKeys,
  computeMidTileKeys,
  parseDetailTileKey,
  terrainDetailTiles,
  terrainMidTiles,
  transformTerrainRequest,
} from "../lib/terrain-detail";
import { fetchTerrainTile, validateTerrainPng } from "../scripts/fetch-terrain";

test("the committed snapshot contains every required terrain tile listed in manifests", async () => {
  const baseTiles = terrainTiles();
  const midTiles = terrainMidTiles();
  const detailTiles = terrainDetailTiles();
  expect(baseTiles.length).toBe(502);
  expect(detailTiles.length).toBeGreaterThanOrEqual(9);
  expect(TERRAIN_MID_TILE_SET.size).toBe(TERRAIN_MID_TILE_KEYS.length);
  expect(TERRAIN_DETAIL_TILE_SET.size).toBe(TERRAIN_DETAIL_TILE_KEYS.length);

  const tiles = [...baseTiles, ...midTiles, ...detailTiles];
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

test("computeMidTileKeys covers z7 subcontinent and land-buffered z8 REGION_BOUNDS", async () => {
  const landGeo = (await Bun.file(
    `${import.meta.dir}/../public/geo/land.geojson`,
  ).json()) as FeatureCollection<Polygon | MultiPolygon>;
  const keys = computeMidTileKeys(landGeo);
  expect(new Set(keys).size).toBe(keys.length);

  const z7Keys = keys.filter((k) => k.startsWith(`${TERRAIN_MID_MIN_ZOOM}/`));
  const z8Keys = keys.filter((k) => k.startsWith(`${TERRAIN_MID_MAX_ZOOM}/`));
  expect(z7Keys.length).toBe(240);
  expect(z8Keys.length).toBeGreaterThan(400);
  expect(z8Keys.length).toBeLessThan(520);

  // Keys must be strictly sorted by (z, x, y).
  for (let i = 1; i < keys.length; i++) {
    const prev = parseDetailTileKey(keys[i - 1]);
    const curr = parseDetailTileKey(keys[i]);
    expect(
      prev.z < curr.z ||
        (prev.z === curr.z && (prev.x < curr.x || (prev.x === curr.x && prev.y < curr.y))),
    ).toBe(true);
  }

  // Open Arabian Sea tile far from coast (z8) is skipped, while mainland India & Sri Lanka are included.
  expect(keys).not.toContain("8/174/123");
  expect(keys).toContain("8/183/110"); // Central India (Sanchi)
  expect(keys).toContain("8/185/121"); // Sri Lanka

  expect(TERRAIN_MID_BOUNDS).toEqual([64, 5, 98, 37]);
  expect(TERRAIN_MID_COVERAGE_BOUNDS.length).toBe(4);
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

test("transformTerrainRequest rewrites missing z7/z8/z10 gaps to empty URI and leaves covered tiles & z0-z6 untouched", () => {
  expect(TERRAIN_EMPTY_TILE_URL).toBe("data:application/octet-stream;base64,");

  // Covered z10 tile passes through unchanged.
  const coveredKey = TERRAIN_DETAIL_TILE_KEYS[0];
  expect(coveredKey).toBeDefined();
  const coveredRel = `${TERRAIN_PATH}/${coveredKey}.png`;
  const coveredAbs = `https://atlas.example${coveredRel}`;
  expect(transformTerrainRequest(coveredRel)).toEqual({ url: coveredRel });
  expect(transformTerrainRequest(coveredAbs)).toEqual({ url: coveredAbs });

  // Covered z7/z8 tile (when manifest is populated) passes through unchanged.
  if (TERRAIN_MID_TILE_KEYS.length > 0) {
    const midCoveredRel = `${TERRAIN_PATH}/${TERRAIN_MID_TILE_KEYS[0]}.png`;
    expect(transformTerrainRequest(midCoveredRel)).toEqual({ url: midCoveredRel });
  }

  // Missing gap tiles at z7, z8, and z10 rewrite to the empty no-data URI.
  for (const gapKey of [`${TERRAIN_MID_MIN_ZOOM}/1/1`, `${TERRAIN_MID_MAX_ZOOM}/174/123`, `${TERRAIN_DETAIL_ZOOM}/700/490`]) {
    expect(TERRAIN_MID_TILE_SET.has(gapKey)).toBe(false);
    expect(TERRAIN_DETAIL_TILE_SET.has(gapKey)).toBe(false);
    expect(transformTerrainRequest(`${TERRAIN_PATH}/${gapKey}.png`)).toEqual({
      url: "data:application/octet-stream;base64,",
    });
    expect(transformTerrainRequest(`https://atlas.example${TERRAIN_PATH}/${gapKey}.png`)).toEqual({
      url: "data:application/octet-stream;base64,",
    });
  }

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

test("multi-zoom relief sources, hillshade crossfades, color-relief fade, and 3D terrain mesh stay cleanly tuned", () => {
  const style = buildMapStyle();

  // 3D terrain mesh source remains on complete z0–z6 TERRAIN_BOUNDS so it never hits empty tiles.
  const terrainSource = style.sources[TERRAIN_SOURCE] as RasterDEMSourceSpecification;
  expect(terrainSource.maxzoom).toBe(TERRAIN_MAX_ZOOM);
  expect(terrainSource.minzoom).toBeUndefined();
  expect(terrainSource.bounds).toEqual(TERRAIN_BOUNDS);

  // Mid-zoom z7–z8 DEM source
  const midSource = style.sources[RELIEF_MID_DEM_SOURCE] as RasterDEMSourceSpecification;
  expect(midSource).toBeDefined();
  expect(midSource.type).toBe("raster-dem");
  expect(midSource.encoding).toBe("terrarium");
  expect(midSource.tileSize).toBe(256);
  expect(midSource.minzoom).toBe(7);
  expect(midSource.maxzoom).toBe(8);
  expect(midSource.tiles).toEqual([`${TERRAIN_PATH}/{z}/{x}/{y}.png`]);
  expect(midSource.bounds).toEqual(TERRAIN_MID_BOUNDS);

  // Detail z10 DEM source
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
  const colorReliefIndex = layerIds.indexOf(COLOR_RELIEF_LAYER);
  const baseHillshadeIndex = layerIds.indexOf(HILLSHADE_LAYER);
  const satelliteIndex = layerIds.indexOf(SATELLITE_LAYER);
  const midHillshadeIndex = layerIds.indexOf(HILLSHADE_MID_LAYER);
  const detailHillshadeIndex = layerIds.indexOf(HILLSHADE_DETAIL_LAYER);
  const oceanIndex = layerIds.indexOf("ocean");
  const riversIndex = layerIds.indexOf("rivers");

  expect(colorReliefIndex).toBeGreaterThan(-1);
  expect(baseHillshadeIndex).toBeGreaterThan(colorReliefIndex);
  expect(satelliteIndex).toBeGreaterThan(baseHillshadeIndex);
  expect(midHillshadeIndex).toBeGreaterThan(satelliteIndex);
  expect(detailHillshadeIndex).toBeGreaterThan(midHillshadeIndex);
  expect(detailHillshadeIndex).toBeLessThan(oceanIndex);
  expect(detailHillshadeIndex).toBeLessThan(riversIndex);

  const colorReliefLayer = style.layers[colorReliefIndex] as ColorReliefLayerSpecification;
  expect(colorReliefLayer.paint?.["color-relief-opacity"]).toEqual([
    "interpolate",
    ["linear"],
    ["zoom"],
    3, 0.94,
    6.5, 0.72,
    8.5, 0.35,
    10.5, 0.14,
  ]);

  const baseLayer = style.layers[baseHillshadeIndex] as HillshadeLayerSpecification;
  expect(baseLayer.paint?.["hillshade-exaggeration"]).toEqual([
    "interpolate",
    ["linear"],
    ["zoom"],
    3, 0.62,
    5.5, 0.72,
    6.2, 0.64,
    7.4, 0,
  ]);

  const midLayer = style.layers[midHillshadeIndex] as HillshadeLayerSpecification;
  expect(midLayer.type).toBe("hillshade");
  expect(midLayer.source).toBe(RELIEF_MID_DEM_SOURCE);
  expect(midLayer.minzoom).toBe(6.2);
  expect(midLayer.paint?.["hillshade-exaggeration"]).toEqual([
    "interpolate",
    ["linear"],
    ["zoom"],
    6.2, 0,
    7.2, 0.52,
    8.8, 0.44,
    10.0, 0.14,
  ]);

  const detailLayer = style.layers[detailHillshadeIndex] as HillshadeLayerSpecification;
  expect(detailLayer.type).toBe("hillshade");
  expect(detailLayer.source).toBe(RELIEF_DETAIL_DEM_SOURCE);
  expect(detailLayer.minzoom).toBe(8.5);
  expect(detailLayer.paint?.["hillshade-exaggeration"]).toEqual([
    "interpolate",
    ["linear"],
    ["zoom"],
    8.5, 0,
    9.5, 0.48,
    11, 0.68,
    12.5, 0.73,
  ]);

  expect(midHillshadeExaggerationExpression()).toEqual([
    "interpolate",
    ["linear"],
    ["zoom"],
    6.2, 0,
    7.2, 0.28,
    8.8, 0.24,
    10.0, 0.08,
  ]);
  expect(detailHillshadeExaggerationExpression()).toEqual([
    "interpolate",
    ["linear"],
    ["zoom"],
    8.5, 0,
    9.4, 0.16,
    11, 0.2,
    12.5, 0.22,
  ]);
});

test("empire colour wash source and layers sit strictly after detail hillshade and before ocean & rivers", () => {
  const style = buildMapStyle();
  const empiresSource = style.sources[EMPIRES_SOURCE] as GeoJSONSourceSpecification;
  expect(empiresSource).toEqual({ type: "geojson", data: "/geo/empires.geojson" });

  const ids = style.layers.map((layer) => layer.id);
  const detailIdx = ids.indexOf(HILLSHADE_DETAIL_LAYER);
  const fillIdx = ids.indexOf(EMPIRE_FILL_LAYER);
  const blurIdx = ids.indexOf(EMPIRE_EDGE_BLUR_LAYER);
  const dashIdx = ids.indexOf(EMPIRE_EDGE_DASH_LAYER);
  const oceanIdx = ids.indexOf("ocean");
  const riversIdx = ids.indexOf("rivers");

  expect(fillIdx).toBeGreaterThan(detailIdx);
  expect(blurIdx).toBeGreaterThan(fillIdx);
  expect(dashIdx).toBeGreaterThan(blurIdx);
  expect(dashIdx).toBeLessThan(oceanIdx);
  expect(oceanIdx).toBeLessThan(riversIdx);

  const fillLayer = style.layers[fillIdx] as FillLayerSpecification;
  expect(fillLayer.type).toBe("fill");
  expect(fillLayer.source).toBe(EMPIRES_SOURCE);
  expect(fillLayer.filter).toEqual(["==", ["get", "id"], "__none__"]);
  expect(fillLayer.paint?.["fill-color"]).toEqual(["get", "fillColor"]);
  expect(fillLayer.paint?.["fill-opacity"]).toEqual([
    "case",
    ["==", ["get", "kind"], "empire"],
    0.4,
    0.3,
  ]);

  const blurLayer = style.layers[blurIdx] as LineLayerSpecification;
  expect(blurLayer.type).toBe("line");
  expect(blurLayer.source).toBe(EMPIRES_SOURCE);
  expect(blurLayer.filter).toEqual(["==", ["get", "id"], "__none__"]);
  expect(blurLayer.paint?.["line-opacity"]).toBe(0.62);

  const dashLayer = style.layers[dashIdx] as LineLayerSpecification;
  expect(dashLayer.type).toBe("line");
  expect(dashLayer.source).toBe(EMPIRES_SOURCE);
  expect(dashLayer.filter).toEqual(["==", ["get", "id"], "__none__"]);
  expect(dashLayer.paint?.["line-dasharray"]).toEqual([4, 4]);
  expect(dashLayer.paint?.["line-opacity"]).toBe(0.52);

  // Coastal shelf glow, double waterline, and shoreline sit strictly after ocean and before rivers.
  const coastShelfIdx = ids.indexOf("coast-shelf");
  const coastWaterlineIdx = ids.indexOf("coast-waterline");
  const coastlineIdx = ids.indexOf("coastline");
  expect(coastShelfIdx).toBeGreaterThan(oceanIdx);
  expect(coastWaterlineIdx).toBeGreaterThan(coastShelfIdx);
  expect(coastWaterlineIdx).toBeLessThan(coastlineIdx);
  expect(coastlineIdx).toBeLessThan(riversIdx);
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

test("historical satellite layer sits between base and mid/local hillshade beneath ocean mask", () => {
  const style = buildMapStyle();
  expect(style.sources[SATELLITE_SOURCE]).toBeDefined();
  const ids = style.layers.map((l) => l.id);
  const baseIdx = ids.indexOf(HILLSHADE_LAYER);
  const satIdx = ids.indexOf(SATELLITE_LAYER);
  const midIdx = ids.indexOf(HILLSHADE_MID_LAYER);
  const detailIdx = ids.indexOf(HILLSHADE_DETAIL_LAYER);
  const oceanIdx = ids.indexOf("ocean");
  expect(satIdx).toBeGreaterThan(baseIdx);
  expect(satIdx).toBeLessThan(midIdx);
  expect(midIdx).toBeLessThan(detailIdx);
  expect(satIdx).toBeLessThan(oceanIdx);

  expect(computeImageryBlend()).toBe(1);
  expect(satelliteOpacityExpression()).toEqual([
    "interpolate",
    ["linear"],
    ["zoom"],
    3, 0.74,
    6.5, 0.84,
    9.5, 0.94,
  ]);

  const satLayer = style.layers[satIdx] as {
    minzoom?: number;
    layout?: { visibility?: string };
    paint?: { "raster-fade-duration"?: number; "raster-saturation"?: number };
  };
  // The wide view of the subcontinent uses the same imagery read at twice the display size (a
  // quarter as many tiles); the detailed layer takes over on zooming in.
  expect(satLayer.minzoom).toBe(SATELLITE_HANDOVER_ZOOM);
  const farIdx = ids.indexOf(SATELLITE_FAR_LAYER);
  expect(farIdx).toBe(satIdx - 1);
  const farLayer = style.layers[farIdx] as { minzoom?: number; maxzoom?: number; source?: string };
  expect(farLayer.minzoom).toBe(0);
  expect(farLayer.maxzoom).toBe(SATELLITE_HANDOVER_ZOOM);
  expect((style.sources[SATELLITE_FAR_SOURCE] as { tileSize?: number }).tileSize).toBe(512);
  expect((style.sources[SATELLITE_SOURCE] as { tileSize?: number }).tileSize).toBe(256);
  // The 3D mesh is not in the opening style; the atlas turns it on once the reader zooms in.
  expect(style.terrain).toBeUndefined();
  expect(TERRAIN_MESH_ON_ZOOM).toBeGreaterThan(TERRAIN_MESH_OFF_ZOOM);
  expect((style.sources[RELIEF_DEM_SOURCE] as { tileSize?: number }).tileSize).toBe(RELIEF_TILE_SIZE);
  expect(satLayer.layout?.visibility).toBe("visible");
  expect(satLayer.paint?.["raster-fade-duration"]).toBe(0);
  expect(satLayer.paint?.["raster-saturation"]).toBe(0.16);

  // 3D terrain mesh softens exaggeration at close range (>= z8.5) to prevent clay-pillow hills.
  expect(terrainExaggerationForZoom(4.2)).toBe(TERRAIN_EXAGGERATION);
  expect(terrainExaggerationForZoom(TERRAIN_CLOSE_ZOOM_THRESHOLD - 0.1)).toBe(TERRAIN_EXAGGERATION);
  expect(terrainExaggerationForZoom(TERRAIN_CLOSE_ZOOM_THRESHOLD)).toBe(TERRAIN_CLOSE_EXAGGERATION);
  expect(terrainExaggerationForZoom(12.5)).toBe(TERRAIN_CLOSE_EXAGGERATION);
});
