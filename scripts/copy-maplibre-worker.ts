/**
 * Copies MapLibre's worker script into public/vendor/ so it can be served as a static file.
 *
 * MapLibre finds its worker by resolving a sibling file against its own `import.meta.url`.
 * Turbopack moves the library into /_next/static/chunks/, where that sibling does not exist,
 * so the default lookup 404s and the map renders without any data. AtlasMap.tsx points
 * `setWorkerUrl` at this copy instead. Runs before `dev` and `build` so the copy always matches
 * the installed maplibre-gl version.
 */
import { copyFile, mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const source = join(ROOT, "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
const targetDir = join(ROOT, "public/vendor");

await mkdir(targetDir, { recursive: true });
await copyFile(source, join(targetDir, "maplibre-gl-worker.mjs"));
