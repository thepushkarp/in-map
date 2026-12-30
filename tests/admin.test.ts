import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUNDLED_CATALOGUE } from "../data/sites";
import {
  assertSameOriginCsrf,
  createSessionToken,
  signStagingReceipt,
  verifyPassword,
  verifySessionToken,
  verifyStagingReceipt,
} from "../lib/admin-auth";
import {
  coordKey,
  deriveCatalogue,
  nextSiteId,
  parseCoordinateInput,
  pruneOrphanGroupOverrides,
  type CatalogueDocument,
} from "../lib/catalogue";
import { buildDefaultCommitMessage, diffCatalogues } from "../lib/catalogue-diff";
import {
  buildMediaDisplayUrlMap,
  getRevisionDiff,
  gitBlobSha1,
  listRevisions,
  loadAdminCatalogue,
  loadPublishedMediaBytes,
  resolveRuntimeMediaUrls,
  restoreRevision,
  saveCatalogue,
  stageMediaFile,
  StoreConflictError,
  StoreValidationError,
} from "../lib/catalogue-store";
import {
  normalizeCatalogueDocument,
  validateCatalogueDocument,
} from "../lib/catalogue-validation";
import { getGitHubConfig, GitHubApiError, GitHubClient, type FetchLike } from "../lib/github-client";
import { verifyUploadedImage } from "../lib/image-verify";

const VALID_PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const VALID_PNG_RED = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==",
  "base64",
);

function makeMinimalDoc(): CatalogueDocument {
  return {
    version: 1,
    nextSiteNumber: 3,
    sections: [
      { id: 1, label: "UNESCO proposal", shortLabel: "UNESCO" },
      { id: 2, label: "Central India", shortLabel: "Central" },
    ],
    sources: [
      { code: "U", citation: "UNESCO Tentative List 6805.", url: "https://whc.unesco.org/en/tentativelists/6805/" },
      { code: "KD", citation: "Krishna Deva, Temples of North India." },
    ],
    sites: [
      {
        id: "001",
        section: 1,
        name: "Sanchi Temple 17",
        location: "Sanchi, Raisen, Madhya Pradesh",
        category: "temple",
        motif: "shrine",
        coordinates: [77.73965, 23.47944],
        coordinateDisplay: "23.47944, 77.73965",
        coordinateNote: "UNESCO component 1",
        dating: "Early fifth century CE",
        patron: "Unknown",
        motive: "Buddhist precinct devotional shrine",
        description: "A square stone cell opens onto a four-column porch in the Buddhist precinct.",
        sources: [{ code: "U", detail: "1" }],
        image: {
          src: "/sites/001.png",
          caption: "Temple 17",
          credit: "Photographer",
          licence: "CC BY-SA 4.0",
          width: 1,
          height: 1,
        },
        factCheck: { verdict: "ok" },
      },
      {
        id: "002",
        section: 1,
        name: "Sanchi Pillar 26",
        location: "Sanchi, Raisen, Madhya Pradesh",
        category: "archaeological_site",
        motif: "pillar",
        coordinates: [77.73965, 23.47944],
        coordinateDisplay: "23.47944, 77.73965",
        coordinateNote: "UNESCO component 1",
        dating: "Fifth century CE",
        patron: "Unknown",
        description: "A freestanding stone pillar on the main terrace near Stupa 1.",
        sources: [{ code: "KD", detail: "p. 9" }],
        tabLabel: "Pillar 26",
        factCheck: { verdict: "minor", commissionLabel: "Later Gupta", commissionNote: "Later phase." },
      },
    ],
    groupOverrides: {
      "23.47944,77.73965": {
        label: "Sanchi",
      },
    },
  };
}

describe("catalogue derivation, validation & diffing", () => {
  test("derives co-located complexes, groupOverrides, motive, monotonic IDs, and dynamic GeoJSON", () => {
    const doc = makeMinimalDoc();
    const derived = deriveCatalogue(doc);

    expect(derived.sites).toHaveLength(2);
    expect(derived.siteGroups).toHaveLength(1);
    const group = derived.siteGroups[0];
    expect(group.label).toBe("Sanchi");
    expect(group.category).toBe("temple");
    expect(group.entryIds).toEqual(["001", "002"]);
    expect(group.isNonGupta).toBe(false);
    expect(group.periodBucket).toBe("gupta");
    expect(derived.groupTabLabels["002"]).toBe("Pillar 26");
    expect(derived.sitesById.get("001")?.motive).toBe("Buddhist precinct devotional shrine");
    expect(derived.sitesGeoJson.features[0].properties.category).toBe("temple");
    expect(derived.sitesGeoJson.features[0].properties.motif).toBe("sanchi");
    expect(derived.sitesGeoJson.features[0].properties.periodBucket).toBe("gupta");
    expect(nextSiteId(doc.sites, doc.nextSiteNumber)).toBe("003");

    // Pure regional, pure later, and mixed regional+later groups derive exact 3-way periodBucket
    const regionalOnly = structuredClone(doc);
    regionalOnly.sites[0].factCheck = { verdict: "ok", commissionLabel: "Vakataka" };
    const regionalDerived = deriveCatalogue(regionalOnly);
    expect(regionalDerived.siteGroups[0].isNonGupta).toBe(true);
    expect(regionalDerived.siteGroups[0].periodBucket).toBe("regional");
    expect(regionalDerived.sitesGeoJson.features[0].properties.periodBucket).toBe("regional");

    const laterOnly = structuredClone(doc);
    laterOnly.sites[0].factCheck = { verdict: "minor", commissionLabel: "Dakshina Kosala" };
    const laterDerived = deriveCatalogue(laterOnly);
    expect(laterDerived.siteGroups[0].isNonGupta).toBe(true);
    expect(laterDerived.siteGroups[0].periodBucket).toBe("later");
    expect(laterDerived.sitesGeoJson.features[0].properties.periodBucket).toBe("later");

    // Deleting the highest site preserves monotonic nextSiteNumber so ID 002 is never reused
    const afterDelete = pruneOrphanGroupOverrides({
      ...doc,
      sites: [doc.sites[0]],
    });
    expect(afterDelete.nextSiteNumber).toBe(3);
    expect(nextSiteId(afterDelete.sites, afterDelete.nextSiteNumber)).toBe("003");
    // Single remaining site also prunes complex groupOverride
    expect(Object.keys(afterDelete.groupOverrides)).toHaveLength(0);
  });

  test("parses plain coordinates and prefers explicit Google Maps place pin over @ viewport", () => {
    expect(parseCoordinateInput("23.47944, 77.73965")).toEqual({ lat: 23.47944, lng: 77.73965 });
    expect(
      parseCoordinateInput(
        "https://www.google.com/maps/place/Sanchi/@23.48000,77.74000,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d23.47944!4d77.73965",
      ),
    ).toEqual({ lat: 23.47944, lng: 77.73965 });
    expect(
      parseCoordinateInput("https://www.google.com/maps/search/?api=1&query=24.1234,80.5678"),
    ).toEqual({ lat: 24.1234, lng: 80.5678 });
    expect(parseCoordinateInput("https://www.google.com/maps/@25.5,82.1,12z")).toEqual({
      lat: 25.5,
      lng: 82.1,
    });
    expect(parseCoordinateInput("95.0, 200.0")).toBeNull();
    expect(parseCoordinateInput("not coordinates")).toBeNull();
  });

  test("rejects invalid documents (duplicate IDs, unsafe URLs, dangling sources, bad image src)", () => {
    const doc = makeMinimalDoc();
    doc.sites[0].coordinateSourceUrl = "javascript:alert(1)";
    doc.sites[0].sources.push({ code: "NOPE", detail: "1" });
    doc.sites[0].image!.src = "/sites/../../etc/passwd.jpg";
    doc.sites[0].inscription = {
      originalText: "Siddham.",
      translation: "Perfection.",
      brahmiText: "Not Brahmi ASCII",
    };
    doc.sites[1].id = "001";
    doc.sites[1].coordinates = [220, 95];

    const issues = validateCatalogueDocument(doc);
    const paths = issues.map((i) => i.path);
    expect(paths).toContain("sites[0].coordinateSourceUrl");
    expect(paths).toContain("sites[0].sources[1].code");
    expect(paths).toContain("sites[0].image.src");
    expect(paths).toContain("sites[0].inscription.brahmiText");
    expect(paths).toContain("sites[1].id");
    expect(paths).toContain("sites[1].coordinates");
  });

  test("diffs sites, ordering, sources, sections, images, and groupOverrides with zero key-order false positives", () => {
    // Normalizing the bundled catalogue produces zero false-positive diffs
    const normalizedBundled = normalizeCatalogueDocument(BUNDLED_CATALOGUE);
    const noOpDiff = diffCatalogues(BUNDLED_CATALOGUE, normalizedBundled);
    expect(noOpDiff.totalChanges).toBe(0);

    const base = makeMinimalDoc();
    const next = structuredClone(base);
    next.sites[0].motive = "Updated royal motive";
    next.sites.reverse();
    next.groupOverrides[coordKey(next.sites[1].coordinates!)].label = "Sanchi Hill";
    next.sources.push({ code: "NEW", citation: "New excavation monograph." });

    const diff = diffCatalogues(base, next, ["001.png"]);
    expect(diff.sitesModified).toEqual([
      { id: "001", name: "Sanchi Temple 17", changedFields: ["motive"] },
    ]);
    expect(diff.sitesReordered).toBe(true);
    expect(diff.imagesChanged).toEqual(["001.png"]);
    expect(diff.sourcesAdded).toEqual(["NEW"]);
    expect(diff.groupOverridesChanged).toHaveLength(1);
    expect(buildDefaultCommitMessage(diff)).toContain("update #001 Sanchi Temple 17");
  });

  test("rewrites runtime media URLs whenever filename is unbundled OR its content hash differs", () => {
    const doc = makeMinimalDoc();
    const shaA = gitBlobSha1(VALID_PNG_1X1);
    const shaB = gitBlobSha1(VALID_PNG_RED);

    // Same filename, same hash -> stays static /sites/001.png
    const sameMap = buildMediaDisplayUrlMap(doc, new Map([["001.png", shaA]]), { "001.png": shaA });
    expect(sameMap).toEqual({});

    // Same filename, DIFFERENT hash (e.g. after restoring an older photo under same name) -> versioned /api/media/
    const changed = resolveRuntimeMediaUrls(doc, new Map([["001.png", shaB]]), { "001.png": shaA });
    expect(changed.sites[0].image?.src).toBe(`/api/media/001.png?v=${shaB.slice(0, 12)}`);
    expect(doc.sites[0].image?.src).toBe("/sites/001.png");
  });

  test("validates bundled production catalogue cleanly", () => {
    expect(validateCatalogueDocument(BUNDLED_CATALOGUE)).toEqual([]);
  });

  test("validates, normalizes, and diffs optional per-entry motifs while rejecting bespoke choices and complex pin overrides", () => {
    const base = makeMinimalDoc();
    expect(validateCatalogueDocument(base)).toEqual([]);

    // Optional motif omitted (legacy / category-default mode) is valid and normalized cleanly
    const withoutMotif = structuredClone(base);
    withoutMotif.sites[0].motif = undefined;
    expect(validateCatalogueDocument(withoutMotif)).toEqual([]);
    expect(normalizeCatalogueDocument(withoutMotif).sites[0].motif).toBeUndefined();

    // Changing motif is tracked in diffCatalogues independently of category
    const motifChanged = structuredClone(base);
    motifChanged.sites[1].motif = "stupa";
    const diff = diffCatalogues(base, motifChanged);
    expect(diff.sitesModified).toEqual([
      { id: "002", name: "Sanchi Pillar 26", changedFields: ["motif"] },
    ]);

    // Clearing motif back to undefined is also tracked
    const diffCleared = diffCatalogues(base, withoutMotif);
    expect(diffCleared.sitesModified).toEqual([
      { id: "001", name: "Sanchi Temple 17", changedFields: ["motif"] },
    ]);

    // Changing only tags or state is tracked independently in diffCatalogues
    const tagsChanged = structuredClone(base);
    tagsChanged.sites[1].tags = ["inscriptions"];
    expect(diffCatalogues(base, tagsChanged).sitesModified).toEqual([
      { id: "002", name: "Sanchi Pillar 26", changedFields: ["tags"] },
    ]);
    const tagsCleared = structuredClone(tagsChanged);
    tagsCleared.sites[1].tags = undefined;
    expect(diffCatalogues(tagsChanged, tagsCleared).sitesModified).toEqual([
      { id: "002", name: "Sanchi Pillar 26", changedFields: ["tags"] },
    ]);

    const stateChanged = structuredClone(base);
    stateChanged.sites[0].state = "Madhya Pradesh";
    expect(diffCatalogues(base, stateChanged).sitesModified).toEqual([
      { id: "001", name: "Sanchi Temple 17", changedFields: ["state"] },
    ]);
    const stateCleared = structuredClone(stateChanged);
    stateCleared.sites[0].state = undefined;
    expect(diffCatalogues(stateChanged, stateCleared).sitesModified).toEqual([
      { id: "001", name: "Sanchi Temple 17", changedFields: ["state"] },
    ]);

    // Rejects all bespoke motifs in input (even on their matching canonical site ID)
    for (const bespoke of ["sanchi", "bhitargaon", "deogarh", "mehrauli", "dhamekh"]) {
      const badBespoke = structuredClone(base) as unknown as Record<string, unknown>;
      (badBespoke.sites as Record<string, unknown>[])[0].motif = bespoke;
      const issues = validateCatalogueDocument(badBespoke);
      expect(issues.some((i) => i.path === "sites[0].motif")).toBe(true);
    }

    // Rejects unknown motif string
    const badUnknown = structuredClone(base) as unknown as Record<string, unknown>;
    (badUnknown.sites as Record<string, unknown>[])[1].motif = "pagoda";
    expect(validateCatalogueDocument(badUnknown).some((i) => i.path === "sites[1].motif")).toBe(true);

    // Rejects removed shared complex pin category override in raw input
    const badGroupOverride = structuredClone(base) as unknown as Record<string, unknown>;
    (badGroupOverride.groupOverrides as Record<string, Record<string, unknown>>)[
      "23.47944,77.73965"
    ].category = "archaeological_site";
    expect(
      validateCatalogueDocument(badGroupOverride).some(
        (i) => i.path === "groupOverrides.23.47944,77.73965.category",
      ),
    ).toBe(true);
  });
});

describe("admin auth, CSRF & staging receipts", () => {
  const prevPw = process.env.ADMIN_PASSWORD;
  const prevSecret = process.env.ADMIN_SESSION_SECRET;
  const prevOrigin = process.env.APP_ORIGIN;

  beforeEach(() => {
    process.env.ADMIN_PASSWORD = "correct-horse-battery";
    process.env.ADMIN_SESSION_SECRET = "super-secret-signing-key-at-least-32-bytes";
    delete process.env.APP_ORIGIN;
  });

  afterEach(() => {
    if (prevPw === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevPw;
    if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
    else process.env.ADMIN_SESSION_SECRET = prevSecret;
    if (prevOrigin === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = prevOrigin;
  });

  test("verifies password, issues unique tokens, and invalidates sessions on password rotation", () => {
    expect(verifyPassword("correct-horse-battery")).toBe(true);
    expect(verifyPassword("wrong-passcode")).toBe(false);

    const tokenA = createSessionToken(1000);
    const tokenB = createSessionToken(1000);
    expect(tokenA).not.toBe(tokenB); // random jti makes every token unique
    expect(verifySessionToken(tokenA, 1005)).toBe(true);
    expect(verifySessionToken(`${tokenA}x`, 1005)).toBe(false);
    expect(verifySessionToken(tokenA, 1000 + 60 * 60 * 24 * 8)).toBe(false);

    // Password rotation immediately revokes old sessions
    process.env.ADMIN_PASSWORD = "rotated-new-passcode";
    expect(verifySessionToken(tokenA, 1005)).toBe(false);
  });

  test("enforces fail-closed CSRF and treats APP_ORIGIN as authoritative when configured", () => {
    const missingOrigin = new Request("https://atlas.example.com/api/admin/catalogue", {
      method: "POST",
    });
    expect(assertSameOriginCsrf(missingOrigin).ok).toBe(false);

    const crossSite = new Request("https://atlas.example.com/api/admin/catalogue", {
      method: "POST",
      headers: {
        origin: "https://evil.example.net",
        "sec-fetch-site": "cross-site",
      },
    });
    expect(assertSameOriginCsrf(crossSite).ok).toBe(false);

    process.env.APP_ORIGIN = "https://official.example.com";
    const mismatchedHost = new Request("https://other.example.com/api/admin/catalogue", {
      method: "POST",
      headers: {
        host: "other.example.com",
        origin: "https://other.example.com",
        "sec-fetch-site": "same-origin",
      },
    });
    expect(assertSameOriginCsrf(mismatchedHost).ok).toBe(false);

    const matchingConfigured = new Request("https://official.example.com/api/admin/catalogue", {
      method: "POST",
      headers: {
        host: "official.example.com",
        origin: "https://official.example.com",
        "sec-fetch-site": "same-origin",
      },
    });
    expect(assertSameOriginCsrf(matchingConfigured).ok).toBe(true);
  });

  test("verifies signed staging receipts and rejects tampering, bad blobSha, or expiry", () => {
    const validSha = "a".repeat(40);
    const receipt = signStagingReceipt(
      {
        blobSha: validSha,
        filename: "001-deadbeef.png",
        src: "/sites/001-deadbeef.png",
        width: 800,
        height: 600,
        mimeType: "image/png",
      },
      1000,
    );
    expect(verifyStagingReceipt(receipt, 1010)).not.toBeNull();
    expect(verifyStagingReceipt({ ...receipt, width: 999 }, 1010)).toBeNull();
    expect(verifyStagingReceipt(receipt, 1000 + 7201)).toBeNull();
  });
});

describe("image verification", () => {
  test("accepts valid decoded PNG and rejects SVG / corrupt / oversized buffers", async () => {
    const ok = await verifyUploadedImage(VALID_PNG_1X1);
    expect(ok.ext).toBe("png");
    expect(ok.width).toBe(1);
    expect(ok.height).toBe(1);

    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await expect(verifyUploadedImage(svg)).rejects.toThrow(/Unsupported image format/);

    const corruptPng = Buffer.concat([VALID_PNG_1X1.subarray(0, 16), Buffer.from("corrupted")]);
    await expect(verifyUploadedImage(corruptPng)).rejects.toThrow();

    const oversized = Buffer.alloc(4 * 1024 * 1024, 0);
    await expect(verifyUploadedImage(oversized)).rejects.toThrow(/3\.5 MB/);
  });
});

describe("local storage save, concurrency lock, preflight & revision restore", () => {
  let tempDir = "";
  const prevSecret = process.env.ADMIN_SESSION_SECRET;
  const prevGh = process.env.GITHUB_TOKEN;

  beforeEach(async () => {
    delete process.env.GITHUB_TOKEN;
    process.env.ADMIN_SESSION_SECRET = "local-test-signing-secret-at-least-32-chars";
    tempDir = await mkdtemp(join(tmpdir(), "in-map-admin-test-"));
    await mkdir(join(tempDir, "data"), { recursive: true });
    await mkdir(join(tempDir, "public/sites"), { recursive: true });
    const doc = makeMinimalDoc();
    await writeFile(join(tempDir, "data/catalogue.json"), `${JSON.stringify(doc, null, 2)}\n`);
    await writeFile(join(tempDir, "public/sites/001.png"), VALID_PNG_1X1);
  });

  afterEach(async () => {
    if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
    else process.env.ADMIN_SESSION_SECRET = prevSecret;
    if (prevGh !== undefined) process.env.GITHUB_TOKEN = prevGh;
    if (tempDir) await rm(tempDir, { recursive: true, force: true });
  });

  test("rejects malformed payloads with StoreValidationError (never crashes normalization)", async () => {
    const initial = await loadAdminCatalogue({ rootDir: tempDir });
    const malformed = {
      version: 1,
      sections: initial.catalogue.sections,
      sources: initial.catalogue.sources,
      sites: [{ id: "001", section: 1, name: "Missing factCheck" }],
    };
    await expect(
      saveCatalogue({ catalogue: malformed, baseSha: initial.headSha, rootDir: tempDir }),
    ).rejects.toThrow(StoreValidationError);
  });

  test("serializes two concurrent local saves so the second raises StoreConflictError cleanly", async () => {
    const initial = await loadAdminCatalogue({ rootDir: tempDir });
    const editA = structuredClone(initial.catalogue);
    editA.sites[0].name = "Concurrent Edit A";
    const editB = structuredClone(initial.catalogue);
    editB.sites[0].name = "Concurrent Edit B";

    const [resA, resB] = await Promise.allSettled([
      saveCatalogue({ catalogue: editA, baseSha: initial.headSha, rootDir: tempDir }),
      saveCatalogue({ catalogue: editB, baseSha: initial.headSha, rootDir: tempDir }),
    ]);

    const fulfilled = [resA, resB].filter((r) => r.status === "fulfilled");
    const rejected = [resA, resB].filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(StoreConflictError);
  });

  test("stages photo, saves atomically, serves published media, and restores deleted photo cleanly", async () => {
    const initial = await loadAdminCatalogue({ rootDir: tempDir });
    expect(initial.mode).toBe("local");

    const receipt = await stageMediaFile(VALID_PNG_RED, "001", { rootDir: tempDir });
    const edited = structuredClone(initial.catalogue);
    edited.sites[0].name = "Sanchi Temple 17 (Edited)";
    edited.sites[0].motive = "Royal Buddhist patronage";
    edited.sites[0].image = {
      ...edited.sites[0].image!,
      src: receipt.src,
      width: receipt.width,
      height: receipt.height,
    };

    const saved = await saveCatalogue({
      catalogue: edited,
      baseSha: initial.headSha,
      stagingReceipts: [receipt],
      rootDir: tempDir,
    });
    expect(saved.diff.sitesModified).toHaveLength(1);

    const media = await loadPublishedMediaBytes(receipt.filename, { rootDir: tempDir });
    expect(media?.bytes.equals(VALID_PNG_RED)).toBe(true);
    const oldMedia = await loadPublishedMediaBytes("001.png", { rootDir: tempDir });
    expect(oldMedia).toBeNull();

    const revisions = await listRevisions({ rootDir: tempDir });
    expect(revisions.length).toBeGreaterThanOrEqual(2);
    const baselineRev = revisions[revisions.length - 1];

    const diffPreview = await getRevisionDiff(baselineRev.sha, { rootDir: tempDir });
    expect(diffPreview.diffFromLive.sitesModified[0].id).toBe("001");

    await restoreRevision({
      targetSha: baselineRev.sha,
      baseSha: saved.headSha,
      rootDir: tempDir,
    });

    const restored = await loadAdminCatalogue({ rootDir: tempDir });
    expect(restored.catalogue.sites[0].name).toBe("Sanchi Temple 17");
    expect(restored.catalogue.sites[0].image?.src).toBe("/sites/001.png");
    const restoredImg = await readFile(join(tempDir, "public/sites/001.png"));
    expect(restoredImg.equals(VALID_PNG_1X1)).toBe(true);
  });

  test("saves, diffs, and restores motif changes (pillar -> stupa) on a newly added archaeological site locally", async () => {
    const initial = await loadAdminCatalogue({ rootDir: tempDir });
    const withNewSite = structuredClone(initial.catalogue);
    withNewSite.nextSiteNumber = 4;
    withNewSite.sites.push({
      id: "003",
      section: 2,
      name: "Bhitari Commemorative Mound",
      location: "Ghazipur, Uttar Pradesh",
      category: "archaeological_site",
      motif: "pillar",
      coordinates: [83.28925, 25.56706],
      coordinateDisplay: "25.56706, 83.28925",
      coordinateNote: "Field survey point",
      dating: "Fifth century CE",
      patron: "Unknown",
      description: "Excavated archaeological complex with an inscribed pillar and adjacent brick remains.",
      sources: [{ code: "KD", detail: "p. 12" }],
      factCheck: { verdict: "ok" },
    });

    const added = await saveCatalogue({
      catalogue: withNewSite,
      baseSha: initial.headSha,
      commitMessage: "admin: add #003 with pillar motif",
      rootDir: tempDir,
    });
    expect(added.diff.sitesAdded).toEqual([{ id: "003", name: "Bhitari Commemorative Mound" }]);

    const loadedAfterAdd = await loadAdminCatalogue({ rootDir: tempDir });
    const addedSite = loadedAfterAdd.catalogue.sites.find((s) => s.id === "003");
    expect(addedSite?.category).toBe("archaeological_site");
    expect(addedSite?.motif).toBe("pillar");

    // Change motif from pillar -> stupa while keeping filter category unchanged
    const updatedToStupa = structuredClone(loadedAfterAdd.catalogue);
    const targetSite = updatedToStupa.sites.find((s) => s.id === "003")!;
    targetSite.motif = "stupa";

    const savedStupa = await saveCatalogue({
      catalogue: updatedToStupa,
      baseSha: loadedAfterAdd.headSha,
      commitMessage: "admin: change #003 motif from pillar to stupa",
      rootDir: tempDir,
    });
    expect(savedStupa.diff.sitesModified).toEqual([
      { id: "003", name: "Bhitari Commemorative Mound", changedFields: ["motif"] },
    ]);

    const loadedStupa = await loadAdminCatalogue({ rootDir: tempDir });
    expect(loadedStupa.catalogue.sites.find((s) => s.id === "003")?.motif).toBe("stupa");

    // Revisions: [0] = stupa edit, [1] = pillar add, [2] = initial baseline
    const revisions = await listRevisions({ rootDir: tempDir });
    const pillarRev = revisions.find((r) => r.message === "admin: add #003 with pillar motif");
    expect(pillarRev).toBeDefined();

    const revDiff = await getRevisionDiff(pillarRev!.sha, { rootDir: tempDir });
    expect(revDiff.diffFromLive.sitesModified).toEqual([
      { id: "003", name: "Bhitari Commemorative Mound", changedFields: ["motif"] },
    ]);

    const restored = await restoreRevision({
      targetSha: pillarRev!.sha,
      baseSha: savedStupa.headSha,
      rootDir: tempDir,
    });
    expect(restored.diff.sitesModified).toEqual([
      { id: "003", name: "Bhitari Commemorative Mound", changedFields: ["motif"] },
    ]);

    const afterRestore = await loadAdminCatalogue({ rootDir: tempDir });
    const restoredSite = afterRestore.catalogue.sites.find((s) => s.id === "003");
    expect(restoredSite?.category).toBe("archaeological_site");
    expect(restoredSite?.motif).toBe("pillar");
  });

  test("rolls back both catalogue.json and staged image if local snapshot creation fails after catalogue replacement", async () => {
    const initial = await loadAdminCatalogue({ rootDir: tempDir });
    const receipt = await stageMediaFile(VALID_PNG_RED, "001", { rootDir: tempDir });
    const revDir = join(tempDir, ".cache/admin-revisions");
    const blobsDir = join(revDir, "blobs");
    await mkdir(blobsDir, { recursive: true });
    // Pre-populate a non-empty index so saveCatalogue skips baseline creation and fails inside post-rename snapshotLocalRevision
    await writeFile(
      join(revDir, "index.json"),
      JSON.stringify([{ sha: "0".repeat(64), shortSha: "0000000", message: "seed", date: "", author: "test", imageBlobs: {} }]),
      "utf8",
    );
    await chmod(blobsDir, 0o555);

    const edited = structuredClone(initial.catalogue);
    edited.sites[0].name = "Should Roll Back";
    edited.sites[0].image = {
      ...edited.sites[0].image!,
      src: receipt.src,
      width: receipt.width,
      height: receipt.height,
    };

    try {
      await expect(
        saveCatalogue({
          catalogue: edited,
          baseSha: initial.headSha,
          stagingReceipts: [receipt],
          rootDir: tempDir,
        }),
      ).rejects.toThrow();
    } finally {
      await chmod(blobsDir, 0o755);
    }

    // Both data/catalogue.json and public/sites/ must remain rolled back to pre-save state
    const afterFailure = await loadAdminCatalogue({ rootDir: tempDir });
    expect(afterFailure.catalogue.sites[0].name).toBe("Sanchi Temple 17");
    expect(afterFailure.catalogue.sites[0].image?.src).toBe("/sites/001.png");
    await expect(readFile(join(tempDir, "public/sites", receipt.filename))).rejects.toThrow();
  });
});

describe("GitHub Git Data API integration (mocked)", () => {
  const prevSecret = process.env.ADMIN_SESSION_SECRET;

  beforeEach(() => {
    process.env.ADMIN_SESSION_SECRET = "github-test-signing-secret-at-least-32-chars";
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
    else process.env.ADMIN_SESSION_SECRET = prevSecret;
  });

  function createMockGitHub(initialDoc: CatalogueDocument, initialImages: Record<string, Buffer>) {
    const blobs = new Map<string, Buffer>();
    const trees = new Map<string, { path: string; mode: string; type: "blob" | "tree"; sha: string }[]>();
    const commits = new Map<string, { sha: string; treeSha: string; parent: string | null; message: string; date: string }>();
    let headSha = "";
    let forceBranchRule422 = false;

    const shaOf = (buf: Buffer | string) => createHash("sha1").update(buf).digest("hex");

    const addBlob = (buf: Buffer): string => {
      const sha = gitBlobSha1(buf);
      blobs.set(sha, buf);
      return sha;
    };

    const buildTreeFromFiles = (files: Record<string, string>): string => {
      const dataEntries: { path: string; mode: string; type: "blob" | "tree"; sha: string }[] = [];
      const siteEntries: { path: string; mode: string; type: "blob" | "tree"; sha: string }[] = [];
      for (const [p, sha] of Object.entries(files)) {
        if (p.startsWith("data/")) {
          dataEntries.push({ path: p.slice(5), mode: "100644", type: "blob", sha });
        } else if (p.startsWith("public/sites/")) {
          siteEntries.push({ path: p.slice("public/sites/".length), mode: "100644", type: "blob", sha });
        }
      }
      const dataTreeSha = shaOf(JSON.stringify(["data", dataEntries]));
      const sitesTreeSha = shaOf(JSON.stringify(["sites", siteEntries]));
      const publicTreeEntries = [{ path: "sites", mode: "040000", type: "tree" as const, sha: sitesTreeSha }];
      const publicTreeSha = shaOf(JSON.stringify(["public", publicTreeEntries]));
      const rootEntries = [
        { path: "data", mode: "040000", type: "tree" as const, sha: dataTreeSha },
        { path: "public", mode: "040000", type: "tree" as const, sha: publicTreeSha },
      ];
      const rootTreeSha = shaOf(JSON.stringify(["root", rootEntries]));
      trees.set(dataTreeSha, dataEntries);
      trees.set(sitesTreeSha, siteEntries);
      trees.set(publicTreeSha, publicTreeEntries);
      trees.set(rootTreeSha, rootEntries);
      return rootTreeSha;
    };

    const treeToFiles = (rootTreeSha: string): Record<string, string> => {
      const files: Record<string, string> = {};
      const root = trees.get(rootTreeSha) ?? [];
      for (const entry of root) {
        if (entry.path === "data") {
          for (const f of trees.get(entry.sha) ?? []) files[`data/${f.path}`] = f.sha;
        }
        if (entry.path === "public") {
          const sitesDir = (trees.get(entry.sha) ?? []).find((e) => e.path === "sites");
          if (sitesDir) {
            for (const f of trees.get(sitesDir.sha) ?? []) files[`public/sites/${f.path}`] = f.sha;
          }
        }
      }
      return files;
    };

    const commitDirectly = (files: Record<string, string>, message: string): string => {
      const treeSha = buildTreeFromFiles(files);
      const sha = shaOf(`commit:${treeSha}:${headSha}:${message}:${commits.size}`);
      commits.set(sha, {
        sha,
        treeSha,
        parent: headSha || null,
        message,
        date: new Date().toISOString(),
      });
      headSha = sha;
      return sha;
    };

    const initFiles: Record<string, string> = {
      "data/catalogue.json": addBlob(Buffer.from(`${JSON.stringify(initialDoc, null, 2)}\n`, "utf8")),
    };
    for (const [name, buf] of Object.entries(initialImages)) {
      initFiles[`public/sites/${name}`] = addBlob(buf);
    }
    commitDirectly(initFiles, "Initial commit");

    const jsonResp = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

    const mockFetch: FetchLike = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const method = (init?.method ?? "GET").toUpperCase();
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;

      if (url.endsWith("/git/ref/heads/main") && method === "GET") {
        return jsonResp({ object: { sha: headSha } });
      }
      if (url.endsWith("/git/refs/heads/main") && method === "PATCH") {
        if (forceBranchRule422) {
          return jsonResp({ message: "Repository rule violation" }, 422);
        }
        const targetCommit = commits.get(body.sha);
        if (!targetCommit || targetCommit.parent !== headSha) {
          return jsonResp({ message: "Update is not a fast forward" }, 422);
        }
        headSha = body.sha;
        return jsonResp({ object: { sha: headSha } });
      }
      const commitMatch = url.match(/\/git\/commits\/([a-f0-9]+)$/);
      if (commitMatch && method === "GET") {
        const c = commits.get(commitMatch[1]);
        return c ? jsonResp({ sha: c.sha, tree: { sha: c.treeSha } }) : jsonResp({ message: "Not found" }, 404);
      }
      if (url.endsWith("/git/commits") && method === "POST") {
        const sha = shaOf(`commit:${body.tree}:${body.parents[0]}:${body.message}:${commits.size}`);
        const date = new Date().toISOString();
        commits.set(sha, { sha, treeSha: body.tree, parent: body.parents[0], message: body.message, date });
        return jsonResp({ sha, committer: { date } }, 201);
      }
      const treeMatch = url.match(/\/git\/trees\/([a-f0-9]+)$/);
      if (treeMatch && method === "GET") {
        const entries = trees.get(treeMatch[1]);
        return entries ? jsonResp({ sha: treeMatch[1], tree: entries }) : jsonResp({ message: "Not found" }, 404);
      }
      if (url.endsWith("/git/trees") && method === "POST") {
        const files = treeToFiles(body.base_tree);
        for (const op of body.tree as { path: string; sha: string | null }[]) {
          if (op.sha === null) {
            if (!(op.path in files)) {
              return jsonResp({ message: `Cannot delete nonexistent path ${op.path}` }, 422);
            }
            delete files[op.path];
          } else {
            files[op.path] = op.sha;
          }
        }
        const sha = buildTreeFromFiles(files);
        return jsonResp({ sha }, 201);
      }
      const blobMatch = url.match(/\/git\/blobs\/([a-f0-9]+)$/);
      if (blobMatch && method === "GET") {
        const buf = blobs.get(blobMatch[1]);
        return buf ? jsonResp({ content: buf.toString("base64"), encoding: "base64" }) : jsonResp({ message: "Not found" }, 404);
      }
      if (url.endsWith("/git/blobs") && method === "POST") {
        const buf =
          body.encoding === "base64"
            ? Buffer.from(body.content, "base64")
            : Buffer.from(body.content, "utf8");
        const sha = addBlob(buf);
        return jsonResp({ sha }, 201);
      }
      return jsonResp({ message: `Unhandled mock route: ${method} ${url}` }, 404);
    };

    const client = new GitHubClient(
      { token: "mock-token", owner: "thepushkarp", repo: "in-map", branch: "main" },
      mockFetch,
    );

    return {
      client,
      getHeadSha: () => headSha,
      setForceBranchRule422: (v: boolean) => {
        forceBranchRule422 = v;
      },
      /** Simulates an out-of-band commit replacing `public/sites/001.png` with different bytes under the same filename. */
      commitSameFilenamePhotoChange: (newBytes: Buffer) => {
        const currentFiles = treeToFiles(commits.get(headSha)!.treeSha);
        currentFiles["public/sites/001.png"] = addBlob(newBytes);
        return commitDirectly(currentFiles, "external: replace 001.png bytes under same filename");
      },
    };
  }

  test("defaults branch to VERCEL_GIT_COMMIT_REF on Vercel preview deployments and encodes slash branch refs safely", async () => {
    const prevToken = process.env.GITHUB_TOKEN;
    const prevBranch = process.env.GITHUB_BRANCH;
    const prevEnv = process.env.VERCEL_ENV;
    const prevRef = process.env.VERCEL_GIT_COMMIT_REF;
    try {
      process.env.GITHUB_TOKEN = "mock-token";
      delete process.env.GITHUB_BRANCH;
      process.env.VERCEL_ENV = "preview";
      process.env.VERCEL_GIT_COMMIT_REF = "feat/curator-admin-panel";

      const cfg = getGitHubConfig();
      expect(cfg?.branch).toBe("feat/curator-admin-panel");

      const seenUrls: string[] = [];
      const client = new GitHubClient(cfg!, async (input) => {
        const url = String(input);
        seenUrls.push(url);
        return new Response(JSON.stringify({ object: { sha: "a".repeat(40) } }), { status: 200 });
      });
      await client.getBranchHeadSha();
      expect(seenUrls[0]).toEndWith("/git/ref/heads/feat/curator-admin-panel");
    } finally {
      if (prevToken === undefined) delete process.env.GITHUB_TOKEN;
      else process.env.GITHUB_TOKEN = prevToken;
      if (prevBranch === undefined) delete process.env.GITHUB_BRANCH;
      else process.env.GITHUB_BRANCH = prevBranch;
      if (prevEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = prevEnv;
      if (prevRef === undefined) delete process.env.VERCEL_GIT_COMMIT_REF;
      else process.env.VERCEL_GIT_COMMIT_REF = prevRef;
    }
  });

  test("handles >1MB catalogue blobs, same-filename photo-only diff/restore, real 409 conflicts, and branch-rule 422 errors", async () => {
    // Build a genuine >1 MB valid CatalogueDocument (~1.15 MB JSON) to exercise Git Blobs API beyond 1 MB
    const largeDoc = makeMinimalDoc();
    const baseSite = largeDoc.sites[0];
    const longDesc = "Measured Gupta masonry and carved doorframe detail. ".repeat(120); // ~6000 chars (<8000 limit)
    for (let i = 3; i <= 210; i++) {
      largeDoc.sites.push({
        ...structuredClone(baseSite),
        id: String(i).padStart(3, "0"),
        name: `Test Monument ${i}`,
        image: undefined,
        description: longDesc,
      });
    }
    const serializedBytes = Buffer.byteLength(JSON.stringify(largeDoc, null, 2), "utf8");
    expect(serializedBytes).toBeGreaterThan(1_048_576);

    const mock = createMockGitHub(largeDoc, { "001.png": VALID_PNG_1X1 });
    const initialCommitSha = mock.getHeadSha();

    const loaded = await loadAdminCatalogue({ githubClient: mock.client });
    expect(loaded.headSha).toBe(initialCommitSha);
    expect(loaded.catalogue.sites).toHaveLength(210);

    // 1. Branch protection 422 when head has NOT moved preserves GitHubApiError (not misclassified as 409 conflict)
    mock.setForceBranchRule422(true);
    await expect(
      saveCatalogue({
        catalogue: loaded.catalogue,
        baseSha: initialCommitSha,
        githubClient: mock.client,
      }),
    ).rejects.toThrow(GitHubApiError);
    mock.setForceBranchRule422(false);

    // 2. Out-of-band commit replaces `001.png` bytes under the SAME filename (`001.png`)
    const commitWithRedPhoto = mock.commitSameFilenamePhotoChange(VALID_PNG_RED);

    // Stale baseSha now hits a real StoreConflictError (409) because branch HEAD genuinely advanced
    await expect(
      saveCatalogue({
        catalogue: loaded.catalogue,
        baseSha: initialCommitSha,
        githubClient: mock.client,
      }),
    ).rejects.toThrow(StoreConflictError);

    // 3. Revision diff detects the same-filename photo-only byte change even though catalogue.json is identical!
    const photoOnlyDiff = await getRevisionDiff(initialCommitSha, { githubClient: mock.client });
    expect(photoOnlyDiff.diffFromLive.imagesChanged).toEqual(["001.png"]);
    expect(photoOnlyDiff.diffFromLive.totalChanges).toBeGreaterThan(0);

    // 4. Restoring initialCommitSha restores the original 001.png bytes on GitHub!
    const restored = await restoreRevision({
      targetSha: initialCommitSha,
      baseSha: commitWithRedPhoto,
      githubClient: mock.client,
    });
    expect(restored.diff.imagesChanged).toEqual(["001.png"]);
    const sitesAfterRestore = await mock.client.getPublicSitesBlobMap(restored.headSha);
    const restoredBytes = await mock.client.getBlobBytes(sitesAfterRestore.get("001.png")!);
    expect(restoredBytes.equals(VALID_PNG_1X1)).toBe(true);
  });

  test("validates, stages, rewrites runtime URLs, and diffs image.date, detailImage, and inscription", async () => {
    const baseDoc = makeMinimalDoc();
    const withFields = structuredClone(baseDoc);
    withFields.sites[0].image = {
      ...withFields.sites[0].image!,
      date: "2019",
    };
    withFields.sites[0].inscription = {
      script: "Gupta Brahmi · Sanskrit",
      date: "GE 82 (401 CE)",
      brahmiText: "𑀲𑀺𑀤𑁆𑀥𑀫𑁆 𑁇 𑀰𑁆𑀭𑀻𑀘𑀦𑁆𑀤𑁆𑀭𑀕𑀼𑀧𑁆𑀢",
      originalText: "siddham ... śrī-candragupta-pādānudhyātasya",
      translation: "Success! ... meditating at the feet of the illustrious Chandragupta.",
      source: "Fleet, CII III, no. 3",
    };

    expect(validateCatalogueDocument(withFields)).toEqual([]);
    const fieldDiff = diffCatalogues(baseDoc, withFields);
    expect(fieldDiff.sitesModified).toHaveLength(1);
    expect(fieldDiff.sitesModified[0].changedFields).toContain("image");
    expect(fieldDiff.sitesModified[0].changedFields).toContain("inscription");

    // Incomplete inscription (missing translation) fails validation
    const badInsc = structuredClone(withFields);
    badInsc.sites[0].inscription = {
      script: "Gupta Brahmi",
      originalText: "siddham",
      translation: "   ",
    };
    const badIssues = validateCatalogueDocument(badInsc);
    expect(badIssues.some((i) => i.path.includes("inscription.translation"))).toBe(true);

    // Blank inscription normalizes cleanly to undefined
    const blankInsc = structuredClone(baseDoc);
    blankInsc.sites[0].inscription = { script: " ", brahmiText: "  ", originalText: "", translation: "" };
    expect(normalizeCatalogueDocument(blankInsc).sites[0].inscription).toBeUndefined();

    // Detail photo staging + GitHub save + runtime media URL rewriting
    const mock = createMockGitHub(baseDoc, { "001.png": VALID_PNG_1X1 });
    const loaded = await loadAdminCatalogue({ githubClient: mock.client });
    const detailReceipt = await stageMediaFile(VALID_PNG_RED, "001-detail", {
      githubClient: mock.client,
    });
    expect(detailReceipt.filename).toMatch(/^001-detail-[a-f0-9]{8}\.png$/);

    const updated = structuredClone(loaded.catalogue);
    updated.sites[0].detailImage = {
      src: detailReceipt.src,
      caption: "Sanctum doorway detail",
      date: "2022",
      credit: "Field Curator",
      licence: "CC BY-SA 4.0",
      width: detailReceipt.width,
      height: detailReceipt.height,
    };

    // Dimension mismatch on detailImage is rejected server-side
    const badDims = structuredClone(updated);
    badDims.sites[0].detailImage!.width = 999;
    await expect(
      saveCatalogue({
        catalogue: badDims,
        baseSha: loaded.headSha,
        stagingReceipts: [detailReceipt],
        githubClient: mock.client,
      }),
    ).rejects.toThrow(StoreValidationError);

    // Save one unified document with image.date + detailImage + inscription, reload it, overwrite, and restore!
    updated.sites[0].image = { ...updated.sites[0].image!, date: "2019" };
    updated.sites[0].inscription = structuredClone(withFields.sites[0].inscription);

    const saved = await saveCatalogue({
      catalogue: updated,
      baseSha: loaded.headSha,
      stagingReceipts: [detailReceipt],
      githubClient: mock.client,
    });
    expect(saved.diff.sitesModified[0].changedFields).toContain("image");
    expect(saved.diff.sitesModified[0].changedFields).toContain("detailImage");
    expect(saved.diff.sitesModified[0].changedFields).toContain("inscription");

    const reloaded = await loadAdminCatalogue({ githubClient: mock.client });
    expect(reloaded.catalogue.sites[0].image?.date).toBe("2019");
    expect(reloaded.catalogue.sites[0].detailImage?.src).toBe(detailReceipt.src);
    expect(reloaded.catalogue.sites[0].inscription?.originalText).toContain("śrī-candragupta");

    const liveTree = await mock.client.getPublicSitesBlobMap(saved.headSha);
    expect(liveTree.has(detailReceipt.filename)).toBe(true);
    const rewritten = resolveRuntimeMediaUrls(reloaded.catalogue, liveTree, {
      "001.png": liveTree.get("001.png")!,
    });
    expect(rewritten.sites[0].image?.src).toBe("/sites/001.png");
    expect(rewritten.sites[0].detailImage?.src).toMatch(
      new RegExp(`^/api/media/${detailReceipt.filename}\\?v=[a-f0-9]{12}$`),
    );

    // Overwrite by removing detailImage & inscription, then restore back to `saved.headSha`
    const stripped = structuredClone(reloaded.catalogue);
    stripped.sites[0].detailImage = undefined;
    stripped.sites[0].inscription = undefined;
    const savedStripped = await saveCatalogue({
      catalogue: stripped,
      baseSha: saved.headSha,
      githubClient: mock.client,
    });
    expect((await mock.client.getPublicSitesBlobMap(savedStripped.headSha)).has(detailReceipt.filename)).toBe(false);

    const restoredDetail = await restoreRevision({
      targetSha: saved.headSha,
      baseSha: savedStripped.headSha,
      githubClient: mock.client,
    });
    expect((await mock.client.getPublicSitesBlobMap(restoredDetail.headSha)).has(detailReceipt.filename)).toBe(true);
    const afterRestore = await loadAdminCatalogue({ githubClient: mock.client });
    expect(afterRestore.catalogue.sites[0].detailImage?.src).toBe(detailReceipt.src);
    expect(afterRestore.catalogue.sites[0].inscription?.source).toBe("Fleet, CII III, no. 3");
  });

  test("migrates persisted legacy 6-category revisions on read & restore while rejecting them on new saves", async () => {
    const legacyDoc = structuredClone(makeMinimalDoc()) as unknown as Record<string, unknown>;
    const legacySites = legacyDoc.sites as Record<string, unknown>[];
    legacySites[1].category = "pillar";
    (legacyDoc.groupOverrides as Record<string, Record<string, unknown>>)["23.47944,77.73965"].category =
      "stupa_monastery";

    // Strict validator still rejects raw legacy categories for new admin submissions
    expect(validateCatalogueDocument(legacyDoc).length).toBeGreaterThanOrEqual(2);

    // 1. GitHub mode: read legacy HEAD (with retired 6-category IDs, old groupOverrides.category, and omitted motifs),
    // publish an updated document, preview & restore the legacy commit
    delete legacySites[0].motif;
    delete legacySites[1].motif;
    const mock = createMockGitHub(legacyDoc as unknown as CatalogueDocument, {
      "001.png": VALID_PNG_1X1,
    });
    const legacySha = mock.getHeadSha();
    const loadedLegacy = await loadAdminCatalogue({ githubClient: mock.client });
    expect(loadedLegacy.catalogue.sites[1].category).toBe("archaeological_site");
    expect(loadedLegacy.catalogue.sites[1].motif).toBeUndefined();
    expect(loadedLegacy.catalogue.groupOverrides["23.47944,77.73965"]?.label).toBe("Sanchi");
    expect(
      (loadedLegacy.catalogue.groupOverrides["23.47944,77.73965"] as Record<string, unknown> | undefined)
        ?.category,
    ).toBeUndefined();

    const edited = structuredClone(loadedLegacy.catalogue);
    edited.sites[1].name = "Renamed Pillar 26";
    edited.sites[1].motif = "pillar";

    // Bespoke motif choices are rejected on save
    const badBespokeSave = structuredClone(edited) as unknown as Record<string, unknown>;
    (badBespokeSave.sites as Record<string, unknown>[])[0].motif = "sanchi";
    await expect(
      saveCatalogue({
        catalogue: badBespokeSave,
        baseSha: legacySha,
        githubClient: mock.client,
      }),
    ).rejects.toThrow(StoreValidationError);

    const savedNew = await saveCatalogue({
      catalogue: edited,
      baseSha: legacySha,
      githubClient: mock.client,
    });
    expect(savedNew.diff.sitesModified[0].changedFields).toContain("motif");

    const revDiff = await getRevisionDiff(legacySha, { githubClient: mock.client });
    expect(revDiff.diffFromLive.sitesModified).toHaveLength(1);
    expect(revDiff.diffFromLive.sitesModified[0].changedFields).toContain("motif");

    const restoredGh = await restoreRevision({
      targetSha: legacySha,
      baseSha: savedNew.headSha,
      githubClient: mock.client,
    });
    const afterGhRestore = await loadAdminCatalogue({ githubClient: mock.client });
    expect(restoredGh.headSha).toBe(afterGhRestore.headSha);
    expect(afterGhRestore.catalogue.sites[1].name).toBe("Sanchi Pillar 26");
    expect(afterGhRestore.catalogue.sites[1].category).toBe("archaeological_site");
    expect(afterGhRestore.catalogue.sites[1].motif).toBeUndefined();
    expect(afterGhRestore.catalogue.groupOverrides["23.47944,77.73965"]).toEqual({ label: "Sanchi" });

    // 2. Local mode: snapshot containing legacy 6-category JSON & groupOverrides.category can be diffed & restored cleanly
    const tmpRoot = await mkdtemp(join(tmpdir(), "in-map-legacy-"));
    try {
      await mkdir(join(tmpRoot, "data"), { recursive: true });
      await mkdir(join(tmpRoot, "public/sites"), { recursive: true });
      await writeFile(join(tmpRoot, "public/sites/001.png"), VALID_PNG_1X1);
      await writeFile(join(tmpRoot, "data/catalogue.json"), JSON.stringify(legacyDoc, null, 2));

      const localLoaded = await loadAdminCatalogue({ rootDir: tmpRoot });
      expect(localLoaded.catalogue.sites[1].category).toBe("archaeological_site");
      expect(localLoaded.catalogue.groupOverrides["23.47944,77.73965"]).toEqual({ label: "Sanchi" });

      const localEdited = structuredClone(localLoaded.catalogue);
      localEdited.sites[1].name = "Local Updated Pillar";
      localEdited.sites[1].motif = "pillar";
      const localSaved = await saveCatalogue({
        catalogue: localEdited,
        baseSha: localLoaded.headSha,
        rootDir: tmpRoot,
      });
      expect(localSaved.diff.sitesModified[0].changedFields).toContain("motif");

      const localRevs = await listRevisions({ rootDir: tmpRoot });
      const baselineRev = localRevs[localRevs.length - 1];
      const localDiff = await getRevisionDiff(baselineRev.sha, { rootDir: tmpRoot });
      expect(localDiff.diffFromLive.sitesModified).toHaveLength(1);

      await restoreRevision({
        targetSha: baselineRev.sha,
        baseSha: localSaved.headSha,
        rootDir: tmpRoot,
      });
      const localRestored = await loadAdminCatalogue({ rootDir: tmpRoot });
      expect(localRestored.catalogue.sites[1].name).toBe("Sanchi Pillar 26");
      expect(localRestored.catalogue.sites[1].category).toBe("archaeological_site");
      expect(localRestored.catalogue.sites[1].motif).toBeUndefined();
      expect(localRestored.catalogue.groupOverrides["23.47944,77.73965"]).toEqual({ label: "Sanchi" });
    } finally {
      await rm(tmpRoot, { recursive: true, force: true });
    }
  });
});
