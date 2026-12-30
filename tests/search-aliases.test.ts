import { describe, expect, test } from "bun:test";
import { searchAtlas } from "@/components/SiteSearch";
import { cities } from "@/data/cities";
import { expandSearchQuery, normalizeSearchText } from "@/lib/search-aliases";
import type { CatalogueEntry } from "@/lib/catalogue";
import catalogue from "@/data/catalogue.json";

const sites = (catalogue as unknown as { sites: CatalogueEntry[] }).sites;

function ids(query: string, limit = 6): string[] {
  return searchAtlas(query, sites, cities, limit).map((result) =>
    result.kind === "site" ? result.site.id : `city:${result.city.name}`,
  );
}

describe("search spellings", () => {
  test("strips diacritics and case", () => {
    expect(normalizeSearchText("Sāñcī")).toBe("sanci");
    expect(normalizeSearchText("  Daśapura ")).toBe("dasapura");
  });

  test("expands a known spelling to its equivalents", () => {
    expect(expandSearchQuery("mandsaur")).toContain("dashapura");
    expect(expandSearchQuery("candragupta")).toContain("chandragupta");
    expect(expandSearchQuery("zzz")).toEqual(["zzz"]);
  });

  test("ancient, modern and scholarly names of Dashapura find the same entries", () => {
    const expected = ids("Dashapura");
    expect(expected).toContain("city:Daśapura");
    expect(expected).toContain("120");
    for (const query of ["Daśapura", "Dasapura", "Mandsaur"]) expect(ids(query)).toEqual(expected);
  });

  test("Prayaga, Allahabad and Prayagraj find the pillar and the city", () => {
    for (const query of ["Prayāga", "Allahabad", "Prayagraj"]) {
      const found = ids(query);
      expect(found).toContain("city:Prayāga");
      expect(found).toContain("130");
    }
  });

  test("Candragupta is read as Chandragupta", () => {
    expect(ids("Candragupta")).toEqual(ids("Chandragupta"));
    expect(ids("Candragupta").length).toBeGreaterThan(0);
  });

  test("Sanchi is found in English and in Hindi", () => {
    for (const query of ["Sanchi", "साँची", "सांची"]) expect(ids(query)[0]).toBe("001");
  });

  test("inscriptions are found by number and by their own words", () => {
    expect(ids("022")[0]).toBe("022");
    expect(ids("050")[0]).toBe("050");
    expect(ids("130")[0]).toBe("130");
    expect(ids("Virasena")).toContain("023");
    expect(ids("Harishena")).toContain("130");
  });

  test("Amreli (Gohilwad Timbo) and contemporary southern capitals are searchable", () => {
    expect(ids("Amreli")).toContain("155");
    expect(ids("Gohilwad Timbo")).toContain("155");
    expect(ids("Banavasi")).toContain("city:Banavāsī");
    expect(ids("Talakad")).toContain("city:Talakāḍu");
    expect(ids("Peshawar")).toContain("city:Puruṣapura");
  });
});
