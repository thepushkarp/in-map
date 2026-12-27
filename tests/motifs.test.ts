import { describe, expect, test } from "bun:test";
import { BUNDLED_CATALOGUE, GROUP_BY_ID, SITE_GROUPS, SITES, SITES_BY_ID } from "../data/sites";
import {
  buildSitesGeoJson,
  deriveCatalogue,
  type CatalogueEntry,
  type SiteGroup,
} from "../lib/catalogue";
import { migrateLegacyCatalogueDocument } from "../lib/catalogue-validation";
import { drawMotif } from "../lib/motif-symbol";
import {
  BESPOKE_MOTIF_IDS,
  DEFAULT_MOTIF_BY_CATEGORY,
  GREAT_SITE_PRIMARY_IDS,
  LEGACY_MOTIF_MAP,
  REUSABLE_MOTIF_IDS,
  groupMotifs,
  isBespokeMotifId,
  isGreatSiteGroup,
  isReusableMotifId,
  resolveMotif,
  type MotifId,
} from "../lib/motifs";

function makeEntry(overrides: Partial<CatalogueEntry>): CatalogueEntry {
  return {
    id: "900",
    section: 2,
    name: "Test Monument",
    location: "Test Location",
    category: "temple",
    coordinates: [78.0, 24.0],
    coordinateDisplay: "24.0, 78.0",
    coordinateNote: "",
    dating: "Fifth century CE",
    patron: "Unknown",
    description: "Test monument description for motif resolution checks.",
    sources: [{ code: "U", detail: "1" }],
    factCheck: { verdict: "ok" },
    ...overrides,
  };
}

describe("motifs contract & resolution", () => {
  test("exports the 7 canonical family and 12 bespoke MotifIds as disjoint sets", () => {
    expect(REUSABLE_MOTIF_IDS).toEqual([
      "shrine",
      "cave",
      "stupa",
      "monastery",
      "pillar",
      "slab",
      "mound",
    ]);
    expect(BESPOKE_MOTIF_IDS).toEqual([
      "sanchi",
      "udayagiri",
      "nachna",
      "bhitargaon",
      "deogarh",
      "nalanda",
      "mahabodhi",
      "eran",
      "mehrauli",
      "dhamekh",
      "ajanta",
      "allahabad_pillar",
    ]);
    expect(BESPOKE_MOTIF_IDS).toHaveLength(12);
    expect(GREAT_SITE_PRIMARY_IDS.size).toBe(12);
    expect([...REUSABLE_MOTIF_IDS, ...BESPOKE_MOTIF_IDS]).toHaveLength(19);

    for (const id of REUSABLE_MOTIF_IDS) {
      expect(isReusableMotifId(id)).toBe(true);
      expect(isBespokeMotifId(id)).toBe(false);
    }
    for (const id of BESPOKE_MOTIF_IDS) {
      expect(isBespokeMotifId(id)).toBe(true);
      expect(isReusableMotifId(id)).toBe(false);
    }
  });

  test("automatically applies bespoke models only to the 12 canonical great site IDs", () => {
    const bespokePairs: readonly [string, MotifId][] = [
      ["001", "sanchi"],
      ["002", "udayagiri"],
      ["003", "nachna"],
      ["004", "bhitargaon"],
      ["005", "deogarh"],
      ["015", "nalanda"],
      ["016", "mahabodhi"],
      ["029", "eran"],
      ["050", "mehrauli"],
      ["055", "dhamekh"],
      ["093", "ajanta"],
      ["130", "allahabad_pillar"],
    ];

    for (const [id, expected] of bespokePairs) {
      expect(GREAT_SITE_PRIMARY_IDS.has(id)).toBe(true);
      // With explicit reusable motif
      expect(resolveMotif(makeEntry({ id, motif: "mound" }))).toBe(expected);
      // With omitted legacy motif
      expect(resolveMotif(makeEntry({ id, motif: undefined }))).toBe(expected);
      // Real bundled entry
      expect(resolveMotif(SITES_BY_ID.get(id)!)).toBe(expected);
    }

    // Non-bespoke IDs never resolve to bespoke motifs, even if corrupted input injects one
    const corrupted = makeEntry({
      id: "006",
      category: "temple",
      motif: "sanchi" as unknown as CatalogueEntry["motif"],
    });
    expect(resolveMotif(corrupted)).toBe("shrine");
  });

  test("identifies great site groups via isGreatSiteGroup", () => {
    for (const id of GREAT_SITE_PRIMARY_IDS) {
      expect(isGreatSiteGroup({ entryIds: [id] })).toBe(true);
      expect(isGreatSiteGroup({ entryIds: ["099", id] })).toBe(true);
    }
    expect(isGreatSiteGroup(GROUP_BY_ID.get("group-001")!)).toBe(true);
    expect(isGreatSiteGroup(GROUP_BY_ID.get("group-002")!)).toBe(true);
    expect(isGreatSiteGroup(GROUP_BY_ID.get("group-016")!)).toBe(true);
    expect(isGreatSiteGroup(GROUP_BY_ID.get("group-093")!)).toBe(true);
    expect(isGreatSiteGroup(GROUP_BY_ID.get("group-130")!)).toBe(true);

    expect(isGreatSiteGroup(GROUP_BY_ID.get("group-013")!)).toBe(false);
    expect(isGreatSiteGroup(GROUP_BY_ID.get("group-067")!)).toBe(false);
    expect(isGreatSiteGroup(GROUP_BY_ID.get("group-091")!)).toBe(false);
    expect(isGreatSiteGroup({ entryIds: [] })).toBe(false);

    const greatSiteGroups = SITE_GROUPS.filter((g) => isGreatSiteGroup(g));
    expect(greatSiteGroups).toHaveLength(12);
  });

  test("uses explicit reusable motif independently of category and falls back to category defaults for legacy entries", () => {
    // Explicit motif independent of filter category
    expect(resolveMotif(makeEntry({ id: "020", category: "temple", motif: "pillar" }))).toBe("pillar");
    expect(resolveMotif(makeEntry({ id: "108", category: "temple", motif: "cave" }))).toBe("cave");
    expect(resolveMotif(makeEntry({ id: "011", category: "archaeological_site", motif: "shrine" }))).toBe(
      "shrine",
    );

    // Category defaults for legacy entries omitting motif
    expect(DEFAULT_MOTIF_BY_CATEGORY).toEqual({
      temple: "shrine",
      cave: "cave",
      inscription: "slab",
      archaeological_site: "mound",
    });
    expect(resolveMotif(makeEntry({ id: "901", category: "temple", motif: undefined }))).toBe("shrine");
    expect(resolveMotif(makeEntry({ id: "902", category: "cave", motif: undefined }))).toBe("cave");
    expect(resolveMotif(makeEntry({ id: "903", category: "inscription", motif: undefined }))).toBe("slab");
    expect(resolveMotif(makeEntry({ id: "904", category: "archaeological_site", motif: undefined }))).toBe("mound");
  });

  test("groupMotifs returns distinct motifs of filtered entryIds in first-seen order", () => {
    const sanchi = GROUP_BY_ID.get("group-001")!;
    expect(groupMotifs(sanchi, SITES_BY_ID)).toEqual(["sanchi", "pillar", "stupa", "monastery", "slab"]);

    // Filtered subset (e.g. only archaeological_site entries at Sanchi)
    const filteredSanchi: SiteGroup = {
      ...sanchi,
      entryIds: ["026", "027", "028"],
    };
    expect(groupMotifs(filteredSanchi, SITES_BY_ID)).toEqual(["pillar", "stupa", "monastery"]);

    // Filtered to only Temple 17
    expect(groupMotifs({ ...sanchi, entryIds: ["001"] }, SITES_BY_ID)).toEqual(["sanchi"]);

    // Complex with bespoke primary + repeated reusable motifs deduplicates cleanly
    const udayagiri = GROUP_BY_ID.get("group-002")!;
    expect(groupMotifs(udayagiri, SITES_BY_ID)).toEqual(["udayagiri", "cave"]);

    // Complex with bespoke primary + mixed reusable motifs
    const eran = GROUP_BY_ID.get("group-029")!;
    expect(groupMotifs(eran, SITES_BY_ID)).toEqual(["eran", "pillar", "shrine", "slab"]);

    const ajanta = GROUP_BY_ID.get("group-093")!;
    expect(groupMotifs(ajanta, SITES_BY_ID)).toEqual(["ajanta", "cave"]);

    const ahichhatra = GROUP_BY_ID.get("group-013")!;
    expect(groupMotifs(ahichhatra, SITES_BY_ID)).toEqual(["shrine"]);

    const kolhua = GROUP_BY_ID.get("group-067")!;
    expect(groupMotifs(kolhua, SITES_BY_ID)).toEqual(["stupa", "monastery"]);

    // Empty or unknown entryIds return []
    expect(groupMotifs({ ...sanchi, entryIds: [] }, SITES_BY_ID)).toEqual([]);
    expect(groupMotifs({ ...sanchi, entryIds: ["999"] }, SITES_BY_ID)).toEqual([]);
  });

  test("bundled catalogue resolves reusable or bespoke motifs across all 153 entries and keeps label-only groupOverrides", () => {
    expect(SITES).toHaveLength(153);

    const usedMotifs = new Set<string>();
    for (const entry of SITES) {
      if (entry.motif !== undefined) {
        expect(isReusableMotifId(entry.motif), `#${entry.id} motif "${entry.motif}" must be reusable`).toBe(true);
        expect(isBespokeMotifId(entry.motif), `#${entry.id} must not store bespoke motif in JSON`).toBe(false);
        usedMotifs.add(entry.motif);
      } else {
        const resolved = resolveMotif(entry);
        expect(isReusableMotifId(resolved) || isBespokeMotifId(resolved), `#${entry.id} invalid resolved motif`).toBe(true);
        if (isReusableMotifId(resolved)) usedMotifs.add(resolved);
      }
    }

    // All 7 canonical family motifs are represented across the 130-site corpus
    expect(usedMotifs.size).toBe(7);
    for (const id of REUSABLE_MOTIF_IDS) {
      expect(usedMotifs.has(id), `reusable motif "${id}" unused in catalogue`).toBe(true);
    }

    // Spot-check evidence-based family assignments across motif classes
    expect(SITES_BY_ID.get("001")!.motif).toBe("shrine");
    expect(SITES_BY_ID.get("002")!.motif).toBe("cave");
    expect(SITES_BY_ID.get("003")!.motif).toBe("shrine");
    expect(SITES_BY_ID.get("004")!.motif).toBe("shrine");
    expect(SITES_BY_ID.get("005")!.motif).toBe("shrine");
    expect(SITES_BY_ID.get("011")!.motif).toBe("shrine");
    expect(SITES_BY_ID.get("012")!.motif).toBe("stupa");
    expect(SITES_BY_ID.get("015")!.motif).toBe("shrine");
    expect(SITES_BY_ID.get("016")!.motif).toBe("shrine");
    expect(SITES_BY_ID.get("020")!.motif).toBe("pillar");
    expect(SITES_BY_ID.get("029")!.motif).toBe("shrine");
    expect(SITES_BY_ID.get("044")!.motif).toBe("mound");
    expect(SITES_BY_ID.get("046")!.motif).toBe("mound");
    expect(SITES_BY_ID.get("048")!.motif).toBe("cave");
    expect(SITES_BY_ID.get("050")!.motif).toBe("pillar");
    expect(SITES_BY_ID.get("055")!.motif).toBe("stupa");
    expect(SITES_BY_ID.get("060")!.motif).toBe("monastery");
    expect(SITES_BY_ID.get("073")!.motif).toBe("mound");
    expect(SITES_BY_ID.get("074")!.motif).toBe("mound");
    expect(SITES_BY_ID.get("093")!.motif).toBe("cave");
    expect(SITES_BY_ID.get("119")!.motif).toBe("slab");
    expect(SITES_BY_ID.get("127")!.motif).toBe("slab");
    expect(SITES_BY_ID.get("130")!.motif).toBe("pillar");

    // groupOverrides preserves place labels and never stores a shared complex pin category
    expect(Object.keys(BUNDLED_CATALOGUE.groupOverrides).length).toBeGreaterThan(0);
    for (const [key, override] of Object.entries(BUNDLED_CATALOGUE.groupOverrides)) {
      expect(override.label?.trim().length, `empty label on ${key}`).toBeGreaterThan(0);
      expect((override as Record<string, unknown>).category, `unexpected pin override on ${key}`).toBeUndefined();
    }

    // Every located group yields at least one resolved motif
    for (const group of SITE_GROUPS) {
      expect(groupMotifs(group, SITES_BY_ID).length).toBeGreaterThanOrEqual(1);
    }

    // Derived GeoJSON populates optional `motif` from resolveMotif(primaryEntry)
    const derived = deriveCatalogue(BUNDLED_CATALOGUE);
    const featureByGroupId = new Map(
      derived.sitesGeoJson.features.map((f) => [f.properties.groupId, f]),
    );
    expect(featureByGroupId.get("group-001")?.properties.motif).toBe("sanchi");
    expect(featureByGroupId.get("group-002")?.properties.motif).toBe("udayagiri");
    expect(featureByGroupId.get("group-003")?.properties.motif).toBe("nachna");
    expect(featureByGroupId.get("group-004")?.properties.motif).toBe("bhitargaon");
    expect(featureByGroupId.get("group-005")?.properties.motif).toBe("deogarh");
    expect(featureByGroupId.get("group-015")?.properties.motif).toBe("nalanda");
    expect(featureByGroupId.get("group-016")?.properties.motif).toBe("mahabodhi");
    expect(featureByGroupId.get("group-029")?.properties.motif).toBe("eran");
    expect(featureByGroupId.get("group-050")?.properties.motif).toBe("mehrauli");
    expect(featureByGroupId.get("group-055")?.properties.motif).toBe("dhamekh");
    expect(featureByGroupId.get("group-093")?.properties.motif).toBe("ajanta");
    expect(featureByGroupId.get("group-130")?.properties.motif).toBe("allahabad_pillar");
    expect(featureByGroupId.get("group-020")?.properties.motif).toBe("pillar");

    for (const feature of derived.sitesGeoJson.features) {
      const primary = SITES_BY_ID.get(feature.properties.primaryEntryId)!;
      expect(feature.properties.motif).toBe(resolveMotif(primary));
    }

    // 1-argument buildSitesGeoJson stays backwards-compatible (motif omitted)
    const withoutSitesMap = buildSitesGeoJson(SITE_GROUPS);
    expect(withoutSitesMap.features[0]?.properties.motif).toBeUndefined();
  });

  test("migrates retired sub-motifs in historical catalogue revisions onto their canonical family motifs", () => {
    const legacyDoc = {
      version: 1,
      sections: [],
      sources: [],
      groupOverrides: {},
      sites: Object.keys(LEGACY_MOTIF_MAP).map((legacyMotif, idx) => ({
        id: String(900 + idx),
        category: "temple",
        motif: legacyMotif,
      })),
    };

    const migrated = migrateLegacyCatalogueDocument(legacyDoc) as {
      sites: { id: string; motif: string }[];
    };
    const expected = Object.values(LEGACY_MOTIF_MAP);
    expect(migrated.sites.map((s) => s.motif)).toEqual(expected);
  });

  test("drawMotif renders all 19 motifs cleanly with optional coloured era outline", () => {
    const allMotifs: readonly MotifId[] = [...REUSABLE_MOTIF_IDS, ...BESPOKE_MOTIF_IDS];
    const eraOutline = "#D94E2A";

    for (const motif of allMotifs) {
      let saveDepth = 0;
      let strokeCalls = 0;
      let fillCalls = 0;
      let maxEraWidth = 0;
      let maxCreamWidth = 0;
      let currentStroke = "";
      let currentWidth = 0;

      const mockCtx = {
        lineJoin: "miter",
        lineCap: "butt",
        fillStyle: "",
        get strokeStyle() {
          return currentStroke;
        },
        set strokeStyle(v: string) {
          currentStroke = v;
        },
        get lineWidth() {
          return currentWidth;
        },
        set lineWidth(v: number) {
          currentWidth = v;
        },
        save: () => {
          saveDepth += 1;
        },
        restore: () => {
          saveDepth -= 1;
        },
        scale: () => {},
        beginPath: () => {},
        closePath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        bezierCurveTo: () => {},
        quadraticCurveTo: () => {},
        ellipse: () => {},
        arc: () => {},
        fill: () => {
          fillCalls += 1;
        },
        stroke: () => {
          strokeCalls += 1;
          if (currentStroke === eraOutline) {
            maxEraWidth = Math.max(maxEraWidth, currentWidth);
          } else if (currentStroke === "#FBF5E6") {
            maxCreamWidth = Math.max(maxCreamWidth, currentWidth);
          }
        },
      } as unknown as CanvasRenderingContext2D;

      drawMotif(mockCtx, motif, 36, { outlineColor: eraOutline });

      expect(saveDepth, `unbalanced save/restore for "${motif}"`).toBe(0);
      expect(fillCalls, `no fills drawn for "${motif}"`).toBeGreaterThan(0);
      expect(strokeCalls, `no strokes drawn for "${motif}"`).toBeGreaterThan(0);
      expect(maxEraWidth, `era outline missing for "${motif}"`).toBeGreaterThan(0);
      expect(maxCreamWidth, `cream separation halo missing for "${motif}"`).toBeGreaterThan(0);
      expect(
        maxEraWidth,
        `era outline width should exceed cream separation halo width for "${motif}"`,
      ).toBeGreaterThan(maxCreamWidth);
    }
  });
});
