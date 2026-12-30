import { describe, expect, test } from "bun:test";
import { GROUP_BY_ID, SITES, SITES_BY_ID } from "../data/sites";
import type { CatalogueEntry } from "../lib/catalogue";
import { buildStateFilterOptions } from "../lib/indian-states";
import {
  CONTEMPORARY_REGIONAL_LABELS,
  MOTIF_FAMILIES,
  entryIsInscription,
  entryIsMonument,
  familiesForEntry,
  familyForMotif,
  matchesSiteFilters,
  periodBucketForCommissionLabel,
  periodBucketForEntry,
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
  test("exhaustively maps all 19 MotifIds (7 family + 12 bespoke) to the 7 families", () => {
    const allMotifs: readonly MotifId[] = [...REUSABLE_MOTIF_IDS, ...BESPOKE_MOTIF_IDS];
    expect(allMotifs).toHaveLength(19);

    const expectedByMotif: Record<MotifId, MotifFamily> = {
      shrine: "temples",
      sanchi: "temples",
      bhitargaon: "temples",
      deogarh: "temples",
      mahabodhi: "temples",
      nalanda: "temples",
      nachna: "temples",
      eran: "temples",

      cave: "caves",
      ajanta: "caves",
      udayagiri: "caves",

      stupa: "stupas",
      dhamekh: "stupas",

      monastery: "monasteries",

      pillar: "pillars",
      mehrauli: "pillars",
      allahabad_pillar: "pillars",

      slab: "inscriptions",

      mound: "remains",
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

  test("assigns all 12 bespoke great-site monuments to their architectural families regardless of stored category or motif", () => {
    const bespokeExpectations: readonly [string, MotifId, MotifFamily][] = [
      ["001", "sanchi", "temples"],
      ["002", "udayagiri", "caves"],
      ["003", "nachna", "temples"],
      ["004", "bhitargaon", "temples"],
      ["005", "deogarh", "temples"],
      ["015", "nalanda", "temples"],
      ["016", "mahabodhi", "temples"],
      ["029", "eran", "temples"],
      ["050", "mehrauli", "pillars"],
      ["055", "dhamekh", "stupas"],
      ["093", "ajanta", "caves"],
      ["130", "allahabad_pillar", "pillars"],
    ];

    for (const [id, expectedMotif, expectedFamily] of bespokeExpectations) {
      const bundled = SITES_BY_ID.get(id)!;
      expect(resolveMotif(bundled)).toBe(expectedMotif);
      expect(familyForMotif(resolveMotif(bundled))).toBe(expectedFamily);
      expect(matchesSiteFilters(bundled, [expectedFamily], "all")).toBe(true);

      const expectedFamilies = new Set(familiesForEntry(bundled));
      for (const other of MOTIF_FAMILIES) {
        expect(matchesSiteFilters(bundled, [other.id], "all")).toBe(expectedFamilies.has(other.id));
      }

      // Even if a synthetic record carries a mismatched category/motif, bespoke ID still determines primary family.
      const overridden = makeEntry({ id, category: "archaeological_site", motif: "mound" });
      expect(familyForMotif(resolveMotif(overridden))).toBe(expectedFamily);
      expect(matchesSiteFilters(overridden, [expectedFamily], "all")).toBe(true);
      expect(matchesSiteFilters(overridden, ["remains"], "all")).toBe(false);
    }
  });

  test("splits the Sanchi complex (group-001) across temples, pillars, stupas, monasteries, inscriptions, and remains with multi-tags", () => {
    const sanchiGroup = GROUP_BY_ID.get("group-001")!;
    const sanchiEntries = sanchiGroup.entryIds.map((id) => SITES_BY_ID.get(id)!);
    expect(sanchiGroup.entryIds).toEqual(["001", "026", "027", "028", "133"]);

    const matchingIds = (families: readonly MotifFamily[], period: PeriodFilter = "all") =>
      sanchiEntries
        .filter((entry) => matchesSiteFilters(entry, families, period))
        .map((entry) => entry.id);

    expect(matchingIds([])).toEqual(["001", "026", "027", "028", "133"]);
    expect(matchingIds(["temples"])).toEqual(["001", "027", "028"]);
    expect(matchingIds(["pillars"])).toEqual(["026"]);
    expect(matchingIds(["stupas"])).toEqual(["027", "133"]);
    expect(matchingIds(["monasteries"])).toEqual(["028"]);
    expect(matchingIds(["inscriptions"])).toEqual(["026", "133"]);
    expect(matchingIds(["pillars", "stupas"])).toEqual(["026", "027", "133"]);
    expect(matchingIds(["caves"])).toEqual([]);
  });

  test("supports multi-tag matching for inscribed pillars, caves, and temples as well as state filtering", () => {
    const prayagraj = SITES_BY_ID.get("130")!;
    expect(familiesForEntry(prayagraj)).toEqual(["pillars", "inscriptions"]);
    expect(matchesSiteFilters(prayagraj, ["pillars"], "all")).toBe(true);
    expect(matchesSiteFilters(prayagraj, ["inscriptions"], "all")).toBe(true);
    expect(entryIsInscription(prayagraj)).toBe(true);
    expect(entryIsMonument(prayagraj)).toBe(true);

    const mehrauli = SITES_BY_ID.get("050")!;
    expect(familiesForEntry(mehrauli)).toEqual(["pillars", "inscriptions"]);
    expect(matchesSiteFilters(mehrauli, ["inscriptions"], "all")).toBe(true);
    expect(matchesSiteFilters(mehrauli, ["inscriptions"], "all", "Delhi")).toBe(true);
    expect(matchesSiteFilters(mehrauli, ["inscriptions"], "all", "Gujarat")).toBe(false);

    const amreli = SITES_BY_ID.get("155")!;
    expect(amreli.state).toBe("Gujarat");
    expect(matchesSiteFilters(amreli, ["remains"], "all", "Gujarat")).toBe(true);
    expect(matchesSiteFilters(amreli, ["remains"], "all", "Bihar")).toBe(false);
  });

  test("preserves an active zero-count state in buildStateFilterOptions while dropping unselected zeros", () => {
    const counts = {
      Gujarat: 2,
      "Madhya Pradesh": 10,
      Delhi: 0,
      Bihar: 0,
      Pakistan: 3,
    };

    // Without an active selectedState, zero-count states are omitted.
    expect(buildStateFilterOptions(counts)).toEqual([
      { name: "Madhya Pradesh", count: 10, isIndianState: true },
      { name: "Gujarat", count: 2, isIndianState: true },
      { name: "Pakistan", count: 3, isIndianState: false },
    ]);

    // When Delhi is selected with 0 matches, it is preserved while other zero-count states stay omitted.
    expect(buildStateFilterOptions(counts, "Delhi")).toEqual([
      { name: "Madhya Pradesh", count: 10, isIndianState: true },
      { name: "Gujarat", count: 2, isIndianState: true },
      { name: "Delhi", count: 0, isIndianState: true },
      { name: "Pakistan", count: 3, isIndianState: false },
    ]);

    // Even if the active state is completely absent from counts (e.g. non-Indian region), it is preserved at 0.
    expect(buildStateFilterOptions({ Gujarat: 2 }, "Nepal")).toEqual([
      { name: "Gujarat", count: 2, isIndianState: true },
      { name: "Nepal", count: 0, isIndianState: false },
    ]);

    // "all" is never injected as a state option.
    expect(buildStateFilterOptions({ Gujarat: 2 }, "all")).toEqual([
      { name: "Gujarat", count: 2, isIndianState: true },
    ]);
  });

  test("classifies entries by resolveMotif rather than coarse catalogue category, including legacy fallbacks", () => {
    const templeWithPillar = makeEntry({ id: "901", category: "temple", motif: "pillar" });
    expect(matchesSiteFilters(templeWithPillar, ["pillars"], "all")).toBe(true);
    expect(matchesSiteFilters(templeWithPillar, ["temples"], "all")).toBe(false);

    const templeWithCave = makeEntry({ id: "902", category: "temple", motif: "cave" });
    expect(matchesSiteFilters(templeWithCave, ["caves"], "all")).toBe(true);
    expect(matchesSiteFilters(templeWithCave, ["temples"], "all")).toBe(false);

    const archWithTemple = makeEntry({
      id: "903",
      category: "archaeological_site",
      motif: "shrine",
    });
    expect(matchesSiteFilters(archWithTemple, ["temples"], "all")).toBe(true);
    expect(matchesSiteFilters(archWithTemple, ["remains"], "all")).toBe(false);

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
    expect(matchesSiteFilters(SITES_BY_ID.get("130")!, ["pillars"], "all")).toBe(true);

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

  test("splits commissionLabel cleanly into 3 periods (gupta, regional, later) and composes OR families with AND period", () => {
    expect([...CONTEMPORARY_REGIONAL_LABELS].sort()).toEqual([
      "Aulikara",
      "Huna period",
      "Licchavi",
      "Pre-Gupta core",
      "Vakataka",
      "Western Kshatrapa",
    ]);

    expect(periodBucketForCommissionLabel(undefined)).toBe("gupta");
    expect(periodBucketForCommissionLabel("")).toBe("gupta");
    expect(periodBucketForCommissionLabel("   ")).toBe("gupta");

    for (const label of CONTEMPORARY_REGIONAL_LABELS) {
      expect(periodBucketForCommissionLabel(label)).toBe("regional");
    }

    for (const laterLabel of [
      "Later Gupta",
      "Dakshina Kosala",
      "Pratihara-era reuse",
      "Post-550 / later phase",
      "Pala-period fabric",
      "Possibly Pala-period",
      "Shailodbhava",
      "Kalachuri",
      "Gauda",
    ]) {
      expect(periodBucketForCommissionLabel(laterLabel)).toBe("later");
    }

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
    const laterStupa = makeEntry({
      id: "913",
      category: "archaeological_site",
      motif: "stupa",
      factCheck: { verdict: "minor", commissionLabel: "Later Gupta" },
    });
    const laterTemple = makeEntry({
      id: "914",
      category: "temple",
      motif: "shrine",
      factCheck: { verdict: "ok", commissionLabel: "Dakshina Kosala" },
    });

    expect(periodBucketForEntry(guptaTemple)).toBe("gupta");
    expect(periodBucketForEntry(regionalCave)).toBe("regional");
    expect(periodBucketForEntry(guptaPillar)).toBe("gupta");
    expect(periodBucketForEntry(laterStupa)).toBe("later");
    expect(periodBucketForEntry(laterTemple)).toBe("later");

    // Period-only filtering across all 4 PeriodFilter values
    expect(matchesSiteFilters(guptaTemple, [], "all")).toBe(true);
    expect(matchesSiteFilters(guptaTemple, [], "gupta")).toBe(true);
    expect(matchesSiteFilters(guptaTemple, [], "regional")).toBe(false);
    expect(matchesSiteFilters(guptaTemple, [], "later")).toBe(false);

    expect(matchesSiteFilters(regionalCave, [], "all")).toBe(true);
    expect(matchesSiteFilters(regionalCave, [], "gupta")).toBe(false);
    expect(matchesSiteFilters(regionalCave, [], "regional")).toBe(true);
    expect(matchesSiteFilters(regionalCave, [], "later")).toBe(false);

    expect(matchesSiteFilters(laterStupa, [], "all")).toBe(true);
    expect(matchesSiteFilters(laterStupa, [], "gupta")).toBe(false);
    expect(matchesSiteFilters(laterStupa, [], "regional")).toBe(false);
    expect(matchesSiteFilters(laterStupa, [], "later")).toBe(true);

    // Empty commissionLabel counts as Gupta
    expect(matchesSiteFilters(guptaPillar, [], "gupta")).toBe(true);
    expect(matchesSiteFilters(guptaPillar, [], "regional")).toBe(false);
    expect(matchesSiteFilters(guptaPillar, [], "later")).toBe(false);

    // OR across selected families, AND with period
    const selected: readonly MotifFamily[] = ["temples", "caves"];
    expect(matchesSiteFilters(guptaTemple, selected, "all")).toBe(true);
    expect(matchesSiteFilters(regionalCave, selected, "all")).toBe(true);
    expect(matchesSiteFilters(laterTemple, selected, "all")).toBe(true);
    expect(matchesSiteFilters(guptaPillar, selected, "all")).toBe(false);
    expect(matchesSiteFilters(laterStupa, selected, "all")).toBe(false);

    expect(matchesSiteFilters(guptaTemple, selected, "gupta")).toBe(true);
    expect(matchesSiteFilters(regionalCave, selected, "gupta")).toBe(false);
    expect(matchesSiteFilters(laterTemple, selected, "gupta")).toBe(false);

    expect(matchesSiteFilters(guptaTemple, selected, "regional")).toBe(false);
    expect(matchesSiteFilters(regionalCave, selected, "regional")).toBe(true);
    expect(matchesSiteFilters(laterTemple, selected, "regional")).toBe(false);

    expect(matchesSiteFilters(guptaTemple, selected, "later")).toBe(false);
    expect(matchesSiteFilters(regionalCave, selected, "later")).toBe(false);
    expect(matchesSiteFilters(laterTemple, selected, "later")).toBe(true);
    expect(matchesSiteFilters(laterStupa, selected, "later")).toBe(false);

    // Full bundled corpus partitions into exact 3-way buckets (105 gupta + 21 regional + 28 later = 154)
    const guptaCount = SITES.filter((s) => periodBucketForEntry(s) === "gupta").length;
    const regionalCount = SITES.filter((s) => periodBucketForEntry(s) === "regional").length;
    const laterCount = SITES.filter((s) => periodBucketForEntry(s) === "later").length;

    expect(guptaCount).toBe(105);
    expect(regionalCount).toBe(21);
    expect(laterCount).toBe(28);
    expect(guptaCount + regionalCount + laterCount).toBe(154);
    expect(SITES).toHaveLength(154);

    expect(SITES.filter((s) => matchesSiteFilters(s, [], "gupta"))).toHaveLength(105);
    expect(SITES.filter((s) => matchesSiteFilters(s, [], "regional"))).toHaveLength(21);
    expect(SITES.filter((s) => matchesSiteFilters(s, [], "later"))).toHaveLength(28);
    expect(SITES.filter((s) => matchesSiteFilters(s, [], "all"))).toHaveLength(154);

    for (const def of MOTIF_FAMILIES) {
      const count = SITES.filter((s) => matchesSiteFilters(s, [def.id], "all")).length;
      expect(count, `expected at least one bundled site in family "${def.id}"`).toBeGreaterThan(0);
    }
  });
});
