import { expect, spyOn, test } from "bun:test";
import { TERRAIN_PATH, terrainTiles } from "../lib/terrain";
import { fetchTerrainTile, validateTerrainPng } from "../scripts/fetch-terrain";

test("the committed snapshot contains every required terrain tile", async () => {
  const tiles = terrainTiles();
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

test("cached terrain does not require the upstream service", async () => {
  const unavailableFetch = Object.assign(() => Promise.reject(new Error("Network unavailable")), { preconnect: fetch.preconnect });
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(unavailableFetch);
  try {
    expect((await fetchTerrainTile({ z: 0, x: 0, y: 0 })).downloaded).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  } finally {
    fetchSpy.mockRestore();
  }
});

test("terrain validation rejects an error document and a truncated tile", async () => {
  const tile = new Uint8Array(await Bun.file(`${import.meta.dir}/../public${TERRAIN_PATH}/0/0/0.png`).arrayBuffer());
  expect(() => validateTerrainPng(new TextEncoder().encode("<html>Unavailable</html>"), "error.png")).toThrow("error.png");
  expect(() => validateTerrainPng(tile.subarray(0, tile.length - 12), "partial.png")).toThrow("partial.png");
});
