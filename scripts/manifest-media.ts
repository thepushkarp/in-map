/**
 * Generates lib/bundled-media-manifest.json mapping each site image filename in public/sites/
 * to its Git blob SHA-1 (`sha1("blob " + len + "\0" + bytes)`) at build/dev startup time.
 * Comparing this manifest against the live GitHub `public/sites/` tree blob SHA lets the server
 * tell with cryptographic certainty whether Vercel's static deployment has the exact published
 * bytes or must bridge via `/api/media/<filename>?v=<sha12>`.
 */
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const PUBLIC_SITES_DIR = join(ROOT, "public/sites");
const MANIFEST_PATH = join(ROOT, "lib/bundled-media-manifest.json");
const SAFE_IMAGE_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}\.(jpg|jpeg|png|webp)$/;

function gitBlobSha1(bytes: Buffer): string {
  return createHash("sha1")
    .update(`blob ${bytes.length}\0`, "utf8")
    .update(bytes)
    .digest("hex");
}

const manifest: Record<string, string> = {};
try {
  const entries = (await readdir(PUBLIC_SITES_DIR)).filter((f) => SAFE_IMAGE_RE.test(f)).sort();
  for (const filename of entries) {
    const bytes = await readFile(join(PUBLIC_SITES_DIR, filename));
    manifest[filename] = gitBlobSha1(bytes);
  }
} catch {
  // No bundled media directory
}

await writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
