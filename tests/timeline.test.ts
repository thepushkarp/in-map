import { describe, expect, test } from "bun:test";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { FeatureCollection, Polygon } from "geojson";
import { SITES, SITES_BY_ID, SITE_GROUPS } from "../data/sites";
import { NEIGHBOUR_LABELS, REIGNS, REIGNS_BY_ID } from "../data/reigns";
import { filterGroupsForReign, RandomSiteDeck } from "../lib/random-site";
import { evaluateSiteForReign, parseSiteDate, reignAttributionLabel } from "../lib/site-dates";

type EmpireFeatureProperties = {
  id: string;
  kind: "empire" | "neighbour";
  name: string;
  note: string;
  fillColor: string;
  edgeColor: string;
  labelLng: number;
  labelLat: number;
};

type EmpireCollection = FeatureCollection<Polygon, EmpireFeatureProperties>;

const EMPIRES_PATH = join(import.meta.dir, "../public/geo/empires.geojson");
const empires = JSON.parse(readFileSync(EMPIRES_PATH, "utf8")) as EmpireCollection;

function signedArea(ring: readonly number[][]): number {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

function insideRing(point: readonly [number, number], ring: readonly number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (
      yi > point[1] !== yj > point[1] &&
      point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function segmentsIntersect(
  a: readonly number[],
  b: readonly number[],
  c: readonly number[],
  d: readonly number[],
): boolean {
  const ccw = (p1: readonly number[], p2: readonly number[], p3: readonly number[]) =>
    (p3[1] - p1[1]) * (p2[0] - p1[0]) > (p2[1] - p1[1]) * (p3[0] - p1[0]);
  return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
}

function hasSelfIntersection(ring: readonly number[][]): boolean {
  const n = ring.length - 1;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsIntersect(ring[i], ring[i + 1], ring[j], ring[j + 1])) return true;
    }
  }
  return false;
}

describe("parseSiteDate", () => {
  test("parses all bundled sites into valid ranges with concise labels", () => {
    expect(SITES.length).toBeGreaterThanOrEqual(129);
    for (const site of SITES) {
      const info = parseSiteDate(site);
      expect(Number.isFinite(info.rangeStart), `${site.id} rangeStart`).toBe(true);
      expect(Number.isFinite(info.rangeEnd), `${site.id} rangeEnd`).toBe(true);
      expect(info.rangeStart, `${site.id} rangeStart <= rangeEnd`).toBeLessThanOrEqual(info.rangeEnd);
      expect(info.rangeStart, `${site.id} reasonable start`).toBeGreaterThanOrEqual(200);
      expect(info.rangeEnd, `${site.id} reasonable end`).toBeLessThanOrEqual(800);
      expect(info.shortLabel.trim().length, `${site.id} shortLabel`).toBeGreaterThan(0);
      if (info.isExact) {
        expect(info.exactYears.length, `${site.id} exactYears`).toBeGreaterThan(0);
      } else {
        expect(info.exactYears, `${site.id} no exactYears when approximate`).toEqual([]);
      }
    }
  });

  test("recognizes all 21 exact-year entries spanning 371–533 CE", () => {
    const expectedExact: Readonly<Record<string, { years: number[]; label: string }>> = {
      "042": { years: [371], label: "371 CE" },
      "051": { years: [380], label: "380 CE" },
      "022": { years: [401], label: "401 CE" },
      "052": { years: [415], label: "415 CE" },
      "025": { years: [425], label: "425 CE" },
      "119": { years: [431], label: "431 CE" },
      "125": { years: [435], label: "435 CE" },
      "120": { years: [436, 473], label: "436, 473 CE" },
      "075": { years: [447], label: "447 CE" },
      "127": { years: [455], label: "455 CE" },
      "049": { years: [460], label: "460 CE" },
      "053": { years: [460], label: "460 CE" },
      "081": { years: [464], label: "464 CE" },
      "126": { years: [465], label: "465 CE" },
      "121": { years: [467], label: "467 CE" },
      "030": { years: [484], label: "484 CE" },
      "122": { years: [490], label: "490 CE" },
      "129": { years: [507], label: "507 CE" },
      "032": { years: [510], label: "510 CE" },
      "123": { years: [515], label: "515 CE" },
      "124": { years: [532], label: "532 CE" },
    };

    const exactSites = SITES.filter((site) => parseSiteDate(site).isExact);
    expect(exactSites.length).toBeGreaterThanOrEqual(21);

    const allExactYears = exactSites.flatMap((site) => parseSiteDate(site).exactYears);
    expect(Math.min(...allExactYears)).toBe(371);
    expect(Math.max(...allExactYears)).toBeGreaterThanOrEqual(532);

    for (const [id, expected] of Object.entries(expectedExact)) {
      const site = SITES_BY_ID.get(id);
      expect(site, `missing site ${id}`).toBeDefined();
      const info = parseSiteDate(site!);
      expect(info.isExact, `${id} isExact`).toBe(true);
      expect(info.exactYears, `${id} exactYears`).toEqual(expected.years);
      expect(info.shortLabel, `${id} shortLabel`).toBe(expected.label);
    }

    // Two-year CE conversions preserve their full era interval label and conditional flag.
    expect(parseSiteDate(SITES_BY_ID.get("022")!).eraIntervalLabel).toBe("401–402 CE");
    expect(parseSiteDate(SITES_BY_ID.get("075")!).isConditional).toBe(true);
  });

  test("parses #130 Allahabad Pillar and calibrated century ranges accurately", () => {
    const allahabad = parseSiteDate({
      id: "130",
      dating: "Mid-fourth century CE, reign of Samudragupta (c. 350–375 CE)",
    });
    expect(allahabad).toEqual({
      exactYears: [],
      rangeStart: 350,
      rangeEnd: 375,
      isExact: false,
      shortLabel: "c. 350–375 CE",
    });

    const cases: Array<[string, number, number]> = [
      ["Early fifth century CE, architectural comparison", 400, 440],
      ["Mid-fifth century CE, stylistic comparison", 435, 465],
      ["Later fifth century CE, Harishena’s Vakataka period", 465, 500],
      ["Fifth century CE, architectural sculpture", 400, 500],
      ["Fifth–sixth centuries CE for the main brick temple", 400, 600],
      ["Sixth century CE, relative to Bhumara", 500, 600],
      ["Seventh century CE, Panduvamshi period", 600, 700],
      ["Fifth to early sixth century CE, disputed within this range", 400, 540],
      ["Mid to later seventh century CE, usually c. 656–675", 656, 675],
    ];

    for (const [dating, expectedStart, expectedEnd] of cases) {
      const info = parseSiteDate({ id: "test", dating });
      expect(info.isExact, dating).toBe(false);
      expect(info.rangeStart, `${dating} start`).toBe(expectedStart);
      expect(info.rangeEnd, `${dating} end`).toBe(expectedEnd);
    }

    // Ajanta Cave 19 & monasteries should preserve primary "Later fifth century CE" span
    for (const id of ["093", "094"]) {
      const info = parseSiteDate(SITES_BY_ID.get(id)!);
      expect(info.isExact).toBe(false);
      expect(info.rangeStart).toBe(465);
      expect(info.rangeEnd).toBe(500);
    }
  });
});

describe("evaluateSiteForReign", () => {
  test("classifies exact, range, and outside sites cleanly including multi-year inscriptions", () => {
    const udayagiri6 = parseSiteDate(SITES_BY_ID.get("022")!); // 401 CE
    expect(evaluateSiteForReign(udayagiri6, 375, 415)).toBe("exact");
    expect(evaluateSiteForReign(udayagiri6, 335, 375)).toBe("outside");
    expect(evaluateSiteForReign(udayagiri6, 415, 455)).toBe("outside");

    const dashapuraSun = parseSiteDate(SITES_BY_ID.get("120")!); // 436, 473 CE
    expect(evaluateSiteForReign(dashapuraSun, 415, 455)).toBe("exact"); // 436 CE
    expect(evaluateSiteForReign(dashapuraSun, 455, 467)).toBe("range"); // spans 436..473
    expect(evaluateSiteForReign(dashapuraSun, 467, 550)).toBe("exact"); // 473 CE
    expect(evaluateSiteForReign(dashapuraSun, 375, 415)).toBe("outside");

    const sanchi17 = parseSiteDate(SITES_BY_ID.get("001")!); // 400–440 CE
    expect(evaluateSiteForReign(sanchi17, 375, 415)).toBe("range");
    expect(evaluateSiteForReign(sanchi17, 415, 455)).toBe("range");
    expect(evaluateSiteForReign(sanchi17, 455, 467)).toBe("outside");
    expect(evaluateSiteForReign(sanchi17, 319, 335)).toBe("outside");

    // Shared reign boundary years belong exclusively to the incoming reign (half-open [start, end)).
    const bilsar = SITES_BY_ID.get("052")!; // GE 96, 415–416 CE (Kumaragupta I)
    const bilsarDate = parseSiteDate(bilsar);
    expect(evaluateSiteForReign(bilsarDate, 375, 415)).toBe("range"); // does not count as Chandragupta II exact
    expect(evaluateSiteForReign(bilsarDate, 415, 455)).toBe("exact"); // Kumaragupta I
    expect(reignAttributionLabel(bilsar, bilsarDate, REIGNS)).toBe("Kumaragupta I");

    const junagadh = SITES_BY_ID.get("127")!; // GE 136–138, 455–457 CE (Skandagupta)
    const junagadhDate = parseSiteDate(junagadh);
    expect(evaluateSiteForReign(junagadhDate, 415, 455)).toBe("range");
    expect(evaluateSiteForReign(junagadhDate, 455, 467)).toBe("exact");
    expect(reignAttributionLabel(junagadh, junagadhDate, REIGNS)).toBe("Skandagupta");

    const changuNarayan = SITES_BY_ID.get("081")!; // 464 CE (Licchavi king Manadeva)
    expect(reignAttributionLabel(changuNarayan, parseSiteDate(changuNarayan), REIGNS)).toBe("Licchavi");

    const dashapuraMonastery = SITES_BY_ID.get("121")!; // 467–468 CE (Aulikara)
    const dashapuraMonasteryDate = parseSiteDate(dashapuraMonastery);
    expect(evaluateSiteForReign(dashapuraMonasteryDate, 455, 467)).toBe("range");
    expect(evaluateSiteForReign(dashapuraMonasteryDate, 467, 550)).toBe("exact");
    expect(reignAttributionLabel(dashapuraMonastery, dashapuraMonasteryDate, REIGNS)).toBe("Aulikara");

    const dashapuraSunEntry = SITES_BY_ID.get("120")!; // 436–437 & 473 CE (Aulikara)
    expect(reignAttributionLabel(dashapuraSunEntry, dashapuraSun, REIGNS)).toBe("Aulikara");
  });
});

describe("REIGNS data", () => {
  test("defines 8 ordered stops with contiguous reign intervals and valid metadata", () => {
    expect(REIGNS.map((r) => r.id)).toEqual([
      "all",
      "chandragupta-i",
      "samudragupta",
      "chandragupta-ii",
      "kumaragupta-i",
      "skandagupta",
      "later-imperial",
      "post-imperial",
    ]);

    const hexColor = /^#[0-9A-Fa-f]{6}$/;
    const bannedCopy = /\b(golden age|masterpiece|iconic|vibrant|defining work)\b/i;

    for (const reign of REIGNS) {
      expect(REIGNS_BY_ID.get(reign.id)).toBe(reign);
      expect(reign.startYear).toBeLessThan(reign.endYear);
      expect(reign.summary.trim().length).toBeGreaterThan(20);
      expect(bannedCopy.test(reign.summary), `${reign.id} summary avoids promotional copy`).toBe(false);
      expect(hexColor.test(reign.fillColor), `${reign.id} fillColor`).toBe(true);
      expect(hexColor.test(reign.edgeColor), `${reign.id} edgeColor`).toBe(true);

      if (reign.id === "all" || reign.id === "post-imperial") {
        expect(reign.coinSrc).toBeNull();
        expect(reign.empireFeatureId).toBeNull();
      } else {
        expect(reign.coinSrc).toBe(`/coins/${reign.id}.jpg`);
        expect(reign.empireFeatureId).toBe(`gupta-${reign.id}`);
      }
    }

    // Chronological stops (index 1..7) should form a contiguous span 319–675 CE
    const chronological = REIGNS.slice(1);
    expect(chronological[0].startYear).toBe(319);
    expect(chronological[chronological.length - 1].endYear).toBe(675);
    for (let i = 1; i < chronological.length; i++) {
      expect(chronological[i].startYear).toBe(chronological[i - 1].endYear);
    }
  });
});

describe("public/geo/empires.geojson", () => {
  test("ships compact, valid right-hand-wound polygons matching all reign and neighbour IDs", () => {
    expect(statSync(EMPIRES_PATH).size).toBeLessThan(60_000);
    expect(empires.type).toBe("FeatureCollection");
    expect(empires.features.length).toBe(41);

    const byId = new Map(empires.features.map((f) => [f.properties.id, f]));

    for (const feature of empires.features) {
      expect(feature.type).toBe("Feature");
      expect(feature.geometry.type).toBe("Polygon");
      expect(feature.geometry.coordinates).toHaveLength(1);

      const ring = feature.geometry.coordinates[0];
      const uniqueVerts = ring.length - 1;
      expect(uniqueVerts, `${feature.properties.id} vertex count`).toBeGreaterThanOrEqual(20);
      expect(uniqueVerts, `${feature.properties.id} vertex count`).toBeLessThanOrEqual(40);
      expect(ring[0], `${feature.properties.id} closed ring`).toEqual(ring[ring.length - 1]);
      expect(signedArea(ring), `${feature.properties.id} CCW right-hand winding`).toBeGreaterThan(0);
      expect(hasSelfIntersection(ring), `${feature.properties.id} no self-intersections`).toBe(false);

      const props = feature.properties;
      expect(props.note).toBe("approximate");
      expect(["empire", "neighbour"]).toContain(props.kind);
      expect(props.name.length).toBeGreaterThan(0);
      expect(
        insideRing([props.labelLng, props.labelLat], ring),
        `${props.id} label anchor inside polygon`,
      ).toBe(true);
    }

    for (const reign of REIGNS) {
      if (reign.empireFeatureId) {
        const feat = byId.get(reign.empireFeatureId);
        expect(feat, `missing empire feature ${reign.empireFeatureId}`).toBeDefined();
        expect(feat!.properties.kind).toBe("empire");
      }
      for (const nId of reign.neighbourFeatureIds) {
        const feat = byId.get(nId);
        expect(feat, `missing neighbour feature ${nId}`).toBeDefined();
        expect(feat!.properties.kind).toBe("neighbour");
      }
    }

    for (const neighbour of NEIGHBOUR_LABELS) {
      const feat = byId.get(neighbour.id);
      expect(feat, `missing NEIGHBOUR_LABELS feature ${neighbour.id}`).toBeDefined();
      expect(
        insideRing(neighbour.coordinates, feat!.geometry.coordinates[0]),
        `${neighbour.id} NEIGHBOUR_LABELS coordinates inside polygon`,
      ).toBe(true);
    }
  });

  test("encloses key historical anchors within their respective imperial and neighbour extents", () => {
    const ringOf = (id: string) =>
      empires.features.find((f) => f.properties.id === id)!.geometry.coordinates[0];

    expect(insideRing([85.18, 25.6], ringOf("gupta-chandragupta-i"))).toBe(true); // Pataliputra
    expect(insideRing([77.67, 27.505], ringOf("gupta-samudragupta"))).toBe(true); // Mathura
    expect(insideRing([75.77, 23.208], ringOf("gupta-samudragupta"))).toBe(false); // Ujjayini not yet conquered
    expect(insideRing([75.77, 23.208], ringOf("gupta-chandragupta-ii"))).toBe(true); // Ujjayini conquered
    expect(insideRing([70.483, 21.526], ringOf("gupta-kumaragupta-i"))).toBe(true); // Junagadh
    expect(insideRing([70.483, 21.526], ringOf("gupta-skandagupta"))).toBe(true); // Junagadh
    expect(insideRing([90.976, 23.586], ringOf("gupta-later-imperial"))).toBe(true); // Gunaighar
    expect(insideRing([75.7, 20.553], ringOf("vakatakas"))).toBe(true); // Ajanta
    expect(insideRing([79.336, 21.396], ringOf("vakatakas"))).toBe(true); // Ramtek
    expect(insideRing([75.38, 19.48], ringOf("vakatakas"))).toBe(true); // Paithan (Pratishthana)
    expect(insideRing([77.13, 20.11], ringOf("vakatakas"))).toBe(true); // Washim (Vatsagulma)
    expect(insideRing([85.428, 27.716], ringOf("licchavis"))).toBe(true); // Changu Narayan
    expect(insideRing([92.758, 26.631], ringOf("kamarupa"))).toBe(true); // Da Parbatia
    expect(insideRing([75.073, 24.056], ringOf("aulikaras"))).toBe(true); // Dashapura
    expect(insideRing([78.24, 25.783], ringOf("nagas"))).toBe(true); // Padmavati (Pawaya)
    expect(insideRing([76.817, 29.967], ringOf("yaudheyas"))).toBe(true); // Thanesar country
    expect(insideRing([73.03, 26.35], ringOf("gupta-chandragupta-ii"))).toBe(false); // Marwar left outside
    expect(insideRing([90.976, 23.586], ringOf("gupta-samudragupta"))).toBe(false); // Samatata was a frontier tributary
    expect(insideRing([75.77, 23.208], ringOf("western-kshatrapas"))).toBe(false); // Western Kshatrapas ruled Gujarat, not Ujjayini
    expect(insideRing([70.483, 21.526], ringOf("western-kshatrapas"))).toBe(true); // Gujarat/Junagadh inside Western Kshatrapas
    expect(insideRing([70.483, 21.526], ringOf("gupta-chandragupta-ii"))).toBe(false); // Saurashtra outside Chandragupta II (under Sarva Bhattaraka)
    expect(insideRing([71.205, 21.604], ringOf("sarva-bhattaraka"))).toBe(true); // Amreli/Saurashtra under Sarva Bhattaraka
    expect(insideRing([71.205, 21.604], ringOf("gupta-kumaragupta-i"))).toBe(true); // Amreli/Saurashtra annexed by Kumaragupta I
    expect(insideRing([82.253, 17.117], ringOf("gupta-chandragupta-ii"))).toBe(false); // Coastal Andhra (Kalinga/Salankayanas) not directly annexed
    expect(insideRing([79.7, 12.83], ringOf("gupta-chandragupta-ii"))).toBe(false); // Kanchi (Pallavas) not directly annexed
    expect(insideRing([71.578, 34.008], ringOf("later-kushans"))).toBe(true); // Purushapura in Later Kushans
    expect(insideRing([78.12, 9.925], ringOf("pandyas"))).toBe(true); // Madurai in revived Pandyas
    expect(insideRing([76.198, 10.224], ringOf("cheras"))).toBe(true); // Muziris in Cheras
    expect(insideRing([74.79, 34.09], ringOf("kashmir"))).toBe(true); // Pravarapura (Srinagar) in Kashmir
  });
});

describe("filterGroupsForReign + RandomSiteDeck", () => {
  test("restricts multi-entry complexes like Udayagiri to entries belonging to the active reign", () => {
    const samudra = REIGNS_BY_ID.get("samudragupta")!;
    const dateById = new Map(SITES.map((s) => [s.id, parseSiteDate(s)]));
    const filtered = filterGroupsForReign(SITE_GROUPS, (id) => {
      const info = dateById.get(id);
      return info
        ? evaluateSiteForReign(info, samudra.startYear, samudra.endYear) !== "outside"
        : false;
    });

    const udayagiri = filtered.find((g) => g.entryIds.includes("024"));
    expect(udayagiri).toBeDefined();
    expect(udayagiri!.entryIds).toEqual(["024"]);

    const deck = new RandomSiteDeck(filtered);
    for (let i = 0; i < filtered.length * 2; i++) {
      const drawn = deck.nextEntryId();
      expect(drawn).not.toBeNull();
      const info = dateById.get(drawn!)!;
      expect(evaluateSiteForReign(info, samudra.startYear, samudra.endYear)).not.toBe("outside");
    }

    // Empty intersection must stay empty rather than falling back.
    const emptyPool = filterGroupsForReign(SITE_GROUPS, () => false);
    expect(emptyPool).toEqual([]);
    expect(new RandomSiteDeck(emptyPool).nextEntryId()).toBeNull();
  });
});
