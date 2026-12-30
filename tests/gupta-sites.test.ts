import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  GROUP_BY_ENTRY_ID,
  SECTIONS,
  SITE_GROUPS,
  SITES,
  SITES_BY_ID,
  UNLOCATED_SITES,
  hasDisclaimer,
} from "../data/sites";
import { SOURCES, SOURCES_BY_CODE } from "../data/sources";
import { extractSiteImageFilename } from "../lib/catalogue-validation";
import { REGION_BOUNDS } from "../lib/camera";
import { RandomSiteDeck } from "../lib/random-site";
import {
  CATEGORY_GLYPH_PATHS,
  SITE_CATEGORIES,
  categoryForEntry,
  categoryForGroup,
  hasExplicitEntryCategory,
  type SiteCategory,
} from "../lib/site-icons";
import { SITES_GEOJSON } from "../lib/sites-geo";

const ROOT = join(import.meta.dir, "..");
const PUBLIC_SITES_DIR = join(ROOT, "public/sites");

describe("Gupta catalogue data", () => {
  test("contains all 154 entries with unique ids including Allahabad pillar inscription (#130) and Amreli (#155)", () => {
    expect(SITES).toHaveLength(154);
    expect(SITES_BY_ID.size).toBe(154);
    expect(SECTIONS).toHaveLength(7);

    SITES.forEach((entry) => {
      expect(entry.id).toMatch(/^\d{3}$/);
      expect(entry.name.length).toBeGreaterThan(3);
      expect(entry.location.length).toBeGreaterThan(3);
      expect(entry.state && entry.state.length > 1, `#${entry.id} missing modern state`).toBe(true);
      expect(entry.dating.length).toBeGreaterThan(3);
      expect(entry.patron.length).toBeGreaterThan(3);
      expect(entry.description.length).toBeGreaterThan(50);
      expect(entry.sources.length).toBeGreaterThan(0);
    });

    const amreli = SITES_BY_ID.get("155")!;
    expect(amreli.name).toContain("Amreli");
    expect(amreli.state).toBe("Gujarat");
    expect(amreli.coordinates).toEqual([71.20533, 21.60373]);
    expect(amreli.image?.src).toBe("/sites/155.jpg");
    expect(amreli.detailImage?.src).toBe("/sites/155-detail.jpg");

    const allahabad = SITES_BY_ID.get("130")!;
    expect(allahabad.name).toContain("Allahabad pillar");
    expect(allahabad.coordinates).toEqual([81.875, 25.43111]);
    expect(allahabad.inscription?.brahmiText).toMatch(/[\u{11000}-\u{1107F}]/u);
    expect(allahabad.inscription?.originalText.length).toBeGreaterThan(40);
    expect(allahabad.inscription?.translation.length).toBeGreaterThan(40);
    expect(allahabad.image?.src).toBe("/sites/130.jpg");
    expect(allahabad.detailImage?.src).toBe("/sites/130-detail.jpg");

    const brahmiSiteIds = ["020", "022", "023", "030", "050", "051", "120", "127", "130"];
    for (const id of brahmiSiteIds) {
      const site = SITES_BY_ID.get(id)!;
      expect(site.inscription?.brahmiText, `#${id} missing Gupta Brahmi`).toMatch(
        /[\u{11000}-\u{1107F}]/u,
      );
      expect(site.inscription?.originalText.length, `#${id} originalText`).toBeGreaterThan(20);
      expect(site.inscription?.translation.length, `#${id} translation`).toBeGreaterThan(20);
    }
  });

  test("maps all 153 entries to verified subcontinent coordinates with audit notes", () => {
    expect(UNLOCATED_SITES).toHaveLength(0);

    const approximateIds = SITES.filter((s) => s.approximateLocation).map((s) => s.id);
    expect(approximateIds).toContain("116");
    expect(approximateIds.length).toBe(21);

    const [west, south, east, north] = REGION_BOUNDS;
    for (const entry of SITES) {
      expect(entry.coordinates, `#${entry.id} missing coordinates`).not.toBeNull();
      const [eLng, eLat] = entry.coordinates!;
      expect(eLng).toBeGreaterThanOrEqual(west);
      expect(eLng).toBeLessThanOrEqual(east);
      expect(eLat).toBeGreaterThanOrEqual(south);
      expect(eLat).toBeLessThanOrEqual(north);
      expect(entry.coordinateDisplay).toBeTruthy();
    }

    // Spot-check verified coordinate corrections applied during the audit
    expect(SITES_BY_ID.get("062")!.coordinates).toEqual([81.784, 25.306]);
    expect(SITES_BY_ID.get("109")!.coordinates).toEqual([78.20731, 23.95965]);
    expect(SITES_BY_ID.get("075")!.coordinates).toEqual([89.02715, 25.29625]);
    expect(SITES_BY_ID.get("036")!.coordinates).toEqual([74.80621, 22.32268]);
    expect(SITES_BY_ID.get("091")!.coordinates).not.toEqual(SITES_BY_ID.get("092")!.coordinates);
    expect(SITES_BY_ID.get("108")!.coordinates).not.toEqual(SITES_BY_ID.get("109")!.coordinates);
  });

  test("groups all 154 entries cleanly into 137 unique map points", () => {
    expect(SITE_GROUPS).toHaveLength(137);
    expect(SITES_GEOJSON.features).toHaveLength(137);

    const groupedIds = SITE_GROUPS.flatMap((g) => g.entryIds);
    expect(groupedIds).toHaveLength(154);
    expect(new Set(groupedIds).size).toBe(154);
    expect(GROUP_BY_ENTRY_ID.size).toBe(154);

    const approxGroups = SITE_GROUPS.filter((g) => g.isApproximate).map((g) => g.entryIds[0]);
    expect(approxGroups).toContain("116");
    expect(approxGroups.length).toBe(21);

    const multiCounts = SITE_GROUPS.filter((g) => g.entryIds.length > 1)
      .map((g) => [g.label, g.entryIds.length] as const)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    expect(multiCounts).toEqual([
      ["Udayagiri", 6],
      ["Sāñcī", 5],
      ["Eraṇ", 4],
      ["Ajaṇṭā", 3],
      ["Ahicchatra", 2],
      ["Kolhuā", 2],
      ["Nāchnā", 2],
    ]);
  });

  test("bundles verified freely-licensed or public-domain primary, detail, and extra photos (no NC/ND)", () => {
    const files = readdirSync(PUBLIC_SITES_DIR).filter((f) => f.endsWith(".jpg"));
    const withImages = SITES.filter((s) => Boolean(s.image));
    const withDetails = SITES.filter((s) => Boolean(s.detailImage));
    const extraImageCount = SITES.reduce((sum, s) => sum + (s.extraImages?.length ?? 0), 0);
    expect(withImages.length).toBeGreaterThanOrEqual(138);
    expect(withDetails.length).toBeGreaterThanOrEqual(110);
    expect(files).toHaveLength(withImages.length + withDetails.length + extraImageCount);

    for (const entry of SITES) {
      for (const img of [entry.image, entry.detailImage]) {
        if (!img) continue;
        const filename = extractSiteImageFilename(img.src);
        expect(filename, `${entry.id}: unsafe image path "${img.src}"`).not.toBeNull();
        expect(existsSync(join(PUBLIC_SITES_DIR, filename!))).toBe(true);
        expect(img.credit.length).toBeGreaterThan(0);
        expect(img.licence.length).toBeGreaterThan(0);
        expect(img.licence).not.toMatch(/\b(NC|ND)\b/);
        expect(img.width).toBeGreaterThan(0);
        expect(img.height).toBeGreaterThan(0);
      }
    }

    const paithan = SITES_BY_ID.get("101")!;
    expect(paithan.image?.src).toBe("/sites/101.jpg");
    expect(paithan.image?.licence).toBe("Public domain");
    expect(paithan.detailImage?.src).toBe("/sites/101-detail.jpg");
    expect(paithan.excludedImageNotice).toBeUndefined();
    expect(existsSync(join(PUBLIC_SITES_DIR, "101.jpg"))).toBe(true);
    expect(existsSync(join(PUBLIC_SITES_DIR, "101-detail.jpg"))).toBe(true);
  });

  test("resolves every catalogue source code against the 149 bibliography entries", () => {
    expect(SOURCES).toHaveLength(149);
    expect(SOURCES_BY_CODE.size).toBe(149);

    for (const entry of SITES) {
      for (const src of entry.sources) {
        const ref = SOURCES_BY_CODE.get(src.code);
        expect(ref, `${entry.id}: unknown source code "${src.code}"`).toBeDefined();
        expect(ref!.citation.length).toBeGreaterThan(10);
      }
    }

    const allUrls: [string, string][] = [];
    for (const entry of SITES) {
      if (entry.coordinateSourceUrl) allUrls.push([`${entry.id}.coordinateSourceUrl`, entry.coordinateSourceUrl]);
      if (entry.illustrationDoc?.url) allUrls.push([`${entry.id}.illustrationDoc.url`, entry.illustrationDoc.url]);
      if (entry.image?.creditUrl) allUrls.push([`${entry.id}.image.creditUrl`, entry.image.creditUrl]);
      if (entry.image?.licenceUrl) allUrls.push([`${entry.id}.image.licenceUrl`, entry.image.licenceUrl]);
      if (entry.detailImage?.creditUrl) allUrls.push([`${entry.id}.detailImage.creditUrl`, entry.detailImage.creditUrl]);
      if (entry.detailImage?.licenceUrl) allUrls.push([`${entry.id}.detailImage.licenceUrl`, entry.detailImage.licenceUrl]);
    }
    for (const ref of SOURCES) {
      if (ref.url) allUrls.push([`source.${ref.code}`, ref.url]);
    }

    for (const [label, url] of allUrls) {
      expect(() => new URL(url), `${label}: invalid URL "${url}"`).not.toThrow();
      expect(url, `${label}: unexpected backslash in "${url}"`).not.toContain("\\");
      const openParens = (url.match(/\(/g) ?? []).length;
      const closeParens = (url.match(/\)/g) ?? []).length;
      expect(openParens, `${label}: unbalanced parentheses in "${url}"`).toBe(closeParens);
    }
  });

  test("matches the HTML guide fact-check tallies and attaches all 14 error corrections", () => {
    const counts = { ok: 0, minor: 0, questionable: 0, error: 0 };
    for (const entry of SITES) counts[entry.factCheck.verdict]++;
    expect(counts).toEqual({ ok: 74, minor: 49, questionable: 19, error: 12 });

    const errorTableIds = [
      "023", "032", "035", "039", "048", "061", "062",
      "070", "073", "074", "108", "109", "112", "114",
    ];
    for (const id of errorTableIds) {
      const entry = SITES_BY_ID.get(id)!;
      expect(entry.factCheck.errorCorrection, `${id} missing errorCorrection`).toBeDefined();
      expect(hasDisclaimer(entry)).toBe(true);
    }

    // Spot-check key entries with specific disclaimers
    expect(SITES_BY_ID.get("023")!.factCheck.errorCorrection!.correction).toContain("Cave 8");
    expect(SITES_BY_ID.get("062")!.factCheck.errorCorrection!.correction).toContain("25.306, 81.784");
    expect(SITES_BY_ID.get("109")!.factCheck.errorCorrection!.correction).toContain("23.9596, 78.2073");
    expect(SITES_BY_ID.get("086")!.factCheck.datingContextNote).toContain("Western Kshatrapa");
    expect(SITES_BY_ID.get("093")!.factCheck.commissionLabel).toBe("Vakataka");
    expect(hasDisclaimer(SITES_BY_ID.get("001")!)).toBe(false);
  });

  test("RandomSiteDeck visits all 136 located groups without immediate repeats", () => {
    let seed = 42;
    const seededRng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const deck = new RandomSiteDeck(SITE_GROUPS, seededRng);
    const seenGroups = new Set<string>();
    let currentGroup: string | null = null;

    for (let i = 0; i < SITE_GROUPS.length; i++) {
      const entryId = deck.nextEntryId(currentGroup);
      expect(entryId).not.toBeNull();
      const entry = SITES_BY_ID.get(entryId!)!;
      expect(entry.coordinates).not.toBeNull();
      const groupId = GROUP_BY_ENTRY_ID.get(entryId!)!.id;
      expect(groupId).not.toBe(currentGroup);
      seenGroups.add(groupId);
      currentGroup = groupId;
    }

    expect(seenGroups.size).toBe(137);
    // Next draw after a full cycle still avoids repeating the last location
    const afterCycle = deck.nextEntryId(currentGroup);
    expect(GROUP_BY_ENTRY_ID.get(afterCycle!)!.id).not.toBe(currentGroup);
  });

  test("assigns every map group one of the 4 architectural SVG icon categories", () => {
    const validIds = new Set<string>(SITE_CATEGORIES.map((c) => c.id));
    expect(SITE_CATEGORIES).toHaveLength(4);

    const counts: Record<SiteCategory, number> = {
      temple: 0,
      cave: 0,
      inscription: 0,
      archaeological_site: 0,
    };

    for (const group of SITE_GROUPS) {
      const cat = categoryForGroup(group);
      expect(validIds.has(cat)).toBe(true);
      counts[cat]++;
    }

    expect(counts).toEqual({
      temple: 60,
      cave: 14,
      inscription: 26,
      archaeological_site: 37,
    });

    const geoCounts: Record<SiteCategory, number> = {
      temple: 0,
      cave: 0,
      inscription: 0,
      archaeological_site: 0,
    };
    for (const feature of SITES_GEOJSON.features) {
      expect(validIds.has(feature.properties.category)).toBe(true);
      geoCounts[feature.properties.category]++;
      const glyph = CATEGORY_GLYPH_PATHS[feature.properties.category];
      expect(glyph.fillPaths.length + (glyph.strokePaths?.length ?? 0)).toBeGreaterThan(0);
    }
    expect(geoCounts).toEqual(counts);

    for (const entry of SITES) {
      expect(hasExplicitEntryCategory(entry), `missing explicit category for #${entry.id}`).toBe(true);
      expect(validIds.has(categoryForEntry(entry))).toBe(true);
    }
    expect(categoryForEntry(SITES_BY_ID.get("001")!)).toBe("temple");
    expect(categoryForEntry(SITES_BY_ID.get("023")!)).toBe("cave");
    expect(categoryForEntry(SITES_BY_ID.get("026")!)).toBe("archaeological_site");
    expect(categoryForEntry(SITES_BY_ID.get("030")!)).toBe("archaeological_site");
    expect(categoryForEntry(SITES_BY_ID.get("092")!)).toBe("temple");
    expect(categoryForEntry(SITES_BY_ID.get("120")!)).toBe("inscription");
  });
});
