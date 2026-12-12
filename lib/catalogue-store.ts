import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife, cacheTag, revalidatePath, revalidateTag } from "next/cache";
import bundledMediaManifest from "./bundled-media-manifest.json";
import { BUNDLED_CATALOGUE } from "@/data/sites";
import {
  signStagingReceipt,
  verifyStagingReceipt,
  type SignedStagingReceipt,
} from "./admin-auth";
import { pruneOrphanGroupOverrides, type CatalogueDocument } from "./catalogue";
import { buildDefaultCommitMessage, diffCatalogues, type CatalogueDiffSummary } from "./catalogue-diff";
import {
  extractSiteImageFilename,
  migrateLegacyCatalogueDocument,
  normalizeCatalogueDocument,
  SAFE_SITE_IMAGE_FILENAME_RE,
  validateCatalogueDocument,
  type ValidationIssue,
} from "./catalogue-validation";
import {
  getGitHubConfig,
  GitHubClient,
  GitHubConflictError,
  type GitCommitSummary,
} from "./github-client";
import { verifyUploadedImage } from "./image-verify";

export const CATALOGUE_CACHE_TAG = "catalogue";

/** Build-time map of `filename -> Git blob SHA-1` for all photos baked into `public/sites/`. */
const BUNDLED_MEDIA_HASHES: Readonly<Record<string, string>> =
  bundledMediaManifest as Record<string, string>;

export type StorageMode = "github" | "local";

export type PublishedCatalogueResult = {
  catalogue: CatalogueDocument;
  versionHash: string;
  headSha: string | null;
  degraded: boolean;
  mode: StorageMode;
};

export type AdminCatalogueResult = {
  catalogue: CatalogueDocument;
  headSha: string;
  mode: StorageMode;
  branch: string;
  /** Display-only overrides (`/sites/<file>` -> `/api/media/<file>?v=<sha12>`) for unbundled/modified images. */
  mediaDisplayUrls: Record<string, string>;
};

export type SaveCatalogueResult = {
  headSha: string;
  shortSha: string;
  committedAt: string;
  commitUrl: string | null;
  message: string;
  diff: CatalogueDiffSummary;
  revalidated: boolean;
};

export type RevisionSummary = {
  sha: string;
  shortSha: string;
  message: string;
  date: string;
  author: string;
  url: string | null;
};

export class StoreValidationError extends Error {
  readonly issues: ValidationIssue[];
  constructor(message: string, issues: ValidationIssue[] = []) {
    super(message);
    this.name = "StoreValidationError";
    this.issues = issues;
  }
}

export class StoreConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoreConfigError";
  }
}

export class StoreNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoreNotFoundError";
  }
}

export class StoreConflictError extends Error {
  readonly currentHeadSha: string;
  constructor(currentHeadSha: string, message = "A newer revision was published while you were editing.") {
    super(message);
    this.name = "StoreConflictError";
    this.currentHeadSha = currentHeadSha;
  }
}

// Per-rootDir async mutex queue to serialize local filesystem saves & restores (prevents TOCTOU races).
const localWriteLocks = new Map<string, Promise<void>>();

async function withLocalWriteLock<T>(rootDir: string, fn: () => Promise<T>): Promise<T> {
  const prev = localWriteLocks.get(rootDir) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => gate);
  localWriteLocks.set(rootDir, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (localWriteLocks.get(rootDir) === chained) {
      localWriteLocks.delete(rootDir);
    }
  }
}

// Retain last known good published result in memory so a transient GitHub outage prefers recent live data over old bundle.
let lastKnownGoodPublished: PublishedCatalogueResult | null = null;

export function getStorageMode(githubClientOverride?: GitHubClient | null): StorageMode {
  if (githubClientOverride) return "github";
  if (getGitHubConfig()) return "github";
  if (process.env.NODE_ENV === "production") {
    throw new StoreConfigError(
      "GITHUB_TOKEN is required in production. Local filesystem writes are disabled in production.",
    );
  }
  return "local";
}

function createGitHubClientOrNull(override?: GitHubClient | null): GitHubClient | null {
  if (override) return override;
  const cfg = getGitHubConfig();
  return cfg ? new GitHubClient(cfg) : null;
}

export function gitBlobSha1(bytes: Buffer): string {
  return createHash("sha1")
    .update(`blob ${bytes.length}\0`, "utf8")
    .update(bytes)
    .digest("hex");
}

function hashCatalogueJson(json: string): string {
  return createHash("sha256").update(json, "utf8").digest("hex").slice(0, 16);
}

function serializeCatalogue(doc: CatalogueDocument): string {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

function collectReferencedImageFilenames(doc: CatalogueDocument): Set<string> {
  const names = new Set<string>();
  for (const site of doc.sites) {
    for (const img of [site.image, site.detailImage]) {
      if (!img?.src) continue;
      const filename = extractSiteImageFilename(img.src);
      if (filename) names.add(filename);
    }
  }
  return names;
}

/**
 * Computes display URL overrides (`/sites/<filename>` -> `/api/media/<filename>?v=<sha12>`)
 * whenever a published image is absent from the build-time static manifest OR its live Git blob
 * SHA differs from the bytes baked into the static deployment (e.g. after a same-filename restore).
 */
export function buildMediaDisplayUrlMap(
  doc: CatalogueDocument,
  publishedBlobHashes: ReadonlyMap<string, string>,
  bundledHashes: Readonly<Record<string, string>> = BUNDLED_MEDIA_HASHES,
): Record<string, string> {
  const overrides: Record<string, string> = {};
  for (const filename of collectReferencedImageFilenames(doc)) {
    const liveHash = publishedBlobHashes.get(filename);
    const bundledHash = bundledHashes[filename];
    if (!bundledHash || (liveHash && liveHash !== bundledHash)) {
      const versionParam = liveHash ? `?v=${liveHash.slice(0, 12)}` : "";
      overrides[`/sites/${filename}`] = `/api/media/${encodeURIComponent(filename)}${versionParam}`;
    }
  }
  return overrides;
}

/**
 * Rewrites runtime display `image.src` using `buildMediaDisplayUrlMap()` without mutating `doc`.
 */
export function resolveRuntimeMediaUrls(
  doc: CatalogueDocument,
  publishedBlobHashes: ReadonlyMap<string, string>,
  bundledHashes: Readonly<Record<string, string>> = BUNDLED_MEDIA_HASHES,
): CatalogueDocument {
  const overrides = buildMediaDisplayUrlMap(doc, publishedBlobHashes, bundledHashes);
  if (Object.keys(overrides).length === 0) return doc;

  return {
    ...doc,
    sites: doc.sites.map((site) => {
      const mappedMain = site.image?.src ? overrides[site.image.src] : undefined;
      const mappedDetail = site.detailImage?.src ? overrides[site.detailImage.src] : undefined;
      if (!mappedMain && !mappedDetail) return site;
      return {
        ...site,
        ...(mappedMain && site.image ? { image: { ...site.image, src: mappedMain } } : {}),
        ...(mappedDetail && site.detailImage
          ? { detailImage: { ...site.detailImage, src: mappedDetail } }
          : {}),
      };
    }),
  };
}

async function readLocalCatalogueFile(rootDir = process.cwd()): Promise<{
  catalogue: CatalogueDocument;
  rawJson: string;
  sha: string;
}> {
  const filePath = join(/*turbopackIgnore: true*/ rootDir, "data/catalogue.json");
  const rawJson = await readFile(/*turbopackIgnore: true*/ filePath, "utf8");
  const parsed = migrateLegacyCatalogueDocument(JSON.parse(rawJson)) as CatalogueDocument;
  const issues = validateCatalogueDocument(parsed);
  if (issues.length > 0) {
    throw new StoreValidationError("Local catalogue.json failed validation.", issues);
  }
  return {
    catalogue: parsed,
    rawJson,
    sha: hashCatalogueJson(rawJson),
  };
}

async function computeLocalPublicSitesBlobMap(
  rootDir: string,
  catalogue: CatalogueDocument,
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const filename of collectReferencedImageFilenames(catalogue)) {
    try {
      const bytes = await readFile(/*turbopackIgnore: true*/ join(rootDir, "public/sites", filename));
      map.set(filename, gitBlobSha1(bytes));
    } catch {
      // file missing
    }
  }
  return map;
}

async function readGitHubCatalogueAtCommit(
  client: GitHubClient,
  commitSha: string,
): Promise<{ catalogue: CatalogueDocument; rawJson: string }> {
  const blobSha = await client.getFileBlobShaAtCommit(commitSha, "data/catalogue.json");
  if (!blobSha) {
    throw new StoreNotFoundError(`data/catalogue.json was not found at commit ${commitSha.slice(0, 7)}.`);
  }
  const rawJson = await client.getBlobUtf8(blobSha);
  const parsed = migrateLegacyCatalogueDocument(JSON.parse(rawJson)) as CatalogueDocument;
  const issues = validateCatalogueDocument(parsed);
  if (issues.length > 0) {
    throw new StoreValidationError(`Catalogue at commit ${commitSha.slice(0, 7)} is invalid.`, issues);
  }
  return { catalogue: parsed, rawJson };
}

/**
 * Cached loader for the published catalogue + live image blob hashes.
 * Throws on transient GitHub failures so temporary outages are NEVER persisted inside `'use cache'`.
 */
async function fetchPublishedCatalogueCached(): Promise<{
  catalogue: CatalogueDocument;
  publishedBlobHashes: Record<string, string>;
  versionHash: string;
  headSha: string | null;
  mode: StorageMode;
}> {
  "use cache";
  cacheTag(CATALOGUE_CACHE_TAG);
  cacheLife("hours");

  const client = createGitHubClientOrNull();
  if (client) {
    const headSha = await client.getBranchHeadSha();
    const [{ catalogue, rawJson }, sitesBlobMap] = await Promise.all([
      readGitHubCatalogueAtCommit(client, headSha),
      client.getPublicSitesBlobMap(headSha),
    ]);
    const publishedBlobHashes: Record<string, string> = {};
    for (const filename of collectReferencedImageFilenames(catalogue)) {
      const sha = sitesBlobMap.get(filename);
      if (sha) publishedBlobHashes[filename] = sha;
    }
    const imageSig = createHash("sha256")
      .update(JSON.stringify(Object.entries(publishedBlobHashes).sort()), "utf8")
      .digest("hex")
      .slice(0, 8);
    return {
      catalogue,
      publishedBlobHashes,
      versionHash: `${headSha.slice(0, 12)}-${hashCatalogueJson(rawJson).slice(0, 8)}-${imageSig}`,
      headSha,
      mode: "github",
    };
  }

  // Local dev or build without GITHUB_TOKEN
  const local = await readLocalCatalogueFile();
  const localBlobMap = await computeLocalPublicSitesBlobMap(process.cwd(), local.catalogue);
  const publishedBlobHashes = Object.fromEntries(localBlobMap.entries());
  const imageSig = createHash("sha256")
    .update(JSON.stringify(Object.entries(publishedBlobHashes).sort()), "utf8")
    .digest("hex")
    .slice(0, 8);
  return {
    catalogue: local.catalogue,
    publishedBlobHashes,
    versionHash: `${local.sha}-${imageSig}`,
    headSha: local.sha,
    mode: "local",
  };
}

/**
 * Public entry point for the live Atlas. Catches transient GitHub errors outside `'use cache'`
 * so failed reads prefer last-known-good live data (or bundled fallback) without poisoning cache.
 */
export async function loadPublishedCatalogue(): Promise<PublishedCatalogueResult> {
  try {
    const fresh = await fetchPublishedCatalogueCached();
    const blobMap = new Map(Object.entries(fresh.publishedBlobHashes));
    const result: PublishedCatalogueResult = {
      catalogue: resolveRuntimeMediaUrls(fresh.catalogue, blobMap),
      versionHash: fresh.versionHash,
      headSha: fresh.headSha,
      degraded: false,
      mode: fresh.mode,
    };
    lastKnownGoodPublished = result;
    return result;
  } catch (err) {
    console.error("[catalogue-store] Falling back after live catalogue load error:", err);
    if (lastKnownGoodPublished) {
      return { ...lastKnownGoodPublished, degraded: true };
    }
    const fallbackJson = serializeCatalogue(BUNDLED_CATALOGUE);
    return {
      catalogue: BUNDLED_CATALOGUE,
      versionHash: `fallback-${hashCatalogueJson(fallbackJson)}`,
      headSha: null,
      degraded: true,
      mode: getGitHubConfig() ? "github" : "local",
    };
  }
}

export async function loadPublishedCatalogueVersion(): Promise<{
  versionHash: string;
  degraded: boolean;
}> {
  const res = await loadPublishedCatalogue();
  return { versionHash: res.versionHash, degraded: res.degraded };
}

/**
 * Uncached admin loader. Always reads pinned `HEAD` directly from GitHub (or disk in local dev).
 * Never falls back to stale bundled data in GitHub mode.
 */
export async function loadAdminCatalogue(opts?: {
  rootDir?: string;
  githubClient?: GitHubClient;
}): Promise<AdminCatalogueResult> {
  const mode = getStorageMode(opts?.githubClient);
  if (mode === "github") {
    const client = createGitHubClientOrNull(opts?.githubClient)!;
    const branch = getGitHubConfig()?.branch ?? "main";
    const headSha = await client.getBranchHeadSha();
    const [{ catalogue }, sitesBlobMap] = await Promise.all([
      readGitHubCatalogueAtCommit(client, headSha),
      client.getPublicSitesBlobMap(headSha),
    ]);
    return {
      catalogue,
      headSha,
      mode: "github",
      branch,
      mediaDisplayUrls: buildMediaDisplayUrlMap(catalogue, sitesBlobMap),
    };
  }

  const rootDir = opts?.rootDir ?? process.cwd();
  const local = await readLocalCatalogueFile(rootDir);
  const localBlobMap = await computeLocalPublicSitesBlobMap(rootDir, local.catalogue);
  return {
    catalogue: local.catalogue,
    headSha: local.sha,
    mode: "local",
    branch: "local-workspace",
    mediaDisplayUrls: buildMediaDisplayUrlMap(local.catalogue, localBlobMap),
  };
}

// ---------------------------------------------------------------------------
// Local revision snapshot store (.cache/admin-revisions/)
// ---------------------------------------------------------------------------

type LocalRevisionRecord = {
  sha: string;
  shortSha: string;
  message: string;
  date: string;
  author: string;
  /** Map of filename -> Git blob SHA-1 stored in `.cache/admin-revisions/blobs/` */
  imageBlobs: Record<string, string>;
};

async function ensureLocalRevisionDirs(rootDir: string): Promise<{
  revDir: string;
  blobsDir: string;
  indexPath: string;
}> {
  const revDir = join(/*turbopackIgnore: true*/ rootDir, ".cache/admin-revisions");
  const blobsDir = join(/*turbopackIgnore: true*/ revDir, "blobs");
  await mkdir(/*turbopackIgnore: true*/ blobsDir, { recursive: true });
  return { revDir, blobsDir, indexPath: join(/*turbopackIgnore: true*/ revDir, "index.json") };
}

async function readLocalRevisionIndex(rootDir: string): Promise<LocalRevisionRecord[]> {
  const { indexPath } = await ensureLocalRevisionDirs(rootDir);
  try {
    const raw = await readFile(/*turbopackIgnore: true*/ indexPath, "utf8");
    return JSON.parse(raw) as LocalRevisionRecord[];
  } catch {
    return [];
  }
}

async function snapshotLocalRevision(
  rootDir: string,
  catalogue: CatalogueDocument,
  rawJson: string,
  message: string,
): Promise<LocalRevisionRecord> {
  const { revDir, blobsDir, indexPath } = await ensureLocalRevisionDirs(rootDir);
  const existing = await readLocalRevisionIndex(rootDir);

  const imageBlobs: Record<string, string> = {};
  const referenced = collectReferencedImageFilenames(catalogue);
  for (const filename of referenced) {
    const imgPath = join(/*turbopackIgnore: true*/ rootDir, "public/sites", filename);
    const bytes = await readFile(/*turbopackIgnore: true*/ imgPath);
    const blobHash = gitBlobSha1(bytes);
    imageBlobs[filename] = blobHash;
    const blobPath = join(/*turbopackIgnore: true*/ blobsDir, blobHash);
    try {
      await readFile(/*turbopackIgnore: true*/ blobPath);
    } catch {
      const tmpBlob = `${blobPath}.tmp-${randomUUID()}`;
      await writeFile(/*turbopackIgnore: true*/ tmpBlob, bytes);
      await rename(/*turbopackIgnore: true*/ tmpBlob, blobPath);
    }
  }

  const nowIso = new Date().toISOString();
  const sha = createHash("sha256")
    .update(`${rawJson}:${nowIso}:${existing.length}:${randomUUID()}`, "utf8")
    .digest("hex");
  const record: LocalRevisionRecord = {
    sha,
    shortSha: sha.slice(0, 7),
    message,
    date: nowIso,
    author: "Local Curator",
    imageBlobs,
  };

  await writeFile(/*turbopackIgnore: true*/ join(revDir, `${sha}.json`), rawJson, "utf8");
  const nextIndex = [record, ...existing].slice(0, 50);
  const tmpIndex = `${indexPath}.tmp-${randomUUID()}`;
  await writeFile(/*turbopackIgnore: true*/ tmpIndex, `${JSON.stringify(nextIndex, null, 2)}\n`, "utf8");
  await rename(/*turbopackIgnore: true*/ tmpIndex, indexPath);
  return record;
}

// ---------------------------------------------------------------------------
// Media staging & published media bridge
// ---------------------------------------------------------------------------

export async function stageMediaFile(
  buffer: Buffer,
  siteId: string,
  opts?: { rootDir?: string; githubClient?: GitHubClient },
): Promise<SignedStagingReceipt> {
  const safeSiteId = siteId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20) || "site";
  const verified = await verifyUploadedImage(buffer);
  const filename = `${safeSiteId}-${verified.sha256.slice(0, 8)}.${verified.ext}`;
  if (!SAFE_SITE_IMAGE_FILENAME_RE.test(filename)) {
    throw new StoreValidationError("Generated image filename is invalid.");
  }

  const mode = getStorageMode(opts?.githubClient);
  let blobSha: string;

  if (mode === "github") {
    const client = createGitHubClientOrNull(opts?.githubClient)!;
    blobSha = await client.createBlobFromBuffer(buffer);
  } else {
    const rootDir = opts?.rootDir ?? process.cwd();
    const stagedDir = join(/*turbopackIgnore: true*/ rootDir, ".cache/staged-media");
    await mkdir(/*turbopackIgnore: true*/ stagedDir, { recursive: true });
    blobSha = gitBlobSha1(buffer);
    await writeFile(/*turbopackIgnore: true*/ join(stagedDir, `${blobSha}-${filename}`), buffer);
  }

  return signStagingReceipt({
    blobSha,
    filename,
    src: `/sites/${filename}`,
    width: verified.width,
    height: verified.height,
    mimeType: verified.mimeType,
  });
}

function mimeTypeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

/**
 * Serves bytes ONLY for image filenames referenced by the currently published catalogue.
 * Never exposes unpublished staged files or arbitrary repository files.
 */
export async function loadPublishedMediaBytes(
  filename: string,
  opts?: { rootDir?: string; githubClient?: GitHubClient },
): Promise<{ bytes: Buffer; mimeType: string; contentTag: string } | null> {
  if (!SAFE_SITE_IMAGE_FILENAME_RE.test(filename)) return null;

  const client = createGitHubClientOrNull(opts?.githubClient);
  if (client) {
    const published = await fetchPublishedCatalogueCached();
    const blobSha = published.publishedBlobHashes[filename];
    if (!blobSha) return null;

    const bytes = await client.getBlobBytes(blobSha);
    return {
      bytes,
      mimeType: mimeTypeFromFilename(filename),
      contentTag: blobSha.slice(0, 12),
    };
  }

  const rootDir = opts?.rootDir ?? process.cwd();
  const local = await readLocalCatalogueFile(rootDir);
  const referenced = collectReferencedImageFilenames(local.catalogue);
  if (!referenced.has(filename)) return null;

  try {
    const bytes = await readFile(/*turbopackIgnore: true*/ join(rootDir, "public/sites", filename));
    return {
      bytes,
      mimeType: mimeTypeFromFilename(filename),
      contentTag: gitBlobSha1(bytes).slice(0, 12),
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Atomic Save & Publish
// ---------------------------------------------------------------------------

function revalidateCatalogueCaches(): boolean {
  try {
    revalidateTag(CATALOGUE_CACHE_TAG, { expire: 0 });
    revalidatePath("/");
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Expected when invoked from unit tests outside Next.js request lifecycle
    if (!msg.includes("static generation store") && !msg.includes("incrementalCache")) {
      console.error("[catalogue-store] Cache revalidation failed:", err);
    }
    return false;
  }
}

export async function saveCatalogue(params: {
  catalogue: unknown;
  baseSha: string;
  commitMessage?: string;
  stagingReceipts?: unknown[];
  rootDir?: string;
  githubClient?: GitHubClient;
}): Promise<SaveCatalogueResult> {
  const mode = getStorageMode(params.githubClient);

  // Structural validation BEFORE normalization so malformed payloads return 422 instead of 500.
  const rawIssues = validateCatalogueDocument(params.catalogue);
  if (rawIssues.length > 0) {
    throw new StoreValidationError("Catalogue validation failed.", rawIssues);
  }

  const normalized = pruneOrphanGroupOverrides(
    normalizeCatalogueDocument(params.catalogue as CatalogueDocument),
  );
  const issues = validateCatalogueDocument(normalized);
  if (issues.length > 0) {
    throw new StoreValidationError("Catalogue validation failed.", issues);
  }

  // Verify every submitted staging receipt against server HMAC + expiry + referenced metadata
  const verifiedReceiptsBySrc = new Map<string, SignedStagingReceipt>();
  for (const rawReceipt of params.stagingReceipts ?? []) {
    const verified = verifyStagingReceipt(rawReceipt);
    if (!verified) {
      throw new StoreValidationError(
        "A staged photo receipt is invalid or expired. Please re-upload the photograph and try saving again.",
      );
    }
    verifiedReceiptsBySrc.set(verified.src, verified);
  }

  // Ensure any site image or detailImage using a staged receipt matches its exact server-verified dimensions
  const usedReceipts = new Map<string, SignedStagingReceipt>();
  for (const site of normalized.sites) {
    for (const img of [site.image, site.detailImage]) {
      if (!img) continue;
      const receipt = verifiedReceiptsBySrc.get(img.src);
      if (receipt) {
        if (img.width !== receipt.width || img.height !== receipt.height) {
          throw new StoreValidationError(
            `Image dimensions for site #${site.id} do not match the uploaded photograph.`,
          );
        }
        usedReceipts.set(receipt.filename, receipt);
      }
    }
  }

  const nextJson = serializeCatalogue(normalized);
  const nextImages = collectReferencedImageFilenames(normalized);

  if (mode === "github") {
    const client = createGitHubClientOrNull(params.githubClient)!;
    const currentHeadSha = await client.getBranchHeadSha();
    if (currentHeadSha !== params.baseSha) {
      throw new StoreConflictError(currentHeadSha);
    }

    const [{ catalogue: prevCatalogue }, prevSitesTree] = await Promise.all([
      readGitHubCatalogueAtCommit(client, params.baseSha),
      client.getPublicSitesBlobMap(params.baseSha),
    ]);
    const prevImages = collectReferencedImageFilenames(prevCatalogue);

    // Every referenced image must either already exist in baseSha's public/sites/ tree OR have a verified receipt.
    for (const filename of nextImages) {
      if (!prevSitesTree.has(filename) && !usedReceipts.has(filename)) {
        throw new StoreValidationError(
          `Referenced photo "/sites/${filename}" is not committed and has no valid upload receipt. Please re-upload it.`,
        );
      }
    }

    // Derive deletions strictly server-side: only files referenced before, unreferenced now, AND present in parent tree.
    const deletePaths: string[] = [];
    for (const oldFilename of prevImages) {
      if (!nextImages.has(oldFilename) && prevSitesTree.has(oldFilename)) {
        deletePaths.push(`public/sites/${oldFilename}`);
      }
    }

    const blobWrites = [...usedReceipts.values()].map((r) => ({
      path: `public/sites/${r.filename}`,
      blobSha: r.blobSha,
    }));

    const diff = diffCatalogues(prevCatalogue, normalized);
    const message = params.commitMessage?.trim() || buildDefaultCommitMessage(diff);

    try {
      const committed = await client.commitCatalogueAtomically({
        baseSha: params.baseSha,
        message,
        catalogueJson: nextJson,
        blobWrites,
        deletePaths,
      });

      const revalidated = revalidateCatalogueCaches();
      return {
        headSha: committed.commitSha,
        shortSha: committed.shortSha,
        committedAt: committed.committedAt,
        commitUrl: committed.commitUrl,
        message,
        diff,
        revalidated,
      };
    } catch (err) {
      if (err instanceof GitHubConflictError) {
        throw new StoreConflictError(err.currentHeadSha, err.message);
      }
      throw err;
    }
  }

  // Local filesystem mode — serialized via mutex lock with full preflight + rollback safety.
  const rootDir = params.rootDir ?? process.cwd();
  return withLocalWriteLock(rootDir, async () => {
    const prev = await readLocalCatalogueFile(rootDir);
    if (params.baseSha && prev.sha !== params.baseSha) {
      throw new StoreConflictError(prev.sha);
    }

    const publicSitesDir = join(/*turbopackIgnore: true*/ rootDir, "public/sites");
    await mkdir(/*turbopackIgnore: true*/ publicSitesDir, { recursive: true });
    const stagedDir = join(/*turbopackIgnore: true*/ rootDir, ".cache/staged-media");

    // 1. PREFLIGHT: Read and hash-verify ALL staged uploads BEFORE modifying public/sites/
    const preparedStaged = new Map<string, { bytes: Buffer; stagedPath: string }>();
    for (const receipt of usedReceipts.values()) {
      const stagedPath = join(/*turbopackIgnore: true*/ stagedDir, `${receipt.blobSha}-${receipt.filename}`);
      let bytes: Buffer;
      try {
        bytes = await readFile(/*turbopackIgnore: true*/ stagedPath);
      } catch {
        throw new StoreValidationError(
          `Staged photo "${receipt.filename}" could not be found on disk. Please re-upload it.`,
        );
      }
      if (gitBlobSha1(bytes) !== receipt.blobSha) {
        throw new StoreValidationError(
          `Staged photo "${receipt.filename}" failed integrity verification. Please re-upload it.`,
        );
      }
      preparedStaged.set(receipt.filename, { bytes, stagedPath });
    }

    // 2. PREFLIGHT: Verify every non-staged referenced photo already exists on disk
    for (const filename of nextImages) {
      if (preparedStaged.has(filename)) continue;
      try {
        await readFile(/*turbopackIgnore: true*/ join(publicSitesDir, filename));
      } catch {
        throw new StoreValidationError(
          `Referenced photo "/sites/${filename}" does not exist in public/sites/.`,
        );
      }
    }

    // Ensure baseline snapshot exists before first local mutation
    const existingRevs = await readLocalRevisionIndex(rootDir);
    if (existingRevs.length === 0) {
      await snapshotLocalRevision(rootDir, prev.catalogue, prev.rawJson, "Initial catalogue baseline");
    }

    // 3. Preserve rollback copies for any overwritten image files, then write staged images
    const rollbackCopies = new Map<string, Buffer | null>();
    let catalogueReplaced = false;
    const cataloguePath = join(/*turbopackIgnore: true*/ rootDir, "data/catalogue.json");
    try {
      for (const [filename, { bytes }] of preparedStaged.entries()) {
        const destPath = join(/*turbopackIgnore: true*/ publicSitesDir, filename);
        try {
          rollbackCopies.set(filename, await readFile(/*turbopackIgnore: true*/ destPath));
        } catch {
          rollbackCopies.set(filename, null);
        }
        const tmpImg = `${destPath}.tmp-${randomUUID()}`;
        await writeFile(/*turbopackIgnore: true*/ tmpImg, bytes);
        await rename(/*turbopackIgnore: true*/ tmpImg, destPath);
      }

      // 4. Atomically replace data/catalogue.json
      const tmpPath = `${cataloguePath}.tmp-${randomUUID()}`;
      await writeFile(/*turbopackIgnore: true*/ tmpPath, nextJson, "utf8");
      await rename(/*turbopackIgnore: true*/ tmpPath, cataloguePath);
      catalogueReplaced = true;

      const diff = diffCatalogues(prev.catalogue, normalized);
      const message = params.commitMessage?.trim() || buildDefaultCommitMessage(diff);
      const record = await snapshotLocalRevision(rootDir, normalized, nextJson, message);

      // 5. Only AFTER catalogue + snapshot succeed, clean up staged originals and orphaned images
      for (const { stagedPath } of preparedStaged.values()) {
        await unlink(/*turbopackIgnore: true*/ stagedPath).catch(() => {});
      }
      const prevImages = collectReferencedImageFilenames(prev.catalogue);
      for (const oldFilename of prevImages) {
        if (!nextImages.has(oldFilename)) {
          await unlink(/*turbopackIgnore: true*/ join(publicSitesDir, oldFilename)).catch(() => {});
        }
      }

      const newSha = hashCatalogueJson(nextJson);
      const revalidated = revalidateCatalogueCaches();
      return {
        headSha: newSha,
        shortSha: record.shortSha,
        committedAt: record.date,
        commitUrl: null,
        message,
        diff,
        revalidated,
      };
    } catch (err) {
      // Roll back catalogue.json AND newly written image files if publish/snapshot failed mid-flight
      if (catalogueReplaced) {
        const rollbackTmp = `${cataloguePath}.rollback-${randomUUID()}`;
        await writeFile(/*turbopackIgnore: true*/ rollbackTmp, prev.rawJson, "utf8")
          .then(() => rename(/*turbopackIgnore: true*/ rollbackTmp, cataloguePath))
          .catch(() => {});
      }
      for (const [filename, previousBytes] of rollbackCopies.entries()) {
        const destPath = join(/*turbopackIgnore: true*/ publicSitesDir, filename);
        if (previousBytes === null) {
          await unlink(/*turbopackIgnore: true*/ destPath).catch(() => {});
        } else {
          await writeFile(/*turbopackIgnore: true*/ destPath, previousBytes).catch(() => {});
        }
      }
      throw err;
    }
  });
}

// ---------------------------------------------------------------------------
// Revisions & One-Click Restore
// ---------------------------------------------------------------------------

export async function listRevisions(opts?: {
  limit?: number;
  rootDir?: string;
  githubClient?: GitHubClient;
}): Promise<RevisionSummary[]> {
  const mode = getStorageMode(opts?.githubClient);
  if (mode === "github") {
    const client = createGitHubClientOrNull(opts?.githubClient)!;
    const commits: GitCommitSummary[] = await client.listCatalogueCommits(opts?.limit ?? 30);
    return commits.map((c) => ({
      sha: c.sha,
      shortSha: c.shortSha,
      message: c.message,
      date: c.date,
      author: c.author,
      url: c.url,
    }));
  }

  const rootDir = opts?.rootDir ?? process.cwd();
  const index = await readLocalRevisionIndex(rootDir);
  return index.slice(0, opts?.limit ?? 30).map((r) => ({
    sha: r.sha,
    shortSha: r.shortSha,
    message: r.message,
    date: r.date,
    author: r.author,
    url: null,
  }));
}

export async function getRevisionDiff(
  targetSha: string,
  opts?: { rootDir?: string; githubClient?: GitHubClient },
): Promise<{
  targetSha: string;
  shortSha: string;
  diffFromLive: CatalogueDiffSummary;
  targetSiteCount: number;
  targetSourceCount: number;
}> {
  if (!/^[a-f0-9]{7,64}$/i.test(targetSha)) {
    throw new StoreValidationError("Invalid revision identifier.");
  }

  const mode = getStorageMode(opts?.githubClient);
  if (mode === "github") {
    const client = createGitHubClientOrNull(opts?.githubClient)!;
    const headSha = await client.getBranchHeadSha();
    const [
      { catalogue: live },
      liveSitesTree,
      { catalogue: target },
      targetSitesTree,
    ] = await Promise.all([
      readGitHubCatalogueAtCommit(client, headSha),
      client.getPublicSitesBlobMap(headSha),
      readGitHubCatalogueAtCommit(client, targetSha),
      client.getPublicSitesBlobMap(targetSha),
    ]);

    const changedImages: string[] = [];
    for (const filename of collectReferencedImageFilenames(target)) {
      if (liveSitesTree.get(filename) !== targetSitesTree.get(filename)) {
        changedImages.push(filename);
      }
    }

    return {
      targetSha,
      shortSha: targetSha.slice(0, 7),
      diffFromLive: diffCatalogues(live, target, changedImages),
      targetSiteCount: target.sites.length,
      targetSourceCount: target.sources.length,
    };
  }

  const rootDir = opts?.rootDir ?? process.cwd();
  const { revDir } = await ensureLocalRevisionDirs(rootDir);
  const live = await readLocalCatalogueFile(rootDir);
  const index = await readLocalRevisionIndex(rootDir);
  const record = index.find((r) => r.sha === targetSha);
  let targetRaw: string;
  try {
    targetRaw = await readFile(/*turbopackIgnore: true*/ join(revDir, `${targetSha}.json`), "utf8");
  } catch {
    throw new StoreNotFoundError(`Revision ${targetSha.slice(0, 7)} not found.`);
  }
  const target = migrateLegacyCatalogueDocument(JSON.parse(targetRaw)) as CatalogueDocument;
  const liveBlobMap = await computeLocalPublicSitesBlobMap(rootDir, live.catalogue);
  const changedImages: string[] = [];
  if (record) {
    for (const filename of collectReferencedImageFilenames(target)) {
      const targetBlob = record.imageBlobs[filename];
      if (targetBlob && liveBlobMap.get(filename) !== targetBlob) {
        changedImages.push(filename);
      }
    }
  }

  return {
    targetSha,
    shortSha: targetSha.slice(0, 7),
    diffFromLive: diffCatalogues(live.catalogue, target, changedImages),
    targetSiteCount: target.sites.length,
    targetSourceCount: target.sources.length,
  };
}

export async function restoreRevision(params: {
  targetSha: string;
  baseSha: string;
  rootDir?: string;
  githubClient?: GitHubClient;
}): Promise<SaveCatalogueResult> {
  if (!/^[a-f0-9]{7,64}$/i.test(params.targetSha)) {
    throw new StoreValidationError("Invalid revision identifier.");
  }

  const mode = getStorageMode(params.githubClient);
  if (mode === "github") {
    const client = createGitHubClientOrNull(params.githubClient)!;
    const currentHeadSha = await client.getBranchHeadSha();
    if (currentHeadSha !== params.baseSha) {
      throw new StoreConflictError(currentHeadSha);
    }

    const [
      { catalogue: liveCatalogue },
      headSitesTree,
      { catalogue: targetCatalogue },
      targetSitesTree,
    ] = await Promise.all([
      readGitHubCatalogueAtCommit(client, params.baseSha),
      client.getPublicSitesBlobMap(params.baseSha),
      readGitHubCatalogueAtCommit(client, params.targetSha),
      client.getPublicSitesBlobMap(params.targetSha),
    ]);

    const normalizedTarget = pruneOrphanGroupOverrides(normalizeCatalogueDocument(targetCatalogue));
    const issues = validateCatalogueDocument(normalizedTarget);
    if (issues.length > 0) {
      throw new StoreValidationError("Target revision failed validation and cannot be restored.", issues);
    }

    const targetImages = collectReferencedImageFilenames(normalizedTarget);
    const liveImages = collectReferencedImageFilenames(liveCatalogue);

    // Restore BOTH missing AND SHA-changed image blobs from the target commit's tree.
    const blobWrites: { path: string; blobSha: string }[] = [];
    const changedImages: string[] = [];
    for (const filename of targetImages) {
      const targetBlobSha = targetSitesTree.get(filename);
      if (!targetBlobSha) {
        throw new StoreValidationError(
          `Cannot restore revision ${params.targetSha.slice(0, 7)}: photo "/sites/${filename}" is missing from that commit.`,
        );
      }
      const headBlobSha = headSitesTree.get(filename);
      if (headBlobSha !== targetBlobSha) {
        blobWrites.push({
          path: `public/sites/${filename}`,
          blobSha: targetBlobSha,
        });
        changedImages.push(filename);
      }
    }

    // Delete images that were added after targetSha and are no longer referenced.
    const deletePaths: string[] = [];
    for (const filename of liveImages) {
      if (!targetImages.has(filename) && headSitesTree.has(filename)) {
        deletePaths.push(`public/sites/${filename}`);
      }
    }

    const targetJson = serializeCatalogue(normalizedTarget);
    const diff = diffCatalogues(liveCatalogue, normalizedTarget, changedImages);
    const message = `admin: restore catalogue to revision ${params.targetSha.slice(0, 7)}`;

    try {
      const committed = await client.commitCatalogueAtomically({
        baseSha: params.baseSha,
        message,
        catalogueJson: targetJson,
        blobWrites,
        deletePaths,
      });

      const revalidated = revalidateCatalogueCaches();
      return {
        headSha: committed.commitSha,
        shortSha: committed.shortSha,
        committedAt: committed.committedAt,
        commitUrl: committed.commitUrl,
        message,
        diff,
        revalidated,
      };
    } catch (err) {
      if (err instanceof GitHubConflictError) {
        throw new StoreConflictError(err.currentHeadSha, err.message);
      }
      throw err;
    }
  }

  // Local mode restore — serialized via mutex lock with full preflight + rollback safety.
  const rootDir = params.rootDir ?? process.cwd();
  return withLocalWriteLock(rootDir, async () => {
    const live = await readLocalCatalogueFile(rootDir);
    if (params.baseSha && live.sha !== params.baseSha) {
      throw new StoreConflictError(live.sha);
    }

    const { revDir, blobsDir } = await ensureLocalRevisionDirs(rootDir);
    const index = await readLocalRevisionIndex(rootDir);
    const record = index.find((r) => r.sha === params.targetSha);
    if (!record) {
      throw new StoreNotFoundError(`Revision ${params.targetSha.slice(0, 7)} not found.`);
    }

    const targetRaw = await readFile(/*turbopackIgnore: true*/ join(revDir, `${record.sha}.json`), "utf8");
    const targetParsed = migrateLegacyCatalogueDocument(JSON.parse(targetRaw)) as CatalogueDocument;
    const rawIssues = validateCatalogueDocument(targetParsed);
    if (rawIssues.length > 0) {
      throw new StoreValidationError("Target revision failed validation.", rawIssues);
    }
    const targetCatalogue = pruneOrphanGroupOverrides(normalizeCatalogueDocument(targetParsed));

    const publicSitesDir = join(/*turbopackIgnore: true*/ rootDir, "public/sites");
    await mkdir(/*turbopackIgnore: true*/ publicSitesDir, { recursive: true });
    const targetImages = collectReferencedImageFilenames(targetCatalogue);
    const liveImages = collectReferencedImageFilenames(live.catalogue);

    // 1. PREFLIGHT: Load & verify ALL target image blobs BEFORE mutating anything in public/sites/
    const pendingWrites = new Map<string, Buffer>();
    const changedImages: string[] = [];
    for (const filename of targetImages) {
      const expectedBlobHash = record.imageBlobs[filename];
      const destPath = join(/*turbopackIgnore: true*/ publicSitesDir, filename);
      if (!expectedBlobHash) {
        try {
          await readFile(/*turbopackIgnore: true*/ destPath);
          continue;
        } catch {
          throw new StoreValidationError(
            `Cannot restore revision ${record.shortSha}: photo "/sites/${filename}" is unavailable.`,
          );
        }
      }
      let currentHash: string | null = null;
      try {
        const existingBytes = await readFile(/*turbopackIgnore: true*/ destPath);
        currentHash = gitBlobSha1(existingBytes);
      } catch {
        currentHash = null;
      }
      if (currentHash !== expectedBlobHash) {
        let blobBytes: Buffer;
        try {
          blobBytes = await readFile(/*turbopackIgnore: true*/ join(blobsDir, expectedBlobHash));
        } catch {
          throw new StoreValidationError(
            `Cannot restore revision ${record.shortSha}: stored blob for "/sites/${filename}" is missing.`,
          );
        }
        pendingWrites.set(filename, blobBytes);
        changedImages.push(filename);
      }
    }

    // 2. Apply image replacements with rollback tracking, then replace catalogue.json + snapshot
    const rollbackCopies = new Map<string, Buffer | null>();
    let catalogueReplaced = false;
    const cataloguePath = join(/*turbopackIgnore: true*/ rootDir, "data/catalogue.json");
    try {
      for (const [filename, blobBytes] of pendingWrites.entries()) {
        const destPath = join(/*turbopackIgnore: true*/ publicSitesDir, filename);
        try {
          rollbackCopies.set(filename, await readFile(/*turbopackIgnore: true*/ destPath));
        } catch {
          rollbackCopies.set(filename, null);
        }
        const tmpImg = `${destPath}.tmp-${randomUUID()}`;
        await writeFile(/*turbopackIgnore: true*/ tmpImg, blobBytes);
        await rename(/*turbopackIgnore: true*/ tmpImg, destPath);
      }

      const nextJson = serializeCatalogue(targetCatalogue);
      const tmpPath = `${cataloguePath}.tmp-${randomUUID()}`;
      await writeFile(/*turbopackIgnore: true*/ tmpPath, nextJson, "utf8");
      await rename(/*turbopackIgnore: true*/ tmpPath, cataloguePath);
      catalogueReplaced = true;

      const diff = diffCatalogues(live.catalogue, targetCatalogue, changedImages);
      const message = `admin: restore catalogue to revision ${record.shortSha}`;
      const savedRecord = await snapshotLocalRevision(rootDir, targetCatalogue, nextJson, message);

      // 3. Defer orphan deletions until AFTER catalogue + snapshot succeed
      for (const filename of liveImages) {
        if (!targetImages.has(filename)) {
          await unlink(/*turbopackIgnore: true*/ join(publicSitesDir, filename)).catch(() => {});
        }
      }

      const newSha = hashCatalogueJson(nextJson);
      const revalidated = revalidateCatalogueCaches();
      return {
        headSha: newSha,
        shortSha: savedRecord.shortSha,
        committedAt: savedRecord.date,
        commitUrl: null,
        message,
        diff,
        revalidated,
      };
    } catch (err) {
      if (catalogueReplaced) {
        const rollbackTmp = `${cataloguePath}.rollback-${randomUUID()}`;
        await writeFile(/*turbopackIgnore: true*/ rollbackTmp, live.rawJson, "utf8")
          .then(() => rename(/*turbopackIgnore: true*/ rollbackTmp, cataloguePath))
          .catch(() => {});
      }
      for (const [filename, previousBytes] of rollbackCopies.entries()) {
        const destPath = join(/*turbopackIgnore: true*/ publicSitesDir, filename);
        if (previousBytes === null) {
          await unlink(/*turbopackIgnore: true*/ destPath).catch(() => {});
        } else {
          await writeFile(/*turbopackIgnore: true*/ destPath, previousBytes).catch(() => {});
        }
      }
      throw err;
    }
  });
}
