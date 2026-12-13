import { describe, expect, test } from "bun:test";
import { GROUP_BY_ID, SITES, SITES_BY_ID } from "../data/sites";
import type { CatalogueEntry } from "../lib/catalogue";
import {
  MOTIF_FAMILIES,
  familyForMotif,
  matchesSiteFilters,
  type MotifFamily,
  type PeriodFilter,
} from "../lib/motif-families";
import { BESPOKE_MOTIF_IDS, REUSABLE_MOTIF_IDS, resolveMotif, type MotifId } from "../lib/motifs";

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
    description: "Test monument entry for motif family filtering checks.",
    sources: [{ code: "U", detail: "1" }],
    factCheck: { verdict: "ok" },
    ...overrides,
  };
}

describe("motif families & site filtering", () => {
  test("exhaustively maps all 20 MotifIds (15 reusable + 5 bespoke) to the 7 families", () => {
    const allMotifs: readonly MotifId[] = [...REUSABLE_MOTIF_IDS, ...BESPOKE_MOTIF_IDS];
    expect(allMotifs).toHaveLength(20);

    const expectedByMotif: Record<MotifId, MotifFamily> = {
      shrine: "temples",
      brick_temple: "temples",
      terraced_temple: "temples",
      sanchi: "temples",
      bhitargaon: "temples",
      deogarh: "temples",

      cave: "caves",
      shelter: "caves",

      stupa: "stupas",
      terraced_stupa: "stupas",
      dhamekh: "stupas",

      monastery: "monasteries",

      pillar: "pillars",
      mehrauli: "pillars",

      slab: "inscriptions",
      rock_inscription: "inscriptions",

      gateway: "remains",
      mound: "remains",
      foundations: "remains",
      fort: "remains",
    };

    const validFamilies = new Set<MotifFamily>(MOTIF_FAMILIES.map((f) => f.id));
    expect(MOTIF_FAMILIES.map((f) => f.id)).toEqual([
      "temples",
      "caves",
      "stupas",
      "monasteries",
      "pillars",
      "inscriptions",
      "remains",
    ]);

    for (const motif of allMotifs) {
      const family = familyForMotif(motif);
      expect(validFamilies.has(family)).toBe(true);
      expect(family).toBe(expectedByMotif[motif]);
    }

    for (const def of MOTIF_FAMILIES) {
      expect(def.label.trim().length).toBeGreaterThan(0);
      expect(def.hint.trim().length).toBeGreaterThan(0);
      expect(familyForMotif(def.icon)).toBe(def.id);
    }
  });

  test("assigns all 5 bespoke custom monuments to their architectural families regardless of stored category or motif", () => {
    const bespokeExpectations: readonly [string, MotifId, MotifFamily][] = [
      ["001", "sanchi", "temples"],
      ["004", "bhitargaon", "temples"],
      ["005", "deogarh", "temples"],
      ["050", "mehrauli", "pillars"],
      ["055", "dhamekh", "stupas"],
    ];

    for (const [id, expectedMotif, expectedFamily] of bespokeExpectations) {
      const bundled = SITES_BY_ID.get(id)!;
      expect(resolveMotif(bundled)).toBe(expectedMotif);
      expect(familyForMotif(resolveMotif(bundled))).toBe(expectedFamily);
      expect(matchesSiteFilters(bundled, [expectedFamily], "all")).toBe(true);

      for (const other of MOTIF_FAMILIES) {
        if (other.id !== expectedFamily) {
          expect(matchesSiteFilters(bundled, [other.id], "all")).toBe(false);
        }
      }

      // Even if a synthetic record carries a mismatched category/motif, bespoke ID still determines family.
      const overridden = makeEntry({ id, category: "archaeological_site", motif: "mound" });
      expect(familyForMotif(resolveMotif(overridden))).toBe(expectedFamily);
      expect(matchesSiteFilters(overridden, [expectedFamily], "all")).toBe(true);
      expect(matchesSiteFilters(overridden, ["remains"], "all")).toBe(false);
    }
  });

  test("splits the Sanchi complex (group-001) accurately across temples, pillars, stupas, and monasteries", () => {
    const sanchiGroup = GROUP_BY_ID.get("group-001")!;
    const sanchiEntries = sanchiGroup.entryIds.map((id) => SITES_BY_ID.get(id)!);
    expect(sanchiGroup.entryIds).toEqual(["001", "026", "027", "028"]);

    const matchingIds = (families: readonly MotifFamily[], period: PeriodFilter = "all") =>
      sanchiEntries
        .filter((entry) => matchesSiteFilters(entry, families, period))
        .map((entry) => entry.id);

    expect(matchingIds([])).toEqual(["001", "026", "027", "028"]);
    expect(matchingIds(["temples"])).toEqual(["001"]);
    expect(matchingIds(["pillars"])).toEqual(["026"]);
    expect(matchingIds(["stupas"])).toEqual(["027"]);
    expect(matchingIds(["monasteries"])).toEqual(["028"]);
    expect(matchingIds(["pillars", "stupas"])).toEqual(["026", "027"]);
    expect(matchingIds(["caves", "inscriptions", "remains"])).toEqual([]);
  });

  test("classifies entries by resolveMotif rather than coarse catalogue category, including legacy fallbacks", () => {
    const templeWithPillar = makeEntry({ id: "901", category: "temple", motif: "pillar" });
    expect(matchesSiteFilters(templeWithPillar, ["pillars"], "all")).toBe(true);
    expect(matchesSiteFilters(templeWithPillar, ["temples"], "all")).toBe(false);

    const templeWithShelter = makeEntry({ id: "902", category: "temple", motif: "shelter" });
    expect(matchesSiteFilters(templeWithShelter, ["caves"], "all")).toBe(true);
    expect(matchesSiteFilters(templeWithShelter, ["temples"], "all")).toBe(false);

    const archWithTerracedTemple = makeEntry({
      id: "903",
      category: "archaeological_site",
      motif: "terraced_temple",
    });
    expect(matchesSiteFilters(archWithTerracedTemple, ["temples"], "all")).toBe(true);
    expect(matchesSiteFilters(archWithTerracedTemple, ["remains"], "all")).toBe(false);

    const inscriptionWithPillar = makeEntry({
      id: "904",
      category: "inscription",
      motif: "pillar",
    });
    expect(matchesSiteFilters(inscriptionWithPillar, ["pillars"], "all")).toBe(true);
    expect(matchesSiteFilters(inscriptionWithPillar, ["inscriptions"], "all")).toBe(false);

    // Real bundled entries with motifs outside their coarse category bucket
    expect(matchesSiteFilters(SITES_BY_ID.get("020")!, ["pillars"], "all")).toBe(true);
    expect(matchesSiteFilters(SITES_BY_ID.get("012")!, ["stupas"], "all")).toBe(true);
    expect(matchesSiteFilters(SITES_BY_ID.get("060")!, ["monasteries"], "all")).toBe(true);
    expect(matchesSiteFilters(SITES_BY_ID.get("048")!, ["caves"], "all")).toBe(true);

    // Legacy entries without explicit motif fall back via defaultMotifForCategory
    expect(matchesSiteFilters(makeEntry({ category: "temple", motif: undefined }), ["temples"], "all")).toBe(
      true,
    );
    expect(matchesSiteFilters(makeEntry({ category: "cave", motif: undefined }), ["caves"], "all")).toBe(
      true,
    );
    expect(
      matchesSiteFilters(makeEntry({ category: "inscription", motif: undefined }), ["inscriptions"], "all"),
    ).toBe(true);
    expect(
      matchesSiteFilters(
        makeEntry({ category: "archaeological_site", motif: undefined }),
        ["remains"],
        "all",
      ),
    ).toBe(true);
  });

  test("preserves commissionLabel period filtering and composes OR families with AND period", () => {
    const guptaTemple = makeEntry({
      id: "910",
      motif: "shrine",
      factCheck: { verdict: "ok" },
    });
    const regionalCave = makeEntry({
      id: "911",
      category: "cave",
      motif: "cave",
      factCheck: { verdict: "ok", commissionLabel: "Vakataka" },
    });
    const guptaPillar = makeEntry({
      id: "912",
      category: "inscription",
      motif: "pillar",
      factCheck: { verdict: "ok", commissionLabel: "" },
    });
    const regionalStupa = makeEntry({
      id: "913",
      category: "archaeological_site",
      motif: "stupa",
      factCheck: { verdict: "minor", commissionLabel: "Later Gupta" },
    });

    // Period-only filtering
    expect(matchesSiteFilters(guptaTemple, [], "all")).toBe(true);
    expect(matchesSiteFilters(guptaTemple, [], "gupta")).toBe(true);
    expect(matchesSiteFilters(guptaTemple, [], "regional")).toBe(false);

    expect(matchesSiteFilters(regionalCave, [], "all")).toBe(true);
    expect(matchesSiteFilters(regionalCave, [], "gupta")).toBe(false);
    expect(matchesSiteFilters(regionalCave, [], "regional")).toBe(true);

    // Empty commissionLabel counts as Gupta
    expect(matchesSiteFilters(guptaPillar, [], "gupta")).toBe(true);
    expect(matchesSiteFilters(guptaPillar, [], "regional")).toBe(false);

    // OR across selected families, AND with period
    const selected: readonly MotifFamily[] = ["temples", "caves"];
    expect(matchesSiteFilters(guptaTemple, selected, "all")).toBe(true);
    expect(matchesSiteFilters(regionalCave, selected, "all")).toBe(true);
    expect(matchesSiteFilters(guptaPillar, selected, "all")).toBe(false);
    expect(matchesSiteFilters(regionalStupa, selected, "all")).toBe(false);

    expect(matchesSiteFilters(guptaTemple, selected, "gupta")).toBe(true);
    expect(matchesSiteFilters(regionalCave, selected, "gupta")).toBe(false);

    expect(matchesSiteFilters(guptaTemple, selected, "regional")).toBe(false);
    expect(matchesSiteFilters(regionalCave, selected, "regional")).toBe(true);
    expect(matchesSiteFilters(regionalStupa, selected, "regional")).toBe(false);

    // Full bundled corpus partitions cleanly across Gupta vs Regional and covers all 7 families
    const guptaCount = SITES.filter((s) => matchesSiteFilters(s, [], "gupta")).length;
    const regionalCount = SITES.filter((s) => matchesSiteFilters(s, [], "regional")).length;
    expect(guptaCount).toBeGreaterThan(0);
    expect(regionalCount).toBeGreaterThan(0);
    expect(guptaCount + regionalCount).toBe(SITES.length);

    for (const def of MOTIF_FAMILIES) {
      const count = SITES.filter((s) => matchesSiteFilters(s, [def.id], "all")).length;
      expect(count, `expected at least one bundled site in family "${def.id}"`).toBeGreaterThan(0);
    }
  });
});
