# Data pipeline and licensing

Research on how to enrich, license and validate the catalogue's data. All queries below were run on 29 Nov 2026. The full Wikidata match table (all 129 entries) and image licence table (all 113 images) are at the end of this file.

## Summary

- **Wikidata.** 98 of 129 entries (76%) match some Wikidata item.
  - Only 54 (42%) match an item for that exact monument. 35 match only the wider site, 5 only the inscription and 4 only the settlement. 31 match nothing.
  - Useful properties: P625 coordinates, P18 image, P373 Commons category, P1435 heritage designation, P1371 ASI ID. P571, P140 and P1343 are nearly empty. There is no Siddham property.
  - P1371 is messy: several items carry two ASI IDs.
  - **Never take coordinates from Wikidata.** Use it only as a cross-check. Gokul Medh's item is 43.9 km off, and most other differences are Wikidata points rounded to the arc-minute.
- **Commons.** All 100 Commons files were checked through the API, and every licence matches the catalogue.
  - Two credits are wrong: 059 and 069 say "Wikimedia Commons contributor", but the uploader is **Bpilgrim** (✔︎ re-checked).
  - 9 Zenodo images are CC BY 4.0, verified.
  - **101 Paithan is CC BY-NC-ND 4.0 (confirmed via Crossref): exclude it.**
  - **17 entries lack a freely licensed image.**
- **CC BY-SA images don't turn the site BY-SA.** CC: adding licensed material to a collection "does not change the license applicable to the original material". Resizing and re-encoding are "technical modifications" that "never produce Adapted Material". Note crops.
- **The images in the .docx are too small to ship.** There are 113 JPEGs (9.9 MB), and 96 of them are only 500 px wide. Re-fetch from Commons at 1280 px and convert to AVIF/WebP at build time. Total is about 19 MB committed, which is fine next to the 40 MB of terrain tiles.
- **ASI.** The official list (`CPM_List.pdf`, April 2025, 3,698 monuments) has **no IDs and no coordinates**. The N-MP-… IDs exist only through Wikipedia lists and Wikidata P1371 (7,764 items, 4,499 with coordinates, CC0).
- **Siddham** has no API.
  - Zenodo holds the EpiDoc texts (record 2574901, **CC BY-SA 4.0**, ✔︎ re-checked) and a Gupta index (record 5783833, CC BY 4.0, 77 records, no coordinates).
  - Coordinates appear only on the HTML object pages.
- **Gupta borders.** historical-basemaps is GPL-3.0, has the roughest precision class and is wrong for this period. Schwartzberg/DSAL is all rights reserved.
- **Map policy.** India's 2021 geospatial guidelines (clause xiii) require political maps of India to follow Survey of India maps or boundary data, with compliance by self-certification. The repo already does this.
- **Fonts.** Both fonts cover IAST, except that Anek Latin lacks ṝ/Ṝ (and both lack Ḹ). Tiro covers Devanagari. Add the `latin-ext` subset so the diacritics preload.

## 1. Wikidata

**Geographic candidates.** One SPARQL query per batch of 12 entries, within a 3 km radius, returned 2,601 candidates:

```sparql
SELECT ?num ?item ?itemLabel ?itemDescription ?dist (GROUP_CONCAT(DISTINCT ?p31l;separator="; ") AS ?types) WHERE {
  VALUES (?num ?center) { ("001" "Point(77.73965 23.47944)"^^geo:wktLiteral) }
  SERVICE wikibase:around { ?item wdt:P625 ?coord. bd:serviceParam wikibase:center ?center; wikibase:radius "3"; wikibase:distance ?dist. }
  OPTIONAL { ?item wdt:P31 ?p31. ?p31 rdfs:label ?p31l. FILTER(LANG(?p31l)="en") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} GROUP BY ?num ?item ?itemLabel ?itemDescription ?dist
```

```sh
curl -A '<descriptive UA>' -H 'Accept: application/sparql-results+json' \
  --data-urlencode query@q.rq https://query.wikidata.org/sparql
```

**Choosing among candidates.** Candidates were ranked by title-token overlap minus distance, with a penalty for village, bank and fuel-station items. A person still has to pick, because ASI-imported labels are generic ("Ruined temple near the sources of the Kiyan river", "Two Temples of Gupta period").

**Name search for misses.** Use `wbsearchentities`, for example `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=Dhamek%20Stupa&language=en&type=item&limit=6&format=json`. It matches label prefixes, so spelling matters: "Parsurameswar" finds Q7140073, while "Parasurameswara" finds a temple at Gudimallam. Fetch claims with `wbgetentities`.

**Rate limits.** Wikimedia returned HTTP 429 with `retry-after: 14` from a shared IP. Scripts need backoff and a descriptive User-Agent.

**Items that don't exist.** There are no separate Wikidata items for Ajanta Cave 19 or Cave 26, Sanchi Temple 17, or Udayagiri Caves 5, 6, 7 and 20. Udayagiri Cave 1 does exist (Q116052628).

**Duplicates.** Nachna has two "Parvati temple" items 30 m apart (Q98212503, Q106512884).

**Discrepancies over 1 km:**

| Entry | Δ km | Cause and action |
|---|---|---|
| **077 Gokul Medh** | **43.9** | The Wikidata coordinate (24.5609, 89.201) is wrong. Keep the catalogue's; fix Wikidata upstream |
| 117 Bharateshvara | 2.99 | Wikidata at arc-minute precision. Keep the catalogue's |
| 065 Son Bhandar | 2.89 | Wikidata rounded to 0.01°. Keep the catalogue's |
| 040 Ajaigarh | 1.74 | Here the catalogue is the rounded one. Consider the ASI item's point after checking imagery |
| 011 Pawaya | 1.64 | Site-level item. Keep the catalogue's |
| 118 Parashurameshvara | 1.53 | Wikidata at arc-minute precision. Keep the catalogue's |
| 120, 121 Mandsaur | 1.5 / 1.2 | Settlement-level item; expected |
| 032 Eran Goparaja pillar | 1.32 | Site-level item; expected |

098 Sirpur (0.90 km) looks swapped on Wikidata: the group item has the temple's coordinate, and the temple item has a point 0.9 km away.

## 2. Commons licences

The API call used:

```
https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1
  &titles=File:A|File:B|… (up to 50)
  &prop=imageinfo|categories&iiprop=extmetadata|size|mime|url
  &iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist|Credit|AttributionRequired|Attribution|UsageTerms|Restrictions|NonFree
```

- All 100 files resolved, and every licence matches the catalogue.
- 66 files require attribution; 34 are public domain or CC0.
- No file has a `Restrictions` value.

**Licence mix across the 113 images:**

| Licence | Images |
|---|---|
| BY-SA 4.0 | 28 |
| Public domain | 20 |
| BY-SA 3.0 | 18 |
| CC0 | 16 |
| BY 4.0 | 14 (9 on Zenodo) |
| BY 2.0 | 6 |
| BY-SA 2.5 | 3 |
| BY 3.0 | 3 |
| BY-SA 2.0 | 2 |
| GODL-India | 1 (086) |
| PD-India government | 1 (075) |
| **BY-NC-ND 4.0** | **1 (101)** |

**Images not on Commons:**
- **Zenodo, CC BY 4.0.** Entries 033, 048, 092, 120–124 and 129, verified through `https://zenodo.org/api/records/{id}` → `metadata.license.id`. The source files are 50–80 MB PNG or TIFF.
- **101 Paithan.** `https://api.crossref.org/works/10.1515/9783110653540` reports CC BY-NC-ND 4.0, so it is not free. Resizing or cropping would be hard to do without adapting it. **Exclude it.**
- **046 Nagari** (ASI 1920), **054 Garhwa** (Beglar, about 1875) and **075 Baigram** (ASI 1934–35) are public domain by age.

**Entries with no free image (17):** 009, 039, 040, 041, 044, 045, 049, 061, 063, 071, 090, 101, 109, 110, 113, 114, 116. Wikidata P18 could fill 040. Site-level Commons categories could help 061 and 063.

**How to show attribution.** CC 4.0 asks for TASL: title, author, source link and licence link, plus any change ("cropped"). It may be done "in any reasonable manner based on the medium, means, and context".
- Give a short credit in each card caption (author · source · licence), as the catalogue does.
- Generate a full `/credits` page from the data.
- Build credits from Commons `Artist` + `LicenseShortName` + `LicenseUrl` + the file page URL, never by hand. Cache them, and check the cache against Commons before each build.
- Credit public domain and CC0 images as a courtesy. GODL-India requires attribution.

**Why BY-SA doesn't spread to the site:**
- CC FAQ on collections: "You may choose a license for the collection, however this does not change the license applicable to the original material."
- BY-SA 4.0 §2(a)(4): technical modifications "never produce Adapted Material".
- ShareAlike (§3(b)) applies only to Adapted Material.

So resized BY-SA photos stay BY-SA individually, and the site's text and code keep their own licence. A heavy crop may itself be an adaptation; the cropped image stays BY-SA but still doesn't touch the site.

## 3. Images: pipeline and budget

- **What's in the .docx:** 113 baseline JPEGs, 9.9 MB total.
  - Widths are mostly 500 px (96), 800 px (8), and a few between 328 and 900 px.
  - Median file size is 73 KB.
  - They are re-encoded copies: never ship them.
- **Commons thumbnails:** `Special:FilePath/<File>?width=N` redirects to standard sizes (640 and 800 are both served as 960). Commons renders TIFFs as JPEG thumbnails, which handles the 72 MB TIFF for entry 105.

**Benchmark** (sharp 0.35.5, already in node_modules):

| Width | AVIF (q50) | WebP (q72) | mozjpeg (q78) |
|---|---|---|---|
| 960 px | 47–57 KB | 67–92 KB | 87–103 KB |
| 480 px | 14–15 KB | 20–23 KB | 25 KB |

**Pipeline:**
- A `bun run fetch:images` script fetches 1280 px versions through the API (`iiurlwidth=1280`).
  - It sends a descriptive User-Agent, backs off on 429, and caches in `.cache/images`.
  - It downloads Zenodo originals and downsamples them locally.
- It writes AVIF and WebP at 480 and 960 px to `public/images/v1/…`.
- Serve them with an immutable cache header, following the terrain pattern already in `next.config.ts`. Use `<picture>` or unoptimised images to avoid Vercel's image-optimisation charges.
- Total is about 19 MB committed (about 8 MB for AVIF alone). **Never hotlink Wikimedia in production.**

## 4. ASI and government data

- `https://asi.nic.in/pdf/CPM_List.pdf` returned 200: 3.3 MB, 142 pages, created 2025-04-08, 3,698 monuments.
  - Its columns are serial number per circle, name, locality and district.
  - **It has no N-XX IDs and no coordinates.**
- N-XX IDs come from Wikipedia's "List of Monuments of National Importance in …" pages (CC BY-SA text) and from Wikidata P1371 (CC0).
- data.gov.in has only state-wise counts (GODL-India).
- `nma.gov.in` failed TLS from this environment. `asi.nic.in`'s home page reset the connection, but the PDF downloaded.
- **Recommendation:** store `asiId` as an optional field, sourced to Wikidata P1371 and labelled unofficial. Also store the ASI PDF's serial number for traceability.

## 5. Siddham and Beyond Boundaries

- siddham.network runs on WordPress. Its REST API exposes only posts and pages; there are no inscription routes.
- Object pages (e.g. `https://siddham.network/object/ob00002/`) show the find-spot, coordinates, the Survey of India sheet, the curator and the ERC grant (609823 "Beyond Boundaries").
- Zenodo community `siddham` has 433 records. None carry `metadata.locations`.
  - **EpiDoc archive** (record 2574901, CC BY-SA 4.0): 427 TEI files.
  - **"INDEX: Gupta dynasty inscriptions"** (record 5783833, CC BY 4.0): IN and OB numbers and descriptions; no coordinates.
- **Recommendation:**
  - Store `siddham: { in: "IN00002", ob: "OB00002" }` on each record, joined manually through the index, and link out.
  - If you use the object-page coordinates, scrape them once, cite them, and credit Balogh and the ERC project. The gap analysis's [`siddham-vs-catalogue.tsv`](siddham-vs-catalogue.tsv) is that scrape.
  - Don't ingest translations wholesale: they are BY-SA, and quotations need attribution.

## 6. Historical boundaries

aourednik/historical-basemaps (downloaded through raw.githubusercontent.com):
- Licence: **GPL-3.0**. Snapshots every 100 years. The "Gupta Empire" polygon has `BORDERPRECISION` 1 (approximate).
- Point-in-polygon tests:
  - Year 300 already shows a Gupta polygon from Bengal to Punjab, though the dynasty's era starts about 319.
  - Year 400 includes Mansar and Ajanta (Vakataka territory) and Sialkot.
  - Year 500 still includes Sialkot, Mandsaur and Bengal.
- Not usable beyond decoration, and serving it would make that GeoJSON GPL.

Schwartzberg on DSAL: "No part of this atlas may be … reproduced … without the prior written permission of Joseph E. Schwartzberg". Cite it and use it as a guide; don't trace it.

**Honest depiction:**
- No hard polygon.
- The core layer is the dated evidence points (inscriptions with Gupta regnal dates, coin hoards, monuments) with a time slider by reign.
- Optionally, add hand-drawn, blurred "direct rule" and "tributary or allied" zones per reign, authored in the repo with a source note, labelled "approximate" and styled as a gradient.

## 7. Map policy

- **DST Guidelines on Geospatial Data, 15 Feb 2021** (Survey of India copy, downloaded and parsed):
  - Clause xiii: "For political Maps of India of any scale including national, state and other boundaries, SoI published maps or SoI digital boundary data are the standard to be used… Others may publish such maps that adhere to these standards."
  - Compliance is by self-certification.
  - Clause xv: violations are "dealt with under the applicable laws".
- The Criminal Law Amendment Act 1961, s.2 is cited by third parties and **not verified at source**.
- The repo's DataMeet outline, checked against Survey of India's 2026 political map, is the compliant approach. Keep it, and consider a footer line such as "External boundaries of India as per Survey of India".
- Sites in Pakistan (100), Bangladesh (075–078, 129) and Nepal (081) are plain points. None lies in a disputed area.
- Expect complaints from Pakistani or Nepali users about India's boundary depiction. A note that "administrative boundaries are of the present day" helps, and Gupta mode hides modern borders by default anyway.

## 8. Fonts

`app/layout.tsx` loads Tiro Devanagari Sanskrit (subsets devanagari and latin) and Anek Latin (latin only, variable width). Their cmap tables, parsed from the Google Fonts TTFs:

| Font | IAST | Devanagari |
|---|---|---|
| Anek Latin | All except ṝ/Ṝ (U+1E5C/1E5D) and Ḹ | none |
| Tiro Devanagari Sanskrit | All except Ḹ | 108 of 128 block code points, plus Vedic extensions |

IAST letters with dots below (U+1E00–1EFF) and the macron vowels (U+0100–017F) are in the `latin-ext` subset. Per the bundled Next font docs, `subsets` only controls preloading, so add `"latin-ext"` to both fonts. Keep Devanagari names in DOM labels, not MapLibre symbol layers, so the browser shapes conjuncts correctly.

## 9. Pipeline recommendations for this repo

**Scripts (bun):**
- `enrich:wikidata` refreshes QID-derived fields into a generated cache file, never the source file, and reports coordinates more than 1 km apart.
- `check:licences` re-queries Commons extmetadata and the Zenodo licence. It fails on NC or ND, on a licence mismatch, or when the artist differs from the credit.
- `fetch:images` (section 3).
- `build:credits` generates the credits page.

**Tests, next to the existing ones:**
- Each point lies inside its stated state, or its country polygon outside India. Within a few km of an international border, also check against OSM: the generalised polygons misplace Baigram (075).
- `num` and `id` are unique, and every source key exists in the bibliography.
- Every image has a licence in the allowlist (CC0, PD, BY, BY-SA, GODL), an author and a source URL, and both widths exist.
- Only flagged co-located groups may share coordinates.
- `dating.fromCE ≤ toCE`.
- The cached Wikidata distance is at most 1 km, or the record has an explicit override reason.

**Data fixes:**
- Credit 059 and 069 to "Bpilgrim".
- Drop 101's image.
- Review 040's coordinate.
- Optionally fix Gokul Medh on Wikidata.

**Sources:**
- [DST Guidelines on Geospatial Data 2021 (Survey of India copy)](https://surveyofindia.gov.in/documents/uploads/document-49301-New%20Guidelines%20on%20Geospatial%20Data.pdf)
- [CC FAQ](https://creativecommons.org/faq/)
- [CC BY-SA 4.0 legal code](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en)
- [ASI CPM list](https://asi.nic.in/pdf/CPM_List.pdf)
- [Siddham](https://siddham.network/)
- [Zenodo 5783833](https://zenodo.org/records/5783833)
- [Zenodo 2574901](https://zenodo.org/records/2574901)
- [historical-basemaps](https://github.com/aourednik/historical-basemaps)
- [DSAL Schwartzberg](https://dsal.uchicago.edu/reference/schwartzberg/)
- [Trilegal note on the 2021 guidelines](https://trilegal.com/wp-content/uploads/2021/11/Geospatial-Data-Guidelines-2021.pdf)

---

## Appendix: full tables

| # | Entry | Match level | QID | Wikidata label | Wikidata coord | Δ km | P18 image | Commons category (P373) | ASI ID (P1371) | Heritage (P1435) |
|---|---|---|---|---|---|---|---|---|---|---|
| 001 | Sanchi Temple 17 | site | Q181123 | Sanchi | 23.47944, 77.73972 | 0.01 | yes | Buddhist monuments at Sanchi | N-MP-220 | WHS, MNI |
| 002 | Udayagiri Cave 1 | exact | Q116052628 | Udayagiri Caves, Madhya Pradesh, Cave 1 | 23.53258, 77.77072 | 0.45 | yes | Udayagiri Caves, Madhya Pradesh, Cave 1 | – | – |
| 003 | Nachna Parvati temple | check | Q98212503 | Parvati temple | 24.39938, 80.44722 | 0.02 | yes | Parvati temple, Nachna | N-MP-216 | MNI |
| 004 | Bhitargaon brick temple | exact | Q97705494 | Bhitargaon Temple | 26.2098, 80.27554 | 0.03 | yes | Bhitargaon Temple | N-UP-L153 | MNI |
| 005 | Deogarh Dashavatara temple | exact | Q1171865 | Dashavatara Temple, Deogarh | 24.52694, 78.24 | 0.04 | yes | Deogarh | N-UP-L206 | MNI |
| 006 | Tigawa Kankali Devi temple | exact | Q7801329 | Tigawa Temple | 23.69069, 80.06656 | 0.08 | yes | Tigawa Temple | – | – |
| 007 | Bhumara Shiva temple | exact | Q855064 | Shiva temple, Bhumara | 24.4285, 80.64116 | 0.04 | yes | Bhumara Temple | – | – |
| 008 | Sakor Shiva temple | exact | Q116733805 | Shiva Temple, Sakor | 24.21139, 79.71631 | 0.0 | yes | Shiva Temple, Sakor | – | – |
| 009 | Marha Deori Vamana temple | exact | Q97945936 | Ruined temple near the sources of the Kiyan river | 23.93306, 80.25361 | 0.01 | no | – | N-MP-163 | MNI |
| 010 | Darra Bhim ki Chauri | check | Q97459464 | Temple, Fort wall and Statues | 24.81561, 75.98665 | 0.12 | yes | Dara Mukundra Temple | N-RJ-96 | MNI |
| 011 | Pawaya terraced temple of Padmavati | site | Q116151374 | Pawaya, Madhya Pradesh | 25.77083, 78.24917 | 1.64 **(>1 km)** | yes | Pawaya, Madhya Pradesh | – | – |
| 012 | Nandangarh terraced stupa | exact | Q18916177 | Nandangarh Stupa and Rampart | 26.98666, 84.39423 | 0.03 | no | – | N-BR-9 | MNI |
| 013 | Ahichhatra terraced Shiva temple ACI | site | Q2827417 | Ahichatra | 28.371, 79.136 | 0.23 | yes | Ahichchhatra | – | – |
| 014 | Maniyar Math serpent shrine | exact | Q123435754 | Maniyar Math | none | – | yes | Maniyar Math | – | – |
| 015 | Nalanda Temple 3 and its fifth building phase | site | Q216243 | Nalanda Mahavihara | 25.1368, 85.44383 | 0.21 | yes | Nalanda Mahavihara | N-BR-43, N-BR-39 | MNI, WHS |
| 016 | Bodh Gaya Mahabodhi temple | exact | Q4513 | Mahabodhi Temple | 24.696, 84.99136 | 0.02 | yes | Mahabodhi Temple | – | WHS |
| 017 | Nalanda stone Temple 2 | site | Q216243 | Nalanda Mahavihara | 25.1368, 85.44383 | 0.04 | yes | Nalanda Mahavihara | N-BR-43, N-BR-39 | MNI, WHS |
| 018 | Aphsad terraced Vishnu temple | related-inscription | Q111953202 | Aphsad inscription of Ādityasena | none | – | no | – | – | – |
| 019 | Mundeshwari temple | exact | Q6935790 | Mundeshwari Temple | 24.9834, 83.56469 | 0.01 | yes | Mundeshwari Temple | N-BR-62, N-BR-31 | MNI |
| 020 | Bhitari temple ruins and Skandagupta’s pillar | related-inscription | Q48724528 | Bhitari pillar inscription of Skandagupta | 25.56665, 83.28894 | 0.05 | no | Bhitari pillar | N-UP-P34 | MNI |
| 021 | Udayagiri Cave 5 and the Varaha relief | site | Q4250472 | Udayagiri Caves, Vidisha MP | 23.53872, 77.77212 | 0.26 | yes | Udayagiri Caves, Madhya Pradesh | N-MP-286 | MNI |
| 022 | Udayagiri Cave 6 and the Sanakanika dedication | site | Q4250472 | Udayagiri Caves, Vidisha MP | 23.53872, 77.77212 | 0.26 | yes | Udayagiri Caves, Madhya Pradesh | N-MP-286 | MNI |
| 023 | Udayagiri Shaiva cave of Virasena | site | Q4250472 | Udayagiri Caves, Vidisha MP | 23.53872, 77.77212 | 0.26 | yes | Udayagiri Caves, Madhya Pradesh | N-MP-286 | MNI |
| 024 | Udayagiri remaining Hindu excavations and summit remains | site | Q4250472 | Udayagiri Caves, Vidisha MP | 23.53872, 77.77212 | 0.26 | yes | Udayagiri Caves, Madhya Pradesh | N-MP-286 | MNI |
| 025 | Udayagiri Jain Cave 20 | site | Q4250472 | Udayagiri Caves, Vidisha MP | 23.53872, 77.77212 | 0.26 | yes | Udayagiri Caves, Madhya Pradesh | N-MP-286 | MNI |
| 026 | Sanchi pillars 26, 34 and 35 | site | Q181123 | Sanchi | 23.47944, 77.73972 | 0.01 | yes | Buddhist monuments at Sanchi | N-MP-220 | WHS, MNI |
| 027 | Sanchi image shrines, minor stupas and temple phases | site | Q181123 | Sanchi | 23.47944, 77.73972 | 0.01 | yes | Buddhist monuments at Sanchi | N-MP-220 | WHS, MNI |
| 028 | Sanchi monasteries and the early eastern shrine | site | Q181123 | Sanchi | 23.47944, 77.73972 | 0.01 | yes | Buddhist monuments at Sanchi | N-MP-220 | WHS, MNI |
| 029 | Eran Vishnu and Narasimha shrine remains | site | Q1347967 | Eran | 24.09152, 78.16487 | 0.84 | yes | Eran | N-MP-236 | MNI |
| 030 | Eran standard of Janardana | site | Q1347967 | Eran | 24.09152, 78.16487 | 0.84 | yes | Eran | N-MP-236 | MNI |
| 031 | Eran Varaha sanctuary and inscribed boar | site | Q1347967 | Eran | 24.09152, 78.16487 | 0.84 | yes | Eran | N-MP-236 | MNI |
| 032 | Eran memorial pillar of Goparaja | site | Q1347967 | Eran | 24.09152, 78.16487 | 1.32 **(>1 km)** | yes | Eran | N-MP-236 | MNI |
| 033 | Behti Math temple | exact | Q142201257 | Behati Math | 24.61056, 78.20139 | 0.02 | no | – | S-MP-396 | State prot. |
| 034 | Khoh Shaiva temple fragments | none found | – | – | – | – | – | – | – | – |
| 035 | Dithwara brick temple | exact | Q115671777 | Dithwara Brick Temple | 23.93956, 80.46472 | 0.03 | yes | Dithwara Brick Temple | – | – |
| 036 | Bagh Buddhist cave monasteries | exact | Q3632765 | Bagh Caves | 22.32268, 74.80621 | 0.83 | yes | Buddhist Caves No.1 to 7 in Bagh | N-MP-119 | MNI |
| 037 | Dhamnar Buddhist caves | exact | Q16924509 | Dhamnar Caves | 24.19306, 75.49806 | 0.0 | yes | Dhamnar Buddhist caves, Chandwasa | – | – |
| 038 | Sondani victory pillars of Yashodharman | exact | Q116036222 | Sondani victory pillars | 24.04129, 75.09254 | 0.08 | yes | Sondani victory pillars | – | – |
| 039 | Bhumara boundary pillar of Hastin and Sharvanatha | none found | – | – | – | – | – | – | – | – |
| 040 | Ajaigarh pair of temples traditionally ascribed to the Guptas | exact | Q97945969 | Two Temples of Gupta period | 24.88596, 80.26772 | 1.74 **(>1 km)** | yes | Two Temples of Gupta period | N-MP-215 | MNI |
| 041 | Kunda flat-roofed shrine near Tigawa | none found | – | – | – | – | – | – | – | – |
| 042 | Bayana sacrificial pillar of Vishnuvardhana | site | Q4907148 | Bijai Garh | 26.88447, 77.2449 | 0.53 | yes | Bijai Garh | N-RJ-120 | MNI |
| 043 | Charchoma Shiva temple | exact | Q97459462 | Siva Temple and two unpublished Gupta Inscriptions | 25.09436, 76.12327 | 0.0 | yes | Siva Temple Charchoma | N-RJ-95 | MNI |
| 044 | Khanderia Shiva temple foundations | none found | – | – | – | – | – | – | – | – |
| 045 | Rangpur carved architectural block | none found | – | – | – | – | – | – | – | – |
| 046 | Nagari Mahadeva temple and sculptured gateway | none found | – | – | – | – | – | – | – | – |
| 047 | Kolvi Buddhist caves and rock-cut stupas | exact | Q16924791 | Kolvi Caves | 24.01126, 75.84741 | 0.09 | yes | Kolvi caves | N-RJ-70 | MNI |
| 048 | Bihar Kotra Buddhist rock shelters and dedication | none found | – | – | – | – | – | – | – | – |
| 049 | Supia family memorial pillar | none found | – | – | – | – | – | – | – | – |
| 050 | Mehrauli iron pillar of Chandra | exact | Q543419 | iron pillar of Delhi | 28.52466, 77.18507 | 0.0 | yes | Iron pillar | N-DL-161, N-DL-114 | MNI, WHS |
| 051 | Mathura inscribed Shaiva pillar | none found | – | – | – | – | – | – | – | – |
| 052 | Bilsar Mahasena temple gateway, pillars and steps | none found | – | – | – | – | – | – | – | – |
| 053 | Kahaon Jain pillar of Madra | exact | Q112968531 | Kahaum pillar | 26.26957, 83.85402 | 0.91 | yes | Kahaum pillar | – | – |
| 054 | Garhwa carved temple members and charitable foundation | related-inscription | Q48731721 | Gadhwa Stone Inscriptions | 25.2262, 81.586 | 0.02 | yes | – | – | – |
| 055 | Sarnath Dhamekh stupa | exact | Q1985137 | Dhamek Stupa | 25.3808, 83.0245 | 0.0 | yes | Dhamek Stupa | N-UP-S129 | MNI |
| 056 | Sarnath Dharmarajika stupa | site | Q324394 | Sarnath | 25.38111, 83.02139 | 0.13 | yes | Sarnath | – | Tentative WHS, WHS |
| 057 | Sarnath main shrine and Monastery V | site | Q324394 | Sarnath | 25.38111, 83.02139 | 0.51 | yes | Sarnath | – | Tentative WHS, WHS |
| 058 | Chaukhandi terraced stupa | exact | Q1131206 | Chaukhandi Stupa | 25.3741, 83.02366 | 0.0 | yes | Chaukhandi Stupa | N-UP-S127 | MNI |
| 059 | Kushinagar Nirvana shrine and main stupa | exact | Q24908179 | Parinirvana Stupa | 26.741, 83.888 | 0.0 | yes | Parinirvana Stupa | N-UP-S96 | MNI |
| 060 | Kaushambi Ghoshitarama monastery | exact | Q129706353 | Ghoshitaram Monastery, Kaushambi | 25.33995, 81.39184 | 0.19 | no | – | – | – |
| 061 | Shravasti twin brick shrines at Maheth | site | Q2594448 | Shravasti | 27.51707, 82.05062 | 0.33 | yes | Shravasti | – | – |
| 062 | Bhita excavated urban buildings | none found | – | – | – | – | – | – | – | – |
| 063 | Ahichhatra second terraced brick monument, ACII | site | Q2827417 | Ahichatra | 28.371, 79.136 | 0.23 | yes | Ahichchhatra | – | – |
| 064 | Bihar Sharif inscribed pillar | none found | – | – | – | – | – | – | – | – |
| 065 | Rajgir Son Bhandar Jain caves | exact | Q55332405 | Son Bhandar Caves | 25.03, 85.42 | 2.89 **(>1 km)** | no | Sonebhandar cave | – | – |
| 066 | Kumrahar Arogya Vihara | site | Q12031901 | Kumhrar | 25.59889, 85.18472 | 0.0 | yes | Kumrahar | – | – |
| 067 | Kolhua stupa encasements and Kutagarashala | site | Q19323579 | Vaishali Pillar | 26.014, 85.10901 | 0.0 | yes | Ashoka pillar, Vaishali | N-BR-39, N-BR-34 | MNI |
| 068 | Kolhua swastika-plan monastery | site | Q19323579 | Vaishali Pillar | 26.014, 85.10901 | 0.0 | yes | Ashoka pillar, Vaishali | N-BR-39, N-BR-34 | MNI |
| 069 | Kesariya terraced Buddhist stupa | exact | Q30587895 | Kesaria stupa | 26.33418, 84.85482 | 0.01 | yes | Kesariya Stupa | N-BR-14, N-BR-9 | MNI |
| 070 | Bakraur Sujata stupa | exact | Q19284999 | Sujata Garh | 24.69791, 85.00332 | 0.12 | yes | Sujata Stupa | N-BR-29, N-BR-10 | MNI |
| 071 | Telhara monastic remains | exact | Q109927911 | Telhara monastery | 25.22633, 85.18159 | 0.44 | no | – | – | – |
| 072 | Moghalmari monastery, early stucco phase | exact | Q15254150 | Moghalmari | 21.9925, 87.29639 | 0.0 | yes | Moghalmari | – | – |
| 073 | Bangarh fortification and gateway phase | site | Q5267600 | Bangarh | 25.41332, 88.53032 | 0.09 | yes | Bangarh | N-WB-62 | MNI |
| 074 | Chandraketugarh temple at Khana Mihirer Dhipi | check | Q55693079 | Baraha Mihirer Dhipi | 22.6975, 88.68846 | 0.03 | yes | Baraha Mihirer Dhipi | N-WB-2 | MNI |
| 075 | Baigram temple of Govindasvamin | none found | – | – | – | – | – | – | – | – |
| 076 | Mahasthan Govinda Bhita temple platforms | exact | Q25588445 | Govinda Bhita | 24.96281, 89.34569 | 0.15 | yes | Govinda Bhita | – | – |
| 077 | Gokul Medh terraced shrine | exact | Q25588540 | Gokul Medh | 24.5609, 89.201 | 43.92 **(>1 km)** | yes | Gokul Medh | – | – |
| 078 | Bharat Bhayna terraced brick shrine | none found | – | – | – | – | – | – | – | – |
| 079 | Lalitagiri apsidal chaitya and Monastery 3 | site | Q3445538 | Lalitgiri | 20.5894, 86.2506 | 0.0 | yes | Lalitgiri | N-OR-10, N-OR-14 | MNI |
| 080 | Da Parbatia stone temple doorway | exact | Q5207282 | Da Parbatia | 26.6313, 92.75755 | 0.01 | yes | Da Parbatia | N-AS-50, N-AS-52 | MNI |
| 081 | Changu Narayan pillar of Manadeva | site | Q1062150 | Changu Narayan Temple | 27.71639, 85.42778 | 0.02 | yes | Changu Narayan | – | part of WHS |
| 082 | Basarh excavated administrative buildings and fort phases | exact | Q19343066 | Raja Vishal ka Garh | 25.98713, 85.12693 | 0.85 | yes | Raja Vishal Ka Garh, Vaishali | N-BR-69, N-BR-63 | MNI |
| 083 | Govishana temple platform at Bhim Gaja | none found | – | – | – | – | – | – | – | – |
| 084 | Lakhamandal early flat-roofed shrine | exact | Q12451198 | Lakhamandal temple, ruins and images | 30.73144, 78.06756 | 0.03 | yes | Lakhamandal | N-UT-36 | MNI |
| 085 | Koteshwar excavated brick temple remains | none found | – | – | – | – | – | – | – | – |
| 086 | Devni Mori stupa and monastery | none found | – | – | – | – | – | – | – | – |
| 087 | Khambhalida Buddhist cave group | exact | Q16924784 | Khambhalida Caves | 21.77528, 70.70778 | 0.0 | yes | Rajkot caves | S-GJ-296 | State prot. |
| 088 | Gop temple at Zinavari | exact | Q26708817 | Gop Temple | 22.02861, 69.92889 | 0.0 | yes | Gop temple | N-GJ-133 | MNI |
| 089 | Ramtek hill temples of Narasimha, Varaha and Trivikrama | site | Q97148069 | Ramtek hill ruins and archaeological site | 21.39899, 79.33612 | 0.33 | yes | Ruins of old shrines, Ramtek | N-MH-N83, N-MH-N84 | MNI |
| 090 | Mandhal temples at Bomgi Hudki | none found | – | – | – | – | – | – | – | – |
| 091 | Mansar palace or royal residence MNS II | none found | – | – | – | – | – | – | – | – |
| 092 | Mansar sanctuary on Hidimba Tekdi MNS III | none found | – | – | – | – | – | – | – | – |
| 093 | Ajanta monasteries of the Vakataka campaign | site | Q184427 | Ajanta Caves | 20.55342, 75.70047 | 0.02 | yes | Ajanta Caves | N-MH-A30 | WHS, MNI |
| 094 | Ajanta chaitya Cave 19 | site | Q184427 | Ajanta Caves | 20.55342, 75.70047 | 0.02 | yes | Ajanta Caves | N-MH-A30 | WHS, MNI |
| 095 | Ajanta chaitya Cave 26 and its dependencies | site | Q184427 | Ajanta Caves | 20.55342, 75.70047 | 0.02 | yes | Ajanta Caves | N-MH-A30 | WHS, MNI |
| 096 | Ghatotkacha Buddhist vihara | exact | Q15040924 | Ghatotkacha Cave | 20.55262, 75.58498 | 0.0 | yes | Ghatotkacha cave | S-MH-15 | State prot. |
| 097 | Tala Devrani and Jethani temples | exact | Q115493924 | Devrani Jethani temples and ruins, Tala | 21.90681, 82.02633 | 0.05 | yes | Devrani Jethani temples and ruins, Tala | – | – |
| 098 | Sirpur Lakshmana temple | exact | Q19833055 | Laxman Temple, Sirpur | 21.35316, 82.18674 | 0.9 | yes | Laxman Temple, Sirpur | N-CT-43, N-CT-32 | MNI |
| 099 | Rajim Rajiv Lochan temple | exact | Q19833050 | Rajiv Lochan temple, Rajim | 20.964, 81.8775 | 0.0 | yes | Rajivalochan mandir, Rajim | N-CT-40, N-CT-15 | MNI |
| 100 | Kahu jo Daro Buddhist stupa | exact | Q6347237 | Kahu-Jo-Darro | 25.54565, 69.00864 | 0.09 | no | Buddhist Stupa, Kahujodaro | – | – |
| 101 | Paithan north and south brick temples | settlement | Q2445534 | Paithan | 19.48, 75.38 | 0.0 | no | – | – | – |
| 102 | Aurangabad Cave 3, western group | site | Q4362303 | Sambhajinagar Caves | 19.91694, 75.31194 | 0.01 | yes | Aurangabad Caves | N-MH-A31 | MNI |
| 103 | Elephanta Great Cave, Cave 1 | site | Q649384 | Elephanta Caves | 18.96333, 72.93139 | 0.0 | yes | Elephanta Caves | N-MH-M35, N-MH-M64 | WHS, MNI |
| 104 | Sirpur Anandaprabhu Kutivihara | site | Q41928258 | Sirpur Group of Monuments | 21.34522, 82.18481 | 0.76 | yes | Group of monuments at Sirpur | – | – |
| 105 | Pataini Devi stone shrine | exact | Q113127614 | Pataini temple | 24.43836, 80.77556 | 0.0 | yes | Pataini temple | – | – |
| 106 | Nachna Chaumukhnath, early architectural members | exact | Q115977989 | Chaumukhnath Mahadeva temple, Nachna | 24.39924, 80.4473 | 0.01 | yes | Chaumukhnath Mahadeva temple, Nachna | N-MP-217 | MNI |
| 107 | Ramgarh hill shrines and rock-cut caves | exact | Q115913183 | Ramgarh hill, Vidisha | 23.97717, 78.2227 | 0.0 | yes | Ramgarh hill, Vidisha | – | – |
| 108 | Badoh–Pathari Mothers’ rock sanctuary | exact | Q115868073 | Saptamatrika cave, Badoh Pathari | 23.92528, 78.21169 | 0.02 | yes | Saptamatrika cave, Badoh Pathari | – | – |
| 109 | Chhapara flat-roofed shrines | none found | – | – | – | – | – | – | – | – |
| 110 | Badoh–Pathari freestanding shrine group | none found | – | – | – | – | – | – | – | – |
| 111 | Kundalpur flat-roofed shrines | exact | Q97945641 | Flat roofed temples below the hill | 23.98472, 79.72222 | 0.23 | no | Flat roofed temples below the hill | N-MP-50 | MNI |
| 112 | Mahua Shiva temple, mandapika shrine | exact | Q115934297 | Mahua mandapika temple | 25.03533, 77.95908 | 0.03 | yes | Mahua mandapika temple | – | – |
| 113 | Makanganj pair of stone temples | none found | – | – | – | – | – | – | – | – |
| 114 | Baraho Varaha shrine and early architectural fragments | none found | – | – | – | – | – | – | – | – |
| 115 | Karnasuvarna Raktamrittika monastery | exact | Q117485471 | Raktamrittika Mahavihara | 24.0255, 88.18624 | 0.71 | no | – | – | – |
| 116 | Shankargarh early tower temple | none found | – | – | – | – | – | – | – | – |
| 117 | Bhubaneswar Shatrughneshvara, Bharateshvara and Lakshmaneshvara shrines | partial | Q41946013 | Bharateswar Temple | 20.23333, 85.81667 | 2.99 **(>1 km)** | yes | Bharateswara Temple | – | – |
| 118 | Bhubaneswar Parashurameshvara temple | exact | Q7140073 | Parsurameswara Temple | 20.23333, 85.85 | 1.53 **(>1 km)** | yes | Parsurameswara Temple | N-OR-52, N-OR-61 | MNI |
| 119 | Gangdhar temples of Vishnu and the Mothers, and well | none found | – | – | – | – | – | – | – | – |
| 120 | Dashapura Sun temple of the silk weavers | settlement | Q116046574 | Mandsaur | 24.06881, 75.07692 | 1.52 **(>1 km)** | yes | Mandsaur | – | – |
| 121 | Dashapura Lokottara monastery stupa and public works | settlement | Q116046574 | Mandsaur | 24.06881, 75.07692 | 1.2 **(>1 km)** | yes | Mandsaur | – | – |
| 122 | Chhoti Sadri goddess temple | none found | – | – | – | – | – | – | – | – |
| 123 | Risthal reservoir and Shiva temple of Prakashadharman | related-inscription | Q48724512 | Rishtal inscription | 24.1319, 75.336 | 0.62 | yes | – | – | – |
| 124 | Dashapura memorial well of Nirdosha | settlement | Q116046574 | Mandsaur | 24.06881, 75.07692 | 0.58 | yes | Mandsaur | – | – |
| 125 | Tumbavana temple dedicated by five brothers | none found | – | – | – | – | – | – | – | – |
| 126 | Indrapura Sun temple | none found | – | – | – | – | – | – | – | – |
| 127 | Junagadh Sudarshana dam repairs and Vishnu shrine | related-inscription | Q41381828 | Junagadh rock inscription of Rudradaman | 21.525, 70.47944 | 0.39 | yes | – | – | – |
| 128 | Gwalior hill Sun temple of Matricheta | none found | – | – | – | – | – | – | – | – |
| 129 | Gunaighar Avalokiteshvara monastery | none found | – | – | – | – | – | – | – | – |

LICTABLE
| # | File / source | Doc licence | Verified licence (source) | Artist per source | Doc credit | Attribution required | Original px / MB | Status |
|---|---|---|---|---|---|---|---|---|
| 001 | Sanchi temple 17.jpg | CC BY 2.0 | CC BY 2.0 (Commons API) | Nagarjun Kandukuru | Nagarjun Kandukuru | true | 1727×1080 / 0.7 | OK |
| 002 | 0112621 Cave 1 Suraj Gupha, Udayagiri Caves, Vidhisha distri | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 1280×961 / 2.4 | OK |
| 003 | Nachna 1999 Parvati-Tempel.JPG | Public domain | Public domain (Commons API) | ArnoldBetten | ArnoldBetten | false | 2760×1840 / 1.0 | OK |
| 004 | Gupt kalin mandir bhitargaon (cropped).jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Amarjitchaudhary | Amarjitchaudhary | true | 3104×3231 / 1.0 | OK |
| 005 | Deogarh01.jpg | CC BY-SA 2.0 | CC BY-SA 2.0 (Commons API) | byron aihara | byron aihara | true | 1200×900 / 0.2 | OK |
| 006 | Tigowa 1999 Kankali-Devi-Tempel.jpg | Public domain | Public domain (Commons API) | ArnoldBetten | ArnoldBetten | false | 2760×1840 / 4.0 | OK |
| 007 | 5th century Bhumara Shiva Hindu temple, Madhya Pradesh, 1920 | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | true | 1105×944 / 0.3 | OK |
| 008 | 0010122 Shiva temple, Sakor, Damoh district, Madhya Pradesh  | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 1280×960 / 2.1 | OK |
| 010 | ASI India N-RJ-96, Dara, Bhim Ki Chauri Temple.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Nisingh.8 | Nisingh.8 | true | 500×322 / 0.2 | OK |
| 011 | 300–340 CE Vishnu temple, Padmavati brick temple platform, P | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 1280×960 / 2.2 | OK |
| 012 | Nandan Gadh Stupa Champaran Lauria.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Praanshu | Praanshu | true | 1545×1159 / 0.3 | OK |
| 013 | Ahichchhatra Fort Temple Bareilly.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Suneet87 | Suneet87 | true | 1024×363 / 0.1 | OK |
| 014 | Maniyar Math.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Rohit Sharma | Rohit Sharma | true | 4000×3000 / 7.8 | OK |
| 015 | Temple No.- 3, Nalanda Archaeological Site.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Odantapuribs | Odantapuribs | true | 2894×1827 / 2.1 | OK |
| 016 | Mahabodhitemple.jpg | CC BY-SA 2.5 | CC BY-SA 2.5 (Commons API) | Bpilgrim | Bpilgrim | true | 1944×2592 / 2.5 | OK |
| 017 | Nalanda Temple 2 ei7-34.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | G41rn8 | G41rn8 | true | 2592×1944 / 4.0 | OK |
| 018 | 7th century Vishnu temple Aphsad.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | American Institute of Indian Studies | American Institute of Indian Studie | true | 900×380 / 0.1 | OK |
| 019 | Maa Mundeshwari Devi.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Lakshya | Lakshya | true | 2592×1944 / 1.7 | OK |
| 020 | Bhitari pillar.jpg | Public domain | Public domain (Commons API) | Cunningham, Alexander (1814-1893) | Cunningham, Alexander (1814-1893) | false | 808×2216 / 0.2 | OK |
| 021 | Udayagiri Caves, cave 5, Vishnu as Varaha Avatar (9839977024 | CC BY 2.0 | CC BY 2.0 (Commons API) | Arian Zwegers from Brussels, Belgium | Arian Zwegers from Brussels, Belgiu | true | 3456×5184 / 7.9 | OK |
| 022 | 0112621 Cave 6, Sanakanika Udaygiri Cave, Vidisha district,  | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 960×1280 / 2.3 | OK |
| 023 | 0112621 Cave 7, Udaygiri Tawa Cave, Vidisha district, Madhya | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 4624×3468 / 7.3 | OK |
| 024 | 0112621 Anantasayana Sheshashayi Vishnu Cave 13, Udayagiri C | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 1280×760 / 1.5 | OK |
| 025 | 1st - 5th century Udayagiri Jaina caves inscription, Madhya  | Public domain | Public domain (Commons API) | Alexander Cunningham (1880) | Alexander Cunningham (1880) | false | 1530×1000 / 0.7 | OK |
| 026 | Pillar no. 35 at Sanchi.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Nandanupadhyay | Nandanupadhyay | true | 3456×2304 / 2.2 | OK |
| 027 | Temple 18 Sanchi.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Rohit Sharma | Rohit Sharma | true | 6008×4008 / 10.8 | OK |
| 028 | Temple 45, Sanchi.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Rohit Sharma | Rohit Sharma | true | 4008×5163 / 10.9 | OK |
| 029 | Vishnu temple at Eran, Madhya Pradesh.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Adarshkothia | Adarshkothia | true | 2048×1536 / 0.6 | OK |
| 030 | Budhagupta pillar in Eran.jpg | Public domain | Public domain (Commons API) | ArnoldBetten | ArnoldBetten | false | 594×1317 / 1.1 | OK |
| 031 | 5th century Toramana inscription Varaha 1893 photo.jpg | Public domain | Public domain (Commons API) | Henry Cousens (1893) | Henry Cousens (1893) | false | 712×589 / 0.1 | OK |
| 032 | Eran pillar inscription of Goparaja.jpg | CC BY 4.0 | CC BY 4.0 (Commons API) | Dániel Balogh. (2019, August 16). IN00050 - I | Dániel Balogh | true | 4000×3000 / 4.2 | OK |
| 033 | https://doi.org/10.5281/zenodo.16782473 | CC BY 4.0 | Zenodo API: cc-by-4.0, creator ASI | – | Archaeological Survey of India | – | – | non-Commons |
| 034 | Ekmukha-linga, Gupta Period, circa 5th century CE, Khoh, Mad | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | SpeakingArch | SpeakingArch | true | 756×945 / 0.1 | OK |
| 035 | Brick Temple Foundation, Dhitwara Madhya Pradesh 02.jpg | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 4624×3468 / 10.7 | OK |
| 036 | 0102421 Bagh Cave 2, Madhya Pradesh 027.jpg | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 4000×3000 / 3.2 | OK |
| 037 | Dhamnar Caves overview.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Partner | Partner | true | 1353×899 / 0.7 | OK |
| 038 | Sondani.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | LRBurdak | LRBurdak | true | 480×320 / 0.0 | OK |
| 042 | Bijayagadhpillar inscription of Vishnuvardhana.jpg | Public domain | Public domain (Commons API) | John Faithfull Fleet (1847 –1917) | John Faithfull Fleet (1847 –1917) | false | 1257×410 / 0.2 | OK |
| 043 | Charchoma Panchmukh Shivling.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Sushmaahuja17 | Sushmaahuja17 | true | 1053×1502 / 0.4 | OK |
| 046 | https://asi.nic.in/pdf/82647_-NO.4-THE-ARCHAEOLOGICAL-REMAINS-AND-EXCA | Public domain | asi.nic.in PDF: connection reset from here; 1920 ASI publication, PD by age | – | D. R. Bhandarkar / Archaeological Survey | – | – | non-Commons |
| 047 | Kolvi caves.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Partner | Partner | true | 2808×1866 / 2.3 | OK |
| 048 | https://doi.org/10.5281/zenodo.1888312 | CC BY 4.0 | Zenodo API: cc-by-4.0, Dániel Balogh | – | Dániel Balogh | – | – | non-Commons |
| 050 | Iron Pillar, Delhi, May 2008.jpg | Public domain | Public domain (Commons API) | Photograph taken by Mark A. Wilson (Departmen | Mark A. Wilson | false | 1000×1347 / 0.2 | OK |
| 051 | Mathura inscription of Chandragupta II.jpg | Public domain | Public domain (Commons API) | John Faithfull Fleet (1847 –1917) | John Faithfull Fleet (1847 –1917) | false | 463×457 / 0.1 | OK |
| 052 | Ruins of Hindu temple, Bilsar, Itah Northwestern Provinces,  | Public domain | Public domain (Commons API) | Beglar, Joseph David (1871) | Beglar, Joseph David (1871) | false | 712×892 / 0.3 | OK |
| 053 | Kahaum pillar.jpg | Public domain | Public domain (Commons API) | Garrick, Henry Baily Wade, 1880 | Garrick, Henry Baily Wade, 1880 | false | 515×923 / 0.3 | OK |
| 054 | https://www.rarebooksocietyofindia.org/postDetail.php?id=196174216674_ | Public domain | Beglar c.1875 photo, PD by age; page reachable | – | Joseph David Beglar, c. 1875 | – | – | non-Commons |
| 055 | Dhamek Stupa, Sarnath.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | GONG JIE | GONG JIE | true | 3305×4958 / 15.5 | OK |
| 056 | Ruins of Dharamrajika stupa Sarnath.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Jamuna Prasad sharma | Jamuna Prasad sharma | true | 5184×3456 / 11.3 | OK |
| 057 | Ancient Buddhist monasteries near Dhamekh Stupa Monument Sit | CC BY 2.0 | CC BY 2.0 (Commons API) | Yusuke Kawasaki | Yusuke Kawasaki | true | 1600×1200 / 0.3 | OK |
| 058 | Chaukhandi Stupa on a hill, Sarnath.jpg | CC BY-SA 2.0 | CC BY-SA 2.0 (Commons API) | Christopher Walker | Christopher Walker | true | 1600×1200 / 1.4 | OK |
| 059 | Kusinara.jpg | CC BY-SA 2.5 | CC BY-SA 2.5 (Commons API) | myself | Wikimedia Commons contributor (cred | true | 2048×1536 / 1.4 | FIX credit: uploader is Bpilgrim |
| 060 | Ghoshitaram monastery in Kosambi.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Vinod26Jan | Vinod26Jan | true | 1342×887 / 0.9 | OK |
| 062 | Excavations at Bhita.jpg | Public domain | Public domain (Commons API) | Marshall, John, 1915 | Marshall, John, 1915 | false | 759×1297 / 0.9 | OK |
| 064 | Inscriptions on the Bihar Pillar.jpg | Public domain | Public domain (Commons API) | Alexander Cunningham | Alexander Cunningham | false | 652×1024 / 0.2 | OK |
| 065 | Son Bhandar cave entrance.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Oo91 | Oo91 | true | 652×734 / 0.1 | OK |
| 066 | Ruins of Arogya Vihar, Kumhrar.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Mowglee | Mowglee | true | 4608×3456 / 9.2 | OK |
| 067 | Stupa with Asokan Pillar at Archeological remains of Vaishal | CC BY 4.0 | CC BY 4.0 (Commons API) | Amitabha Gupta | Amitabha Gupta | true | 6001×4001 / 16.5 | OK |
| 068 | Remains of Swastika Shaped Monastery at Archeological remain | CC BY 4.0 | CC BY 4.0 (Commons API) | Amitabha Gupta | Amitabha Gupta | true | 6001×4001 / 19.5 | OK |
| 069 | Kesariya.jpg | CC BY-SA 2.5 | CC BY-SA 2.5 (Commons API) | myself | Wikimedia Commons contributor (cred | true | 3000×1094 / 0.4 | FIX credit: uploader is Bpilgrim |
| 070 | Sujata Garh.JPG | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Pavittar | Pavittar | true | 4608×3072 / 4.0 | OK |
| 072 | Moghalmari Buddhist site in West Midnapore District 04.jpg | CC BY 4.0 | CC BY 4.0 (Commons API) | Pinakpani | Pinakpani | true | 4080×1836 / 3.8 | OK |
| 073 | Brick structures on mound at Bangarh at Gangarampur in Daksh | CC BY 4.0 | CC BY 4.0 (Commons API) | Amitabha Gupta | Amitabha Gupta | true | 11248×3616 / 30.1 | OK |
| 074 | Khana-Mihir Mound - Berachampa 2012-02-24 2346.JPG | CC BY 3.0 | CC BY 3.0 (Commons API) | Biswarup Ganguly | Biswarup Ganguly | true | 4000×3000 / 4.4 | OK |
| 075 | https://ignca.gov.in/Asi_data/21785.pdf | Public domain in India (government work) | ASI AR 1934–35 via IGNCA (PDF reachable); PD in India (govt work, 60 yrs) | – | Archaeological Survey of India, Annual R | – | – | non-Commons |
| 076 | Govinda Bhita, Mahasthangarh (1).jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Dolon Prova | Dolon Prova | true | 6000×4000 / 6.5 | OK |
| 077 | House of behula.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Mahinur11 | Mahinur11 | true | 3320×2212 / 5.4 | OK |
| 078 | ভরত ভায়না বা ভরত রাজার দেওল, Vorot Rajar Deol.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | MSK BADHAN | MSK BADHAN | true | 3616×2853 / 3.6 | OK |
| 079 | Chaityagriha at Lalitgiri.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Amartyabag | Amartyabag | true | 2592×1944 / 1.8 | OK |
| 080 | Da-Parbatia.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Jugal Bharali | Jugal Bharali | true | 950×650 / 0.5 | OK |
| 081 | Changu Narayan-Manadeva-Saeule-02-2014-gje.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Gerd Eichmann | Gerd Eichmann | true | 3247×4567 / 4.0 | OK |
| 082 | Raja Vishal Ka Garh.JPG | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Neilsatyam | Neilsatyam | true | 4000×3000 / 4.7 | OK |
| 083 | The ruins of Temple by the Pandava's in Kashipur.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Anushka221 | Anushka221 | true | 2592×1936 / 1.7 | OK |
| 084 | 0052023 Lakhamandal temple and ruins, Gupta era artwork, Utt | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 4624×3468 / 5.4 | OK |
| 085 | Koteshwar Mahadev temple Rudraprayag.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Mamta Baunthiyal | Mamta Baunthiyal | true | 3120×4160 / 5.0 | OK |
| 086 | Devnimori Stupa.jpg | GODL-India | GODL-India (Commons API) | Ministry of Culture | Ministry of Culture | true | 572×370 / 0.1 | OK |
| 087 | Khambhalida Buddhist caves Gujarat.jpg | CC BY 2.0 | CC BY 2.0 (Commons API) | Kaushik Patel | Kaushik Patel | true | 1024×768 / 0.6 | OK |
| 088 | Gop Gupta-Tempel 1999.JPG | Public domain | Public domain (Commons API) | Arnold Betten | Arnold Betten | false | 2760×1840 / 1.0 | OK |
| 089 | 0101821 Kevala Narasimha Temple, Ramtek Maharashtra 061.jpg | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 4233×3174 / 6.3 | OK |
| 091 | Remains of Pravarapura at MNS II Mansar.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Kmohankar | Kmohankar | true | 3264×2448 / 4.9 | OK |
| 092 | https://zenodo.org/records/583415 | CC BY 4.0 | Zenodo API: cc-by-4.0 (Mansar archive zip) | – | Archaeological Survey of India | – | – | non-Commons |
| 093 | Ajanta, grotta 16, vihara del 475-500 dc ca. , interno, affr | CC BY 3.0 | CC BY 3.0 (Commons API) | Sailko | Sailko | true | 4832×3648 / 10.0 | OK |
| 094 | 001 Cave 19, Facade (34336389646).jpg | CC BY 2.0 | CC BY 2.0 (Commons API) | Photo Dharma from Sadao, Thailand | Photo Dharma from Sadao, Thailand | true | 5545×3697 / 7.4 | OK |
| 095 | Cave 26, Ajanta.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Dey.sandip | Dey.sandip | true | 4100×2662 / 8.0 | OK |
| 096 | Ghatotkach cave.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Partner | Partner | true | 1497×1029 / 0.9 | OK |
| 097 | 0010822 6th century Tala Devrani Mandir Shed Chattisgarh 118 | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 4318×3238 / 5.4 | OK |
| 098 | 7th century reliefs on brick walls, Lakshmana Hindu temple,  | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | true | 3024×4032 / 2.4 | OK |
| 099 | Rajiv Lochan Temple, Rajim.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Abhi91m | Abhi91m | true | 4160×2340 / 3.9 | OK |
| 100 | Buddha, da mirpur khas, sindh (pakistan), 410 dc ca.jpg | CC BY 3.0 | CC BY 3.0 (Commons API) | Sailko | Sailko | true | 2940×3978 / 6.8 | OK |
| 101 | https://doi.org/10.1515/9783110653540 | CC BY-NC-ND 4.0 | Crossref: CC BY-NC-ND 4.0, NOT FREE — exclude | – | Derek Kennet and the Paithan excavation  | – | – | non-Commons |
| 102 | Aurangabad Caves 3 - Aurangabad- Maharashtra.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Yashs999 | Yashs999 | true | 5184×3456 / 5.0 | OK |
| 103 | Elephanta Caves Trimurti.jpg | CC BY 2.0 | CC BY 2.0 (Commons API) | Christian Haugen | Christian Haugen | true | 2501×2846 / 4.3 | OK |
| 104 | 6th century Anandaprabha Vihara Buddhist site, Sirpur Chhatt | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 5100×3300 / 1.0 | OK |
| 105 | KITLV 87946 - Unknown - Pataini temple in British India - 18 | Public domain | Public domain (Commons API) | Joseph David Beglar | Joseph David Beglar | false | 4262×5295 / 71.9 | OK |
| 106 | 0122221 Chaturmukh Mahadeva temple, Nachna Madhya Pradesh 00 | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 1280×960 / 1.8 | OK |
| 107 | Lower site on Ramgarh hill, Satmarhia, Ramgarh Caves, Vidish | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 1280×915 / 1.8 | OK |
| 108 | 0112421 Saptamatrika Caves, Badoh-Pathari Madhya Pradesh 048 | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 1280×960 / 2.5 | OK |
| 111 | Flat roofed Jain temple, Kundalpur.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Atishay | Atishay | true | 3264×2448 / 3.0 | OK |
| 112 | Mahua mandapika temple, Shiva mandir number 1, Madhya Prades | CC0 | CC0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | false | 1280×960 / 2.7 | OK |
| 115 | Karnasubarna debaditya chatterjee.jpg | Public domain | Public domain (Commons API) | Czarhind | Czarhind | false | 2048×1536 / 0.8 | OK |
| 117 | Satrughneswara Temple, Bhubaneswar 02.jpg | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Prateek Pattanaik | Prateek Pattanaik | true | 3096×4128 / 5.9 | OK |
| 118 | Parasuramesvara Temple.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Bernard Gagnon | Bernard Gagnon | true | 3158×2478 / 4.9 | OK |
| 119 | Gangdhar inscription of Vishvavarman.jpg | Public domain | Public domain (Commons API) | John Faithfull Fleet (1847 –1917) | John Faithfull Fleet (1847 –1917) | false | 884×1356 / 0.4 | OK |
| 120 | https://doi.org/10.5281/zenodo.1914511 | CC BY 4.0 | Zenodo API: cc-by-4.0 | – | Dániel Balogh | – | – | non-Commons |
| 121 | https://doi.org/10.5281/zenodo.1914136 | CC BY 4.0 | Zenodo API: cc-by-4.0 | – | Dániel Balogh | – | – | non-Commons |
| 122 | https://doi.org/10.5281/zenodo.1915158 | CC BY 4.0 | Zenodo API: cc-by-4.0 | – | Dániel Balogh | – | – | non-Commons |
| 123 | https://doi.org/10.5281/zenodo.2102367 | CC BY 4.0 | Zenodo API: cc-by-4.0 | – | Dániel Balogh | – | – | non-Commons |
| 124 | https://doi.org/10.5281/zenodo.2103077 | CC BY 4.0 | Zenodo API: cc-by-4.0 (inked rubbing by Balogh) | – | Historical rubbing, British Museum. Dáni | – | – | non-Commons |
| 125 | Kumaragupta Tumain Inscription..jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Zippymarmalade | Zippymarmalade | true | 2101×676 / 0.8 | OK |
| 126 | 466 CE Indore Copper Plate Inscription, Hinduism, Skandagupt | CC BY-SA 4.0 | CC BY-SA 4.0 (Commons API) | Ms Sarah Welch | Ms Sarah Welch | true | 1188×910 / 0.4 | OK |
| 127 | Ashoka Rock Edict at Junagadh.jpg | CC BY-SA 3.0 | CC BY-SA 3.0 (Commons API) | Jadia gaurang at English Wikipedia | Jadia gaurang at English Wikipedia | true | 1280×960 / 0.7 | OK |
| 128 | Mihirakula inscription.jpg | Public domain | Public domain (Commons API) | John Faithfull Fleet (1847 –1917) | John Faithfull Fleet (1847 –1917) | false | 6339×1473 / 1.6 | OK |
| 129 | https://doi.org/10.5281/zenodo.5710520 | CC BY 4.0 | Zenodo API: cc-by-4.0 (Bangladesh National Museum) | – | Bangladesh National Museum | – | – | non-Commons |
