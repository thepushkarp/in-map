import { mkdir, rename } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import sharp from "sharp";
import { TERRAIN_PATH, TERRAIN_TILE_EXTENSION, TERRAIN_TILE_SIZE, terrainTiles, type TerrainTile } from "../lib/terrain";
import {
  computeDetailTileKeys,
  computeMidTileKeys,
  parseDetailTileKey,
} from "../lib/terrain-detail";

const ROOT = resolve(import.meta.dir, "..");
const CATALOGUE_FILE = join(ROOT, "data", "catalogue.json");
const LAND_GEOJSON_FILE = join(ROOT, "public", "geo", "land.geojson");
const COVERAGE_MANIFEST_FILE = join(ROOT, "lib", "terrain-coverage.json");
const MID_COVERAGE_MANIFEST_FILE = join(ROOT, "lib", "terrain-mid-coverage.json");
const UPSTREAM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const CONCURRENCY = 6;

/** Reject error documents and truncated PNGs before accepting a terrain snapshot. */
export function validateTerrainPng(bytes: Uint8Array, input: string): void {
  const buffer = Buffer.from(bytes);
  if (
    buffer.length < 45 ||
    buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
    buffer.toString("ascii", 12, 16) !== "IHDR" ||
    buffer.readUInt32BE(16) !== TERRAIN_TILE_SIZE ||
    buffer.readUInt32BE(20) !== TERRAIN_TILE_SIZE ||
    buffer.subarray(-12).toString("hex") !== "0000000049454e44ae426082"
  ) {
    throw new Error(`Invalid 256px terrain PNG: ${input}`);
  }
}

function terrainImage(bytes: Uint8Array) {
  // The RGB channels are elevation data. ICC conversion would change the terrain.
  return sharp(bytes, { ignoreIcc: true, failOn: "warning" }).removeAlpha();
}

export function validateTerrainWebp(bytes: Uint8Array, input: string): void {
  const header = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    header.length < 25 ||
    header.toString("ascii", 0, 4) !== "RIFF" ||
    header.readUInt32LE(4) !== header.length - 8 ||
    header.toString("ascii", 8, 16) !== "WEBPVP8L" ||
    header[20] !== 0x2f
  ) {
    throw new Error(`Invalid lossless terrain WebP: ${input}`);
  }
  const dimensions = header.readUInt32LE(21);
  const width = (dimensions & 0x3fff) + 1;
  const height = ((dimensions >>> 14) & 0x3fff) + 1;
  if (width !== TERRAIN_TILE_SIZE || height !== TERRAIN_TILE_SIZE) {
    throw new Error(`Invalid terrain WebP dimensions ${width}×${height}: ${input}`);
  }
}

export async function encodeTerrainWebp(png: Uint8Array, input: string): Promise<Buffer> {
  validateTerrainPng(png, input);
  try {
    const image = terrainImage(png);
    const [original, compressed] = await Promise.all([
      image.clone().raw().toBuffer(),
      image.webp({ lossless: true, effort: 6 }).toBuffer(),
    ]);
    validateTerrainWebp(compressed, input);
    if (!original.equals(await terrainImage(compressed).raw().toBuffer())) {
      throw new Error("Decoded WebP elevation samples differ from the PNG.");
    }
    return compressed;
  } catch (error) {
    throw new Error(`Could not encode lossless terrain tile: ${input}`, { cause: error });
  }
}

async function loadCatalogueCoordinates(): Promise<[number, number][]> {
  const doc = (await Bun.file(CATALOGUE_FILE).json()) as {
    sites?: Array<{ coordinates?: [number, number] | null }>;
  };
  const coords: [number, number][] = [];
  for (const site of doc.sites ?? []) {
    if (
      Array.isArray(site.coordinates) &&
      site.coordinates.length === 2 &&
      Number.isFinite(site.coordinates[0]) &&
      Number.isFinite(site.coordinates[1])
    ) {
      coords.push([site.coordinates[0], site.coordinates[1]]);
    }
  }
  return coords;
}

async function loadLandGeoJson(): Promise<FeatureCollection<Polygon | MultiPolygon>> {
  return (await Bun.file(LAND_GEOJSON_FILE).json()) as FeatureCollection<Polygon | MultiPolygon>;
}

async function writeAtomic(destination: string, data: Uint8Array | string): Promise<void> {
  await mkdir(dirname(destination), { recursive: true });
  await Bun.write(`${destination}.tmp`, data);
  await rename(`${destination}.tmp`, destination);
}

async function downloadTerrainTile(key: string): Promise<Uint8Array> {
  const url = `${UPSTREAM}/${key}.png`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      validateTerrainPng(bytes, url);
      return bytes;
    } catch (error) {
      if (attempt === 3) throw new Error(`Terrain download failed: ${url}`, { cause: error });
      console.warn(
        `Retrying ${url} (${attempt}/3): ${error instanceof Error ? error.message : String(error)}`,
      );
      await Bun.sleep(attempt * 500);
    }
  }
  throw new Error(`Terrain download did not complete: ${url}`);
}

function tileKey({ z, x, y }: TerrainTile): string {
  return `${z}/${x}/${y}`;
}

function tilePath(key: string): string {
  return join(ROOT, "public", TERRAIN_PATH, `${key}.${TERRAIN_TILE_EXTENSION}`);
}

export async function fetchTerrainTile(tile: TerrainTile) {
  const key = tileKey(tile);
  const destination = tilePath(key);
  const cached = Bun.file(destination);
  if (await cached.exists()) {
    const bytes = new Uint8Array(await cached.arrayBuffer());
    validateTerrainWebp(bytes, destination);
    return { downloaded: false, bytes: bytes.length };
  }
  const bytes = await encodeTerrainWebp(await downloadTerrainTile(key), `${UPSTREAM}/${key}.png`);
  // A killed download must not leave a partial tile that a later run treats as complete.
  await writeAtomic(destination, bytes);
  return { downloaded: true, bytes: bytes.length };
}

async function main() {
  const started = performance.now();
  const check = process.argv.includes("--check");
  const baseTiles = terrainTiles();
  const landGeoJson = await loadLandGeoJson();
  const expectedMidKeys = computeMidTileKeys(landGeoJson);
  const catalogueCoords = await loadCatalogueCoordinates();
  const expectedDetailKeys = computeDetailTileKeys(catalogueCoords);

  let midKeys: string[];
  let detailKeys: string[];
  if (check) {
    const midManifestFile = Bun.file(MID_COVERAGE_MANIFEST_FILE);
    if (!(await midManifestFile.exists())) {
      throw new Error(`Missing mid-zoom terrain coverage manifest: ${MID_COVERAGE_MANIFEST_FILE}`);
    }
    midKeys = (await midManifestFile.json()) as string[];

    const manifestFile = Bun.file(COVERAGE_MANIFEST_FILE);
    if (!(await manifestFile.exists())) {
      throw new Error(`Missing terrain coverage manifest: ${COVERAGE_MANIFEST_FILE}`);
    }
    detailKeys = (await manifestFile.json()) as string[];
  } else {
    midKeys = expectedMidKeys;
    detailKeys = expectedDetailKeys;
  }

  const midTiles = midKeys.map(parseDetailTileKey);
  const detailTiles = detailKeys.map(parseDetailTileKey);
  const tiles = [...baseTiles, ...midTiles, ...detailTiles];
  let index = 0;
  let downloaded = 0;
  let bytes = 0;
  const changed: string[] = [];

  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (index < tiles.length) {
        const tile = tiles[index++];
        if (check) {
          const key = tileKey(tile);
          const path = tilePath(key);
          const local = new Uint8Array(await Bun.file(path).arrayBuffer());
          validateTerrainWebp(local, path);
          const upstream = await downloadTerrainTile(key);
          const [localPixels, upstreamPixels] = await Promise.all([
            terrainImage(local).raw().toBuffer(),
            terrainImage(upstream).raw().toBuffer(),
          ]);
          if (!localPixels.equals(upstreamPixels)) changed.push(key);
          continue;
        }
        const result = await fetchTerrainTile(tile);
        downloaded += Number(result.downloaded);
        bytes += result.bytes;
      }
    }),
  );

  if (check) {
    console.log(
      `Terrain check: ${tiles.length} tiles (${baseTiles.length} base + ${midTiles.length} z7-z8 + ${detailTiles.length} z10) compared with AWS; ${changed.length} changed. Local files were not modified.`,
    );
    for (const path of changed.sort()) console.log(`Changed: ${path}`);
    if (JSON.stringify(midKeys) !== JSON.stringify(expectedMidKeys)) {
      console.warn(
        `Note: lib/terrain-mid-coverage.json (${midKeys.length} tiles) differs from computed subcontinent coverage (${expectedMidKeys.length} tiles); run 'bun run fetch:terrain' when ready to refresh coverage.`,
      );
    }
    if (JSON.stringify(detailKeys) !== JSON.stringify(expectedDetailKeys)) {
      console.warn(
        `Note: lib/terrain-coverage.json (${detailKeys.length} tiles) differs from data/catalogue.json (${expectedDetailKeys.length} tiles); run 'bun run fetch:terrain' when ready to refresh coverage.`,
      );
    }
    if (changed.length) process.exitCode = 1;
    return;
  }

  await writeAtomic(MID_COVERAGE_MANIFEST_FILE, `${JSON.stringify(midKeys, null, 2)}\n`);
  await writeAtomic(COVERAGE_MANIFEST_FILE, `${JSON.stringify(detailKeys, null, 2)}\n`);
  console.log(
    `Terrain: ${tiles.length} tiles (${baseTiles.length} base + ${midTiles.length} z7-z8 + ${detailTiles.length} z10), ${downloaded} downloaded, ${(bytes / 1e6).toFixed(1)} MB, ${((performance.now() - started) / 1000).toFixed(1)}s`,
  );
}

if (import.meta.main) await main();
