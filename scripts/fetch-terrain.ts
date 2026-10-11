import { mkdir, rename } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { TERRAIN_PATH, terrainTiles, type TerrainTile } from "../lib/terrain";

const ROOT = resolve(import.meta.dir, "..");
const UPSTREAM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const CONCURRENCY = 6;

/** Reject error documents and truncated PNGs before accepting a terrain snapshot. */
export function validateTerrainPng(bytes: Uint8Array, input: string): void {
  const buffer = Buffer.from(bytes);
  if (buffer.length < 45 ||
      buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      buffer.toString("ascii", 12, 16) !== "IHDR" ||
      buffer.readUInt32BE(16) !== 256 || buffer.readUInt32BE(20) !== 256 ||
      buffer.subarray(-12).toString("hex") !== "0000000049454e44ae426082") {
    throw new Error(`Invalid 256px terrain PNG: ${input}`);
  }
}

async function downloadTerrainTile(relative: string): Promise<Uint8Array> {
  const url = `${UPSTREAM}/${relative}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      validateTerrainPng(bytes, url);
      return bytes;
    } catch (error) {
      if (attempt === 3) throw new Error(`Terrain download failed: ${url}`, { cause: error });
      console.warn(`Retrying ${url} (${attempt}/3): ${error instanceof Error ? error.message : String(error)}`);
      await Bun.sleep(attempt * 500);
    }
  }
  throw new Error(`Terrain download did not complete: ${url}`);
}

export async function fetchTerrainTile(tile: TerrainTile) {
  const relative = `${tile.z}/${tile.x}/${tile.y}.png`;
  const destination = join(ROOT, "public", TERRAIN_PATH, relative);
  const cached = Bun.file(destination);
  if (await cached.exists()) {
    const bytes = new Uint8Array(await cached.arrayBuffer());
    validateTerrainPng(bytes, destination);
    return { downloaded: false, bytes: bytes.length };
  }
  const bytes = await downloadTerrainTile(relative);
  await mkdir(dirname(destination), { recursive: true });
  // A killed download must not leave a partial tile that a later run treats as complete.
  await Bun.write(`${destination}.tmp`, bytes);
  await rename(`${destination}.tmp`, destination);
  return { downloaded: true, bytes: bytes.length };
}

async function main() {
  const started = performance.now();
  const tiles = terrainTiles();
  let index = 0;
  let downloaded = 0;
  let bytes = 0;
  const check = process.argv.includes("--check");
  const changed: string[] = [];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (index < tiles.length) {
      const tile = tiles[index++];
      if (check) {
        const relative = `${tile.z}/${tile.x}/${tile.y}.png`;
        const path = join(ROOT, "public", TERRAIN_PATH, relative);
        const local = new Uint8Array(await Bun.file(path).arrayBuffer());
        validateTerrainPng(local, path);
        const upstream = await downloadTerrainTile(relative);
        const hash = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
        if (hash(local) !== hash(upstream)) changed.push(relative);
        continue;
      }
      const result = await fetchTerrainTile(tile);
      downloaded += Number(result.downloaded);
      bytes += result.bytes;
    }
  }));
  if (check) {
    console.log(`Terrain check: ${tiles.length} tiles compared with AWS; ${changed.length} changed. Local files were not modified.`);
    for (const path of changed.sort()) console.log(`Changed: ${path}`);
    if (changed.length) process.exitCode = 1;
    return;
  }
  console.log(`Terrain: ${tiles.length} tiles, ${downloaded} downloaded, ${(bytes / 1e6).toFixed(1)} MB, ${((performance.now() - started) / 1000).toFixed(1)}s`);
}

if (import.meta.main) await main();
