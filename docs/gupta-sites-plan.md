# Gupta-period sites: survey and build guide

This guide plans the next stage of the atlas. The goal is to add the Gupta-period sites, from a friend's 129-entry catalogue *Architecture of the Gupta Age*, as a layer people can explore.

It covers five things:

1. What the repo and the catalogue already give us.
2. What a fact-check found wrong or uncertain in the catalogue.
3. What the catalogue leaves out.
4. What similar projects do well or badly.
5. A data model, interface and build plan, with the decisions only you can make.

Nothing in the app has changed. The detailed evidence sits in `docs/research/`:

| File | What it holds |
|---|---|
| [`research/catalogue-verification.md`](research/catalogue-verification.md) | Entry-by-entry fact-check of all 129 entries, with evidence URLs, better coordinates and Wikidata IDs |
| [`research/gaps.md`](research/gaps.md) | Sites and themes of the period the catalogue omits, with coordinates and priorities |
| [`research/prior-art.md`](research/prior-art.md) | Survey of comparable maps (Karpathy's usaciv, jiangshan-map, Siddham, Tirtha Atlas, Pleiades and others) and a UX pattern library |
| [`research/data-pipeline.md`](research/data-pipeline.md) | Wikidata matching, Commons image licences, ASI/Siddham data access, historical borders, map policy |

How the evidence was gathered: the catalogue was converted from .docx and parsed into structured records. Every coordinate was checked against the repo's own state and country polygons. Seven research passes then checked entries against UNESCO, ASI, Siddham, Wikidata, Epigraphia Indica, excavation reports and the scholarly literature. Each flag in the research files cites a page that was actually opened. Anything that could not be confirmed is marked **unverified** rather than guessed.

---

## 1. Summary

- **The catalogue is a strong base. Use it, but don't publish it as is.** Most of it holds up: the 20 UNESCO entries match India's 2025 Tentative List one for one, and most inscription readings check out against Siddham. The problems are concentrated, not everywhere:
  - About a dozen substantive errors: wrong cave numbers, builders listed as "unknown" when the inscription names them, misread names, coordinates off by 4–11 km.
  - About 40 smaller issues: one side of a scholarly debate presented as settled, locality coordinates passed off as monument coordinates.
  - A large set of entries that are not Gupta commissions at all: Vakataka, Aulikara, Panduvamshi, Shailodbhava, Pratihara-era, Huna, Later Gupta. The front matter says why such entries belong, but individual entries rarely do. A general reader would take every pin for a Gupta temple. That is the biggest framing risk.
- **It covers buildings, not the period.** The catalogue has no:
  - capitals or cities (Pataliputra, Ujjayini, Ayodhya)
  - inscriptions that aren't attached to a building (Allahabad pillar, Damodarpur plates, the Sanchi railing record)
  - coins and hoards (Bayana)
  - sculpture or the museums where it now sits
  - people (Faxian, Aryabhata, Kalidasa)
  - campaigns, routes or Huna wars
  
  For "explore the glory of the period", several of these matter more to a lay visitor than flat-roofed shrine number 17.
- **The idea is new.** No public, polished map of the Gupta world grounded in its inscriptions exists. Siddham, the inscription database hosted by the Royal Asiatic Society, has the scholarship. Its Gupta collection was built by the ERC *Beyond Boundaries* project (British Museum, British Library, SOAS). Its only map, though, is in Google Earth. India history apps reduce the Guptas to one shaded blob and a handful of pins. The open space is a map that explains *how we know*, as well as what is where.
- **The repo is ready for it.** It has a strict writing guide, a claims-and-sources file with confidence labels, data tests and a calm visual style. These are the right foundations. Three things have to change:
  - **Data model.** Cities become a family of places (site → structure → inscription/object).
  - **Map rendering.** Up to about 400 points, many in dense clusters around Vidisha, need clustering. DOM markers alone won't do it.
  - **Routing.** Each site needs its own static page so a shared link gets a preview image. `?place=` alone can't give one.
- **What you need to decide before building** is in [section 10](#10-decisions-needed-from-you). The most important: how to treat non-Gupta and post-Gupta monuments, the time window, and whether your edits live in files in git or in a spreadsheet.

---

## 2. What we have

### 2.1 The repo

| Area | State today | Relevance |
|---|---|---|
| Map | MapLibre GL 6 via `@vis.gl/react-maplibre`. Self-hosted GeoJSON layers (DataMeet states, Natural Earth). Committed terrain snapshot to tile zoom 6. `MAX_ZOOM = 10` | Good regional base. There is **no detailed basemap above zoom 10** and relief is soft beyond zoom 6. Site-level exploration (Udayagiri's caves, Sanchi's terrace) needs a close-zoom basemap; see [7.3](#73-map-rendering). |
| Places | `data/cities.ts`: 47 modern cities in three tiers. Each has `ancientName` (IAST-free Latin and Devanagari), `summary` and `significance`. Rendered as DOM `<Marker>` buttons; tier visibility is driven by CSS on zoom | The Gupta notes already on cities (Patna/Pataliputra, Ujjain, Vidisha, Prayagraj, Mathura) become the link between modern and ancient geography. |
| Panel | `PlacePanel.tsx`: side drawer ≥ 860 px, bottom sheet below. Focus is managed. The selection lives in `?place=` | The interaction pattern is right. The content model is too thin for sites (no dates, images, sources or sub-structures). |
| Writing | `docs/writing-guide.md`: voice, banned phrases, how to word evidence versus tradition ("An inscription records…", "tradition places…"), self-checks | **This is the house style for every site card.** Its list of phrases to avoid includes "golden age", which matters for this project; see [10](#10-decisions-needed-from-you). |
| Sourcing | `docs/city-sources.md`: per-claim sources with labels *Confirmed / Single source / Traditional-uncertain*, plus a "Needs PC's review" list | The same pattern, made structured, becomes the site provenance model. |
| Tests | Data tests check each city lies inside its state (0.15° tolerance), the geo files are valid, and camera/scale logic | Extend them to sites: coordinates, precision, licences, source codes, dates. |
| Framework | Next.js 16.4 with `cacheComponents: true` and `partialPrefetching: true`. Bun. Vercel | Per-site static routes need `generateStaticParams`, and per-site `opengraph-image`. Read `node_modules/next/dist/docs/` before writing them (AGENTS.md); this Next version differs from older training data. |
| Look | Ajanta-pigment palette (lapis, kaolin, geru, hartal, green earth). Tiro Devanagari Sanskrit and Anek Latin fonts | It already has a period feel. Both cover the common IAST letters. Anek Latin lacks ṝ/Ṝ and ḹ/Ḹ, and Tiro lacks ḹ/Ḹ; these are rare, and both fonts have the combining marks to build them. Add the `latin-ext` subset so the diacritics preload. |

### 2.2 The catalogue

*Architecture of the Gupta Age*, dated 26 November 2026, has 129 numbered entries in seven sections, a patrons essay, an alphabetical index and 132 source codes.

| Section | Entries | Content |
|---|---|---|
| 01 The twenty monuments in India's UNESCO proposal | 001–020 | UNESCO Tentative List 6805, *Serial nomination of Gupta Temples in North India* (submitted 11 Feb 2025), in the same order |
| 02 Malwa, Bundelkhand and the central Indian hills | 021–041 | Udayagiri, Sanchi and Eran in detail; Bagh, Dhamnar, Sondani |
| 03 Rajasthan and the northern plains | 042–063 | Ritual pillars, Mathura, Sarnath, Kushinagar, Kaushambi, Bhita |
| 04 Magadha, Bengal and the eastern frontier | 064–082 | Bihar, West Bengal, Bangladesh, Odisha, Assam, Nepal |
| 05 Western India, the Himalayan foothills and the Deccan | 083–104 | Gujarat, Uttarakhand, Vakataka Maharashtra, Ajanta, Chhattisgarh |
| 06 Architectural continuity after the imperial period | 105–118 | 6th–9th-century shrines that continue Gupta forms |
| 07 Buildings known chiefly through inscriptions | 119–129 | Mandsaur/Dashapura, Junagadh, Gwalior, Gunaighar |

The table below comes from parsing the converted document.

| Measure | Value | Implication |
|---|---|---|
| Entries with coordinates | 127 of 129 | 113 Makanganj and 116 Shankargarh have none |
| Low-precision coordinates (2 decimals, about 1 km) | 15 | Needs a precision field, not false confidence |
| Entries sharing an exact coordinate with another entry | 26, in 9 groups | Udayagiri ×6, Sanchi ×4, Eran ×3, Ajanta ×3, Ahichhatra ×2, Mansar ×2, Kolhua ×2, Nachna ×2, Badoh/Chhapara ×2. Nalanda and Sarnath entries sit 180–250 m apart. 127 coordinates give only 110 distinct points. A site → structure hierarchy is needed |
| Embedded image | 113 | 16 have none. One image, 101 Paithan, is CC BY-NC-ND and can't be used, so 17 entries lack a free image |
| Named patron | 36 | 93 "Unknown". The fact-check found names for at least three of those (039, 048, 112) |
| Country | India 122, Bangladesh 5, Nepal 1, Pakistan 1 | Sites outside India need careful border handling |
| State (by point-in-polygon) | MP 46, UP 18, Bihar 16, Maharashtra 11, Rajasthan 9, others ≤ 5 | Heavy clustering in central India |
| Tradition (keyword-tagged, rough) | Buddhist 39, Vaishnava 23, Shaiva 23, Shakta 11, Jain 5, Saura 3, unclear 36 | Needs a proper `tradition` field |
| Centuries named in "Dating" | 4th: 18, 5th: 55, 6th: 49, 7th: 23, 8th: 2 | 23 entries (about one in six) are dated to the 7th century or later |

**Strengths to keep:**
- Dates are tied to their evidence ("architectural comparison", "palaeography", an inscription's own year).
- Find-spots are kept separate from the monument and from museum objects.
- Every image carries its credit and licence.
- Source codes resolve to openable editions: Siddham, Epigraphia Indica, ASI reports, Krishna Deva, Balogh.
- It reads difficult cases carefully: Deori, Aphsad, the Kota sites.

The friend did serious work.

**Weaknesses:**
- Entries don't say which dynasty built them or why they're included.
- "Unknown" patron is sometimes wrong.
- Shared coordinates and some coordinates near towns pose as monument points.
- A few factual slips; see section 3.

---

## 3. Fact-check of the catalogue

Full tables: [`research/catalogue-verification.md`](research/catalogue-verification.md).

### 3.1 Scorecard

| Batch | OK | Minor | Error | Unverified / questionable inclusion |
|---|---|---|---|---|
| 001–032 (UNESCO 20, Udayagiri, Sanchi, Eran) | 20 | 6 | 2 | 4 |
| 033–064 (Malwa, Rajasthan, northern plains) | 17 | 8 | 5 | 2 |
| 065–097 (east, west, Deccan) | 15 | 15 | 1 | 2 |
| 098–129 (Chhattisgarh, continuity, inscription-only) | 11 | 14 | 4 | 3 |

"Minor" means wording, rounding, a debate presented as settled, or a coordinate 1–2 km off. "Error" means a substantive factual or location mistake.

### 3.2 Errors to fix

Each line was checked twice against a primary or scholarly source: first by the fact-check, then by an independent audit (see [section 12](#12-how-this-guide-was-checked)). Two I also checked myself, marked ✔︎.

| Entry | Problem | Correction | Evidence |
|---|---|---|---|
| 023 Udayagiri Shaiva cave of Virasena | Calls the Tawa cave "commonly numbered 7" | It is **Cave 8** (Cunningham's numbering, used by Siddham and Willis). The mistake probably comes from the Commons filename | ✔︎ Siddham IN00014 is titled "Udayagiri Cave 8 Inscription of the Time of Candragupta II" |
| 032 Eran memorial pillar of Goparaja | Presents it as Goparaja's own monument | The epitaph (Gupta year 191, 510–11 CE) is cut on an **older pillar** that already carried the Saka king Sridharavarman's inscription (Mirashi, CII IV no. 119). The front matter's own rule for reused pillars applies | Mirashi via whatisindia.com; Siddham OB00045 |
| 039 Bhumara "boundary pillar" of Hastin and Sharvanatha | Builder "unknown"; called a boundary pillar | The text says **Śivadāsa**, son of the village headman Vāsu, raised a *bala-yaṣṭi* (memorial post). The "boundary" reading is Fleet's emendation, refuted by Sircar | ✔︎ DHARMA edition: "vāsu-grāmika-puttra-śivadāsena vala-yaṣṭir ucchritaḥ" |
| 048 Bihar Kotra | Maker "unknown" | The cave inscription (year 474, Naravarman's reign) names **Saṅghila**, disciple of Bhadanta Dāsa | DHARMA INSSiddham00224 |
| 035 Dithwara | Says Cunningham recorded it | The catalogue's own cited source says it "came into light in 1964 during village-to-village survey scheme of ASI", and the Madhya Pradesh archaeology department cleared it in 1978. That source also notes the state signboard says 7th–8th century, against S. N. Mishra's Gupta date | puratattva.in field account |
| 061 Shravasti twin shrines | "Gupta period, Period I" | The ASI Excavation Branch, Patna describes a "Panchayatan temple of c. 6th 7th Cent. A.D." with "a smaller temple … just north", which matches the catalogue's description. Its page doesn't mention the Kandbhari gate, so confirm they're the same pair against *IAR 2000–01* (unreachable during the audit) | asiexbrpatna.bih.nic.in |
| 062 Bhita | Coordinate | About 5–6 km off. Use **25.306, 81.784** | Pramāṇa / Wikimapia |
| 108 Badoh–Pathari Mothers | "Jayasena" | **Jayatsena**. The record was issued by his son, and may name Kumaragupta I | Siddham IN00225; Balogh, *IIJ* 2019 |
| 109 Chhapara | Same coordinate as Badoh–Pathari | A separate village **3.8 km north**: 23.9596, 78.2073. Krishna Deva dates the shrines to the 7th–8th century | OSM; Krishna Deva |
| 112 Mahua | Builder "unknown"; 7th century | The inscription on the Shiva *mandapika* shrine names **Vatsaraja** as builder. The date is contested: Krishna Deva says 650–675, the inscription's editors (EI XXXVII) say 738–838 | EI XXXVII |
| 114 Baraho | Says "about 7 km east of Pawai", but the coordinate is Pawai town | OpenStreetMap's Baraho village is about 12 km from the mapped point. Which Baraho the source means needs the source paper's map | OSM |
| 073 Bangarh fortification and gateway phase | Says "published accounts identify fortification work in the Gupta phase" | The catalogue's own source (*IAR 2009–10*, pp. 154–163) dates the brick wall, its five bastions and the possible gateway to **Period VI, the Pala period**. The Gupta level (Period IV) produced only tiles, pottery and lead coins. Retitle or drop | IAR 2009–10 |
| 074 Chandraketugarh, Khana Mihirer Dhipi | Says Gupta and early medieval dates "differ" for the main temple | The ASI's sign at the site says the temple "earlier thought to be of Gupta period infact belongs to Pala period". The ASI Kolkata Circle website gives "6th–7th centuries" instead, so the ASI itself is inconsistent. Either way it isn't Gupta | Photo of the ASI board on Commons; asikolkata.in |
| 070 Bakraur Sujata stupa | Proposes a "Gupta or late Gupta attribution for an early phase" | No source found for a Gupta phase. The first phase is 2nd century BCE and the last carries a 9th-century inscription of the Pala king Devapala. The cited 1973–74 ASI report was unreachable (HTTP 503), so this is **unverified**, not refuted | Wikipedia; ASI Patna |

**Dating and context corrections (minor).** The catalogue already hedges these, but it leaves out context a general reader needs:

| Entry | Catalogue says | Better | Evidence |
|---|---|---|---|
| 086 Devni Mori | "Fourth–fifth centuries CE, disputed era of the reliquary inscription" | Give both readings of the casket's year 127 (about 204 or about 375 CE). Say that the context is **Western Kshatrapa**, not Gupta | Verification file |
| 097 Tala Devrani and Jethani | "Approximately fifth–sixth centuries CE, regional chronology debated" | Better dated about 525–550 or late 6th century, under the **Sharabhapuriya** dynasty | Verification file |
| 085 Koteshwar | "Approximately sixth century CE"; coordinates from ASI exploration | The excavators were **HNB Garhwal University** (PIB, 2006–07 season). Dates come from art historians and differ: Chanchani says "a seventh-century brick temple"; a review of his book says 6th century. Show the range | PIB 2011; Chanchani, *Ars Orientalis* 45 |

Not an error: **075 Baigram**. My automated check put the point in West Bengal, but that is an artefact of the map's simplified border near Hili. The ASI's 1934–35 report puts the mound about two miles north-east of Hili station, and OpenStreetMap and Banglapedia place it in Hakimpur Upazila, **Bangladesh**, as the catalogue says. The mapped point is the station, not the mound. Lesson for the tests: within a few km of an international border, check against OSM as well, not only the generalised polygons.

### 3.3 Patterns behind the errors

1. **Inclusion without labelling.** The catalogue's scope runs to the 7th century and beyond the empire's borders. That is defensible for an architectural history, and the front matter explains it. The entries themselves don't say why each one is there. Entries that a general map must label as **not Gupta commissions**:

   | Kind | Entries |
   |---|---|
   | Pre-Gupta core | 012 Nandangarh (Mauryan–Shunga); 032 Goparaja's pillar shaft |
   | Later Gupta / post-imperial Magadha, 6th–7th c. | 015, 017 Nalanda; 018 Aphsad; 019 Mundeshwari |
   | Vakataka | Ajanta 093–095, Ghatotkacha 096, Ramtek 089, Mansar 091–092, Mandhal 090, Aurangabad 102 |
   | Aulikara / Manavayani (Malwa, contemporary, partly feudatory) | 038 Sondani, 119–124 |
   | Huna | 128 Gwalior |
   | Licchavi Nepal | 081 Changu Narayan |
   | Panduvamshi / Nala / Sharabhapuriya (Chhattisgarh, 6th–7th c.) | 097, 098, 099, 104 |
   | Western Kshatrapa context | 086 Devni Mori |
   | Pala-period fabric once attributed to the Guptas | 073 Bangarh, 074 Chandraketugarh, possibly 070 Bakraur |
   | Shailodbhava Odisha | 117, 118 |
   | Shashanka's Gauda | 115 |
   | Kalachuri / Konkan | 103 Elephanta |
   | Pratihara-era fabric reusing earlier pieces | 106, 112, 114 |
   | Post-550 dates, sometimes presented as settled | 047 Kolvi (Wikipedia c. 700–900), 043 Charchoma, 058 Chaukhandi |

2. **"Unknown" when the inscription names someone.** These are village headmen, monks and lay donors, not kings. They are exactly the people the patrons essay celebrates. Re-read every "Unknown" patron that has an attached inscription.
3. **One coordinate for several structures, and town points posing as monument points.** UNESCO's own coordinates are off in places. Bhumara's is 5.7 km from the temple. For Deori, the catalogue itself notes that the UNESCO table points to Deori in Sagar district, far from the Marha Deori temple in Katni. The catalogue's coordinates are *better* in both cases. Town or group points used as monument points (Eran, Sirpur, Paithan, Bhita) are 0.9–6 km off.
4. **Debated dates written as settled.** Mundeshwari leaves out Neuss (c. 570–590) and Buckee (a 16th–17th-century rebuild). The popular claim of "108 CE, the oldest temple" will reach users anyway. Maniyar Math, Chaukhandi, Ajanta's short chronology and Elephanta are similar.
5. **Brick sites in Bengal and Bihar attributed to the Guptas when the excavations say Pala.** Bangarh (073), Chandraketugarh (074) and possibly Bakraur (070). Early 20th-century attributions were often revised later. Check the latest excavation report for every brick site.
6. **Comparisons inverted.** For 103 Elephanta, the Paithan excavators list Elephanta *as one of the comparison sites* for Paithan. They do not compare Elephanta *with* Nachna.

### 3.4 Traps for whoever enters the data

- Some Siddham and Wikidata records are wrong, so don't copy their coordinates blindly. Siddham's Bilsar page places it in Pilibhit. Wikidata "Bhita" (Q109448255) is a different place. "Dharmarajika Stupa" usually resolves to Taxila. "Vijaygarh Fort" (Q24908139) is in Sonbhadra.
- **Never take coordinates from Wikidata.** Use it only as a cross-check. It matches 98 of 129 entries, but only 54 at the level of the actual monument. Gokul Medh's Wikidata point is 43.9 km off, and many others are rounded to the arc-minute.
- Image credits: 059 and 069 say "Wikimedia Commons contributor", but the uploader is **Bpilgrim**. Generate credits from the Commons API, never by hand.
- Eras: the Aulikara records (119–124) use the **Mālava/Kṛta era** (year − 57 ≈ CE), not the Gupta era (year + 319/320 ≈ CE). The catalogue handles this correctly. Any automated date code must keep the era as a field.
- CE conversions can be ±1 year, depending on current versus expired years and the month. Udayagiri Cave 6 (GE 82) is given as 401–402 by Fleet and 400–401 by Bhandarkar. The repo's convention ("about") already handles this.

---

## 4. What the catalogue leaves out

Full list with coordinates, dates, sources and priorities: [`research/gaps.md`](research/gaps.md).

The catalogue already includes most inscribed *monuments*. What it lacks is everything portable or non-architectural, and the political and human story that ties the monuments together. The gaps, by layer (P0 = needed at launch):

| Layer | What's missing | Examples (P0 unless noted) | Notes |
|---|---|---|---|
| **1. Capitals and realms** | Royal seats, provinces, neighbours | Pataliputra/Kusumapura (Patna; Kumrahar is already entry 066), Ujjayini, Prayaga, Vidisha/Besnagar, Airikina (Eran), Pundravardhana (Mahasthangarh), **Nandivardhana (Nagardhan), the Vakataka capital**, where excavations found Prabhavatigupta's seals. Neighbours as point-based "realms": Vakatakas, Western Kshatrapas, Aulikaras, Maukharis, Maitrakas, Parivrajakas, Alchon Hunas, Pallavas, Licchavis, Kamarupa | Ujjain as a "second capital" is an inference, and Pataliputra as capital is "generally regarded". Keep the hedges already in `cities.ts` |
| **2. The Allahabad pillar** | The single biggest omission | The pillar itself, at 25.4311, 81.8750 (Siddham OB00001), and its list of kings. Dakshinapatha kings with accepted locations: Mahendra of Kosala (region), Mahendragiri of Pishtapura (Pithapuram), Hastivarman of Vengi (Pedavegi), Vishnugopa of Kanchi. Frontier states as region labels: Samatata, Davaka, Kamarupa, Nepala, Kartripura | The catalogue leaves it out as an "earlier pillar", yet three city cards rely on it. Present it as "kings the eulogy names", with confidence styling and **no campaign arrows**: the text gives no order of march, and several southern identifications are disputed |
| **3. Inscriptions not on buildings** | Copper plates, seals, image inscriptions | Ramagupta's Vidisha Jain images (the only inscriptions of Ramagupta); Sanchi railing, GE 93 (412–13); the Basarh/Vaishali seals of Dhruvasvamini; **Bengal plates**: Dhanaidaha (GE 113), Damodarpur 1–5, Paharpur (GE 159); Prabhavatigupta's charters (Riddhapur, Miregaon, and the "Poona" plates, which were bought from a Pune coppersmith but belong to Hinganghat in Wardha district, so don't map them at Pune); Toramana's Kura (Pakistan) and Sanjeli records; dated Sarnath image inscriptions | **Siddham's first 215 inscription records (IN00001–IN00215) cover the Gupta horizon**, including Vakataka, Aulikara, Huna and Later Gupta records, and more Gupta-tagged records follow. Its object pages carry find-spot coordinates. Its EpiDoc archive on Zenodo is **CC BY-SA 4.0** (✔︎ checked). Of 198 object records scraped, **106 are more than 3 km from any catalogue entry**: new points almost for free. Mark the find-spot, which isn't always where the grant applied (Hawkes & Abbas) |
| **4. Coins and hoards** | The best-known Gupta material | The **Bayana hoard**: 1,821 recovered coins, found in 1946, split between the National Museum, Bharatpur, CSMVS Mumbai and others. Kalighat (found 1783, dispersed). Coin types (Archer, Ashvamedha, Lion-slayer, Chandragupta–Kumaradevi). Chandragupta II's silver in the Kshatrapa style, conventionally dated from GE 90 (409–10; newer numismatic work proposes earlier dates), as evidence of the western conquest | No source places Gupta mints (Raven: "we do not yet know where this site was located"), so map **hoards and find-spots, not mints**. Wikipedia's *Kalighat* article wrongly calls that find ("more than 200" coins) the largest Gupta hoard. Bayana's recovered 1,821 coins make it larger, and Altekar's 1954 catalogue calls Bayana "the biggest hoard" |
| **5. Sculpture, and where to see it** | Two points per object: find-spot → museum | Sarnath preaching Buddha (Sarnath Museum); Mathura standing Buddha of Yashadinna; the Ahichhatra Ganga and Yamuna, Deogarh panels (National Museum); Ramagupta's Tirthankaras (State Museum Bhopal); the Buddhagupta stele (Indian Museum); the **Nachne village museum** (58 sculptures, opened Nov 2025). A **museums layer** | The Sultanganj Buddha (Birmingham) is radiocarbon-dated to about 600–650, so label it post-Gupta or "debated" |
| **6. People, science and texts** | Where ideas were made | Aryabhata (Kusumapura = Pataliputra per Bhaskara I; *Aryabhatiya*, he was 23 in 499 CE); Varahamihira (Avanti; epoch 505 CE); Kalidasa, Vasubandhu, Asanga, Amarakosha as "traditions" | **Taregna's Aryabhata "observatory" has no archaeological support.** Kalidasa's places and Varahamihira's birthplace (Kapitthaka) have competing identifications, so use the "tradition" style |
| **7. Faxian and trade** | The best route story | **Faxian, about 399–412: 25 stops**, from Taxila and Peshawar through Mathura, Sankisa, Kannauj, Shravasti, Kapilavastu (two candidate sites), Kushinagar, Vaishali, Pataliputra (about 3 years), Rajgir, Gaya and Sarnath to Tamralipti (2 years) and Anuradhapura. Ports and routes: Tamralipti, Bharuch, the Raktamrittika–Kedah link | Separate the places he **visited** from those he only **described**. He names no Gupta king, and that's worth saying |
| **8. Conflict and decline** | Events tied to places | Chandragupta II against the Western Kshatrapas (tentatively 397–409, from the last Kshatrapa coin dates); Skandagupta against the Pushyamitras and Hunas (Bhitari, Junagadh); Toramana and Mihirakula; Eran 510; Yashodharman (Sondani; the pillar inscription is undated, and estimates run from about 525 to 534); Later Guptas against the Maukharis | Show them as event records attached to existing entries |
| **9. Excavated cities** | Urban archaeology | Kumrahar, Rajghat (Varanasi), Bhita seals, Vaishali seals, Ahichhatra, Sravasti, Kaushambi, Ujjain, Chandraketugarh, Tamluk, Nagardhan; recent finds (Nachne 2024, Bilsar 2021, Kashipur 2026) | Mark press-reported finds as "preliminary" |
| **10. Landscape** | Period geography | Vishnupada hill (Iron pillar), Sudarshana lake (Junagadh), ancient river names, the confluence at Prayaga | Mostly labels |

**No border dataset is reliable enough to draw the empire.**
- aourednik/historical-basemaps (GPL-3.0) puts Vakataka Ajanta, Kamarupa and Sialkot inside the "Gupta Empire" in 400 CE, and shows no Hunas in 500.
- Schwartzberg's atlas is the scholarly reference but all rights reserved.

Build extent from evidence instead: dated royal inscriptions and coin find-spots per reign. On top of that, at most a soft, labelled "approximate sphere of authority" shading, with tributaries and allies drawn differently.

**Source hazards found during research:**
- A 2026 web article on "Harshadatta copper plates" with "dot-matrix encryption" cites no edition, museum or find-spot. Siddham has no such record. Treat it as unverified and don't use it.
- Wikipedia's Vishnupad temple coordinate is about 20 km off.
- Popular press calls Ujjain "the capital". Wikipedia's *Taregana* article states Aryabhata's observatory as fact, against the archaeologists cited above.
- The National Museum's own gallery text calls the period "the golden era of Indian art".

Expect more AI-generated "discoveries"; the review status in section 9 is the defence.

### 4.1 What the catalogue lacks as a dataset

Every entry will need these fields, whatever new sites are added:

| Missing field | Why |
|---|---|
| `polity` / dynasty and `inclusion` reason | The labelling problem in 3.3 |
| `tradition` | Filter by Vaishnava, Shaiva, Buddhist, Jain, Shakta, Saura or civic |
| `kind` | Temple, cave, stupa, monastery, pillar, inscription, settlement or waterwork |
| `parent` site | Udayagiri as one site with six features |
| `precision` | Structure, site, locality, approximate or unlocated |
| `dateBasis` and machine-readable `from`/`to` years | To drive a timeline and an honest date chip |
| `evidence` tier | Inscription / excavation / stylistic / tradition |
| `extant` state | Standing, ruined, excavated and reburied, or known only from text |
| `where now` for moved objects | Pillars and sculptures in museums |
| `visit` info | Access, nearest town or railhead, ASI ticketing |
| IDs | Wikidata, Siddham, ASI (N-MP-…), UNESCO component |
| Names | IAST and Devanagari for ancient names |
| `review` status | Your verification workflow ([section 9](#9-your-verification-and-editing-workflow)) |

---

## 5. Prior art: what to learn from

Full survey with links and a pattern library: [`research/prior-art.md`](research/prior-art.md). The most useful projects:

| Project | What it is | Take | Avoid |
|---|---|---|---|
| **usaciv** (karpathy.ai/usaciv), Andrej Karpathy, 26 Nov 2026 | The US drawn as a Civilization-style strategy map from 31 public datasets. Built with Claude Code (Opus 5.5) in about 7 hours, per his launch post; plain JS on Canvas 2D, no map library (page source checked) | An *Almanac* explaining where every number comes from. Shareable links that save the view. A share-image button. `/` search. Bottom sheet on mobile. A familiar metaphor as the way in | Coverage gaps announced only in passing. It maps the 48 contiguous states and DC; the Almanac says Alaska, Hawaii and the territories "are not mapped yet", while the launch post just said Claude "decided to skip a few states and territories". Put gaps up front |
| **US Job Market Visualizer** (karpathy.ai/jobs), Karpathy, Mar 2026 | Treemap of 342 occupations scored by an LLM, with the scoring prompt printed on the page | Put the method beside the result | Karpathy took it down in March 2026, saying it had been "wildly misinterpreted" (Fortune), despite its disclaimers; it is back online now. Lay readers treat a map as authoritative, so caveats must be in the interface, not in footnotes |
| **jiangshan-map**, Dean Chen, v1.0 17 Oct 2026 | Chinese history atlas. v1.0 had 164 border snapshots and 1,382 cities; later releases passed 200 snapshots. Travellers' routes (Zhang Qian, Xuanzang, Su Shi). Popular on GitHub | A "what is this place called now" card with every name a place has had. A traveller's route played back in time with the map. The previous period's border left as a dashed ghost. `?year=&place=` links | A key data layer derived from CHGIS is "academic, non-commercial use only", which blocks any later monetisation |
| **Tirtha Atlas** | 3,031 sacred sites. Colour means era, shape means tradition, and every entry is cited | Clusters drawn as rings split by era. A hollow mark for "sacred before the structure was built". A full keyboard model | Wide but shallow on the Gupta period |
| **Siddham** (siddham.network) | Asian inscription database hosted by the Royal Asiatic Society. Its Gupta collection was developed under ERC grant 609823 (*Beyond Boundaries*: British Museum, British Library, SOAS) by Dániel Balogh, directed by Michael Willis | The authority to link every inscription to, by ID | Its only map is in Google Earth. That gap is our opportunity |
| **Pleiades**, **Viabundus**, **Abhishek's Bharata chart** | Gazetteers and charts that show how certain things are | Pleiades: precise/rough location with an accuracy radius. Viabundus: dashed when uncertain, grey when unchecked. Abhishek: Firm / Approximate / Disputed / Traditional | Inventing a new visual language when these already exist |
| **The Met's ancient Americas gallery map** (2025), Willis's 2021 map of the early Gupta kingdom | The Met shows "zones under effective colonial control" rather than territorial claims. Willis shows the Gupta core with the "approximate location of surrounding powers that offered submission to Samudragupta" | Draw Samudragupta's realm as a gradient (core, tributary, frontier kings who "offered submission"), not a hard blob | Solid empire polygons |
| **YugMap, Itihasa, Bharath Maps, Indophile** (2026 India history apps) | Broad timelines of Indian history | Story mode next to explore mode. An optional modern-borders toggle labelled honestly | A partisan tone. Coarse polygons. Few places |

**Lessons:**
1. **The data review is the product.** Several popular history maps in the survey (GeaCron, Timemap, a viral 6,000-year timeline) drew public criticism over errors and omissions, as did the coverage gaps in usaciv. Publish what's missing as plainly as what's there.
2. **Show how each claim is known,** in the interface, on every card.
3. **Use two or three uncertainty signals and use them everywhere.** Here: solid versus hollow (built structure versus known from text), a halo for an approximate location, and chip styles for date evidence.
4. **Guided stories as well as free exploration.** Four to six tours.
5. **Static is enough.** About 400 points means GeoJSON in the repo and MapLibre's clustering. No server.

---

## 6. The product

### 6.1 Who it is for and what they should feel

The audience is a curious Indian student or adult who knows "the Guptas" from a school textbook and has never heard of Bhitargaon. Within two minutes they should find three things:

- **It was real and near me.** "There is a brick temple about 1,500 years old less than 30 km from Kanpur" (Bhitargaon, 5th–early 6th century, 27 km in a straight line).
- **We know because of specific things.** "A Sanskrit inscription in this cave gives a date that works out to about 401 CE."
- **It hangs together.** Temples, pillars, coins, a pilgrim's route and a poet's city all belong to one world.

The writing guide sets the voice: a well-read friend who has been there. It doesn't sell, it shows evidence, and it labels tradition as tradition.

### 6.2 Core experiences, in priority order

1. **Explore the map** (P0). Gupta sites over the existing base, with filters by kind, tradition, dynasty and evidence. Clusters break apart as you zoom in.
2. **Site card** (P0). It answers four questions in order. What is it? When, and how do we know? Who built it? What can you see there today?
3. **Timeline** (P1). A slider from 300 to 700 CE with reign bands (Chandragupta I → Skandagupta → Later Guptas). Sites appear when built. Post-550 and non-Gupta items stay visibly distinct.
4. **Stories** (P1). Guided tours that move the map chapter by chapter. Candidates:
   - "Birth of the Hindu temple": Sanchi 17 → Tigawa → Deogarh → Bhitargaon
   - "Udayagiri, a king's sacred hill": Chandragupta II, Virasena, the Varaha relief
   - "Samudragupta's pillar": the Allahabad prashasti's conquered, tributary and frontier kings
   - "Faxian's journey, about 399–412"
   - "The Huna wars": Eran, Gwalior, Sondani
5. **Place names through time** (P1). Pāṭaliputra → Patna, Ujjayinī → Ujjain, Daśapura → Mandsaur. These sit on the city cards that already exist.
6. **Visit** (P2). Nearest town and railhead, access notes, ASI status, a UNESCO Tentative List badge, and day itineraries such as a Vidisha circuit of Sanchi, Udayagiri and Eran.
7. **Open data** (P2). Download `sites.geojson` with Wikidata, Siddham and UNESCO IDs, plus an `llms.txt`.

### 6.3 Design principles

- **One mark system, used everywhere.**
  - Shape = kind (temple, cave, stupa or monastery, pillar, inscription, settlement).
  - Fill = evidence: solid for a surviving or excavated structure, hollow for one known from text or only as a find-spot.
  - Halo = approximate location.
  - Colour = tradition, from the existing pigment palette. Validate contrast and colour-blind distinguishability before choosing.
  - Dynasty is a filter and a card badge, not a colour. Two colour channels on one map is too many.
- **Gupta and non-Gupta stay distinct.** Imperial Gupta and feudatory sites are full strength. Contemporary neighbours (Vakataka, Aulikara, Huna) and continuity items carry a badge and a lighter mark. The legend says so in one line.
- **Dates are explained, not just stated.** A date chip reads "Gupta year 82 → about 401 CE · inscription" or "about 425–450 CE · style". Tap it to see the reasoning.
- **No modern borders by default in Gupta mode.** Show terrain, rivers and ancient names; modern state lines are an optional overlay. This also sidesteps most of the map-policy risk (see [research/data-pipeline.md](research/data-pipeline.md)).
- **Every card has two buttons: "Sources (n)" and "Report an error",** with the site ID and view prefilled.

---

## 7. How it fits into the repo

### 7.1 Data model

```mermaid
erDiagram
    SITE ||--o{ FEATURE : contains
    SITE }o--|| CITY : "near (optional)"
    FEATURE }o--o{ INSCRIPTION : "dated or described by"
    INSCRIPTION }o--|| SITE : "found at"
    OBJECT }o--|| SITE : "found at"
    OBJECT }o--o| MUSEUM : "now in"
    FEATURE }o--o{ SOURCE : cites
    FEATURE }o--o{ POLITY : "built under"
    FEATURE ||--o{ IMAGE : shows
    STORY ||--o{ STOP : "has"
    STOP }o--|| SITE : "visits"
```

- **Site**: a mappable place (Udayagiri hill, Sanchi, Eran, Mandsaur). It has a point, precision, modern and ancient names, country/state/district, IDs, and visit info.
- **Feature**: what the catalogue calls an entry. A building, a building phase, a cave or a pillar. It may have its own point when one is known.
- **Inscription and Object** (coin hoard, sculpture, copper plate): each has a find-spot and a current home.
- **Polity**: Gupta (imperial), Later Gupta, Vakataka, Aulikara and so on, with date ranges, used for badges and filters.
- **Source**: the catalogue's 132 codes, normalised. Each feature cites codes plus page numbers.

A feature record would look like this. Field names are a proposal, matched to the existing `City` style and to the catalogue's fields:

```ts
type Precision = "structure" | "site" | "locality" | "approximate" | "unlocated";
type Evidence = "inscription" | "excavation" | "stylistic" | "tradition";

type Feature = {
  id: string;                    // "udayagiri-cave-6"; URL slug
  catalogueNo?: string;          // "022": keeps the link to the friend's doc
  site: string;                  // Site id, "udayagiri"
  name: string;                  // "Cave 6 and the Sanakanika dedication"
  kind: "temple" | "cave" | "stupa" | "monastery" | "pillar" | "inscription" | "settlement" | "waterwork";
  tradition?: "vaishnava" | "shaiva" | "shakta" | "saura" | "buddhist" | "jain" | "civic";
  coordinates?: [number, number];   // [lon, lat]; falls back to the site's point
  precision: Precision;
  date: {
    from: number; to: number;        // CE years, for the timeline
    label: string;                   // "about 401 CE"
    evidence: Evidence;
    era?: { name: "gupta" | "malava-krta" | "saka" | "regnal"; year: number }; // shown on the date chip
    note?: string;                   // the debate, in one sentence
  };
  polity: string[];                  // ["gupta"]; ["vakataka"]; ["aulikara"]
  inclusion: "gupta" | "feudatory" | "contemporary" | "later-gupta" | "continuity" | "reused-earlier";
  patron?: { name: string; role?: string; evidence: Evidence };
  extant: "standing" | "ruined" | "excavated" | "text-only" | "moved";
  summary: string;                   // writing-guide rules, 25–45 words
  significance?: string;             // up to about 75 words
  images: { commonsFile: string; author: string; licence: string; caption: string }[];
  sources: { code: string; pages?: string }[];
  ids?: { wikidata?: string; siddham?: string; asi?: string; unesco?: string };
  review: { status: "imported" | "needs-check" | "verified" | "disputed"; by?: string; date?: string; notes?: string };
};
```

**Where the data lives.** Recommended: **one file per site** under `content/sites/<slug>.md`. YAML frontmatter holds the site and its features. The Markdown body holds the longer evidence notes. A build step validates the files against the schema and emits `public/data/sites.geojson` plus a typed index. Why:

- each correction becomes a small, reviewable git diff with its own history
- you can edit in any editor or on GitHub's web UI
- the files can be published as an open dataset as they are

The alternative is to keep everything in TypeScript like `data/cities.ts`. That's simpler for 50 records but painful for 130–400 rich ones. The other alternative is a Google Sheet synced by script: friendlier for non-developers, weaker for history and review. This is decision **D7**.

### 7.2 Pipeline

```mermaid
flowchart LR
  A[catalogue.docx] -->|pandoc + import script, once| B[data/catalogue/raw.json<br/>frozen, provenance]
  B -->|generate drafts, review: imported| C[content/sites/*.md]
  V[verification report] -->|apply as review notes, not silent edits| C
  W[Wikidata / Commons / Siddham] -->|enrich script, cached| C
  C -->|validate + build| D[public/data/sites.geojson<br/>+ typed index]
  D --> E[map, cards, /site/slug pages]
  C -->|bun test| T[checks]
```

1. **Import once.** Convert with pandoc, parse into `raw.json`, and commit it unchanged. It records what the friend wrote. A prototype parser already extracts all 129 entries: title, location, coordinates, dating, patron, description, image and licence, and source codes.
2. **Generate draft site files** from `raw.json`, grouping features that share a site. Mark every record `review.status: imported`. Attach the fact-check's findings to each record as `review.notes`, rather than silently rewriting the friend's text. You decide each one.
3. **Images.** Don't ship the images embedded in the .docx: 96 of the 113 are only 500 px wide and re-encoded. A `fetch:images` script pulls 1280 px versions from Commons and Zenodo through the API, then writes AVIF and WebP at 480 and 960 px under a versioned path with an immutable cache header, like the terrain tiles. That's about 19 MB committed. Never hotlink Wikimedia. 17 entries have no free image; 101 Paithan's is CC BY-NC-ND and must go.
4. **Enrich** with Wikidata QIDs and Commons licence metadata, using cached JSON so builds never call the network. Siddham IDs come from the research files. See [research/data-pipeline.md](research/data-pipeline.md) for working queries and match rates.
5. **Validate in `bun test`**, extending the existing tests:
   - each point lies inside its stated state or country (the current test already does this for cities)
   - only features with `precision: site` may share a site's point
   - image licences are in an allowlist (no NC or ND)
   - every source code exists, and every date has `evidence`
   - `from ≤ to`, and the `era` conversion matches `from` within ±1
   - slugs are unique
   - text runs a lint for the writing guide's banned phrases ("golden age", "testament to", "nestled")
6. **Link check** on a schedule rather than in CI, because government sites (nmma.nic.in, ignca.gov.in, UNESCO) block bots or time out.

### 7.3 Map rendering

| Concern | Today | Proposal |
|---|---|---|
| Point count | 47 DOM markers | 129 features at 110 distinct points now, about 100 sites once neighbours are grouped, 300–400 points with the gap layers |
| Dense areas | None | Sanchi and Udayagiri are 7 km apart and Eran and Badoh–Pathari 19 km apart; the whole Vidisha group (Sanchi, Udayagiri, Eran, Ramgarh, Badoh–Pathari) spans about 80 km and holds 18 entries. Use a GeoJSON source with `cluster: true`, drawn as WebGL circle and symbol layers. Keep DOM markers for cities and the selected site so they keep the web fonts. Expand clusters on click, and spread out (spiderfy) features that share a site's point |
| Labels | DOM, web fonts | Symbol layers need glyph PBFs. Generate them for Anek/Tiro with a font-to-PBF tool, or keep labels as DOM for the top N visible sites only. Prototype both |
| Close zoom | `MAX_ZOOM = 10`, no detail beyond | Site exploration needs zoom 14–16. Option: a keyless vector basemap (OpenFreeMap, OSM data) that appears only above zoom 10, with boundary layers removed. Its OSM boundaries draw India's borders the way India's map rules forbid, so hide them; see the prior-art survey. Or satellite imagery for the site view, with licences checked |
| Time filtering | None | `setFilter` on `from`/`to` with a slider. Follow OpenHistoricalMap's decimal-year convention |
| Selection URL | `?place=<city>` | Add `/site/<slug>` routes, built ahead of time with `generateStaticParams`, each with its own `opengraph-image`. Clicking on the map updates the URL client-side. Keep `?place=` for cities, or migrate them too. Read the bundled Next 16 docs first (`cacheComponents` is on) |
| Accessibility | Keyboard to markers, focus management | Clusters must be reachable by keyboard. Offer a **list view** of the filtered sites: it doubles as the accessible alternative and an SEO surface |

### 7.4 Site card layout

```
┌──────────────────────────────────────┐
│ उदयगिरि · Udayagiri                  │  ancient name (Devanagari · IAST)
│ Cave 6 and the Sanakanika dedication │  feature name
│ Vidisha, Madhya Pradesh  [Gupta]     │  place + polity badge
│ [Gupta year 82 → about 401 CE · inscription]   │  date chip (tap = how we know)
├──────────────────────────────────────┤
│ [photo, credit line + licence]       │
│ Summary (what you'd see)             │
│ Who built it · Why it matters        │
│ ▸ The evidence  (inscription text, debate) │
│ ▸ Also on this hill (5 more)         │
│ ▸ Visit                              │
│ Sources (3) · Report an error        │
└──────────────────────────────────────┘
```

---

## 8. Build plan

Each phase ends with something you can open and check.

| Phase | Scope | Exit check |
|---|---|---|
| **0. Decisions** | Answer section 10 | Decisions recorded at the top of this file |
| **1. Data foundation** | Import script and `raw.json`; schema; draft `content/sites/*` grouped by site; verification notes attached; Wikidata and Commons enrichment cache; validation tests | `bun test` passes. Every record has `review.status`. Report: N imported, N with notes |
| **2. Review build** (private) | Site layer with clustering, a basic card, filters by kind, tradition and polity, and `?review=1` mode (see 9) | You can work through every record on the map and in the list |
| **3. Public MVP** | Card polish, date chips, `/site/<slug>` pages with preview images, list view, credits for images, "Report an error" | Only `verified` records ship. Accessibility pass (keyboard, contrast, reduced motion) |
| **4. Time and stories** | Timeline slider with reign bands; 2–3 stories; ancient names on city cards | Each story is reviewed against sources like a card |
| **5. Beyond buildings** | P0/P1 gap layers: capitals, the major inscriptions, hoards and museums, Faxian's route, the Allahabad pillar's political geography as a gradient | Same verification standard |
| **6. Open and visit** | GeoJSON download, `llms.txt`, visit info, itineraries | — |

---

## 9. Your verification and editing workflow

You said you'll verify and correct the information on the map. Proposed flow:

1. Every record starts as `imported`, with the fact-check's findings in `review.notes` and the evidence URLs linked.
2. Open the map with `?review=1`. Each mark shows a status ring: grey for imported, amber for needs-check or disputed, green for verified. The card shows:
   - the friend's original text next to the current text
   - the fact-check notes
   - every source link
   - a button that copies the record's file path
3. Edit `content/sites/<slug>.md`: change fields, set `review.status: verified`, and add your initials and the date. Commit. The git history is the audit trail.
4. The production build includes only `verified` records, or `disputed` ones with their debate shown. Imported material can't leak out unreviewed.

An optional later step is an in-browser edit form that writes back through a GitHub pull request. That's more work, and it's only worth it if people other than you will review.

---

## 10. Decisions needed from you

Where I have a recommendation it's marked **Rec**.

| # | Question | Options | Rec |
|---|---|---|---|
| D1 | **What counts as "Gupta period" on the map?** | (a) imperial Gupta and feudatories only, about 320–550; (b) plus contemporaries (Vakataka, Aulikara, Huna, Licchavi) with badges; (c) also continuity items up to about 700 and Later Guptas; (d) everything in the catalogue | **(c)**, with strong visual and verbal distinction. Default the filter to (b), and let users widen it |
| D2 | **Time window for the slider** | 300–600 / 300–700 / 250–750 | 300–700, with 320–550 highlighted |
| D3 | **Mundeshwari and other public-claim sites** | Show only scholarly dating / also state the popular claim (for example "108 CE") as a claim | Name the popular claim once as a claim and give the evidence. Users will arrive with it |
| D4 | **"Golden age" framing** | Avoid entirely (the current writing guide lists it among phrases to avoid) / use it in the title only / use it freely | Keep the ban in the body text. You used "glory of that period": a title such as "The Gupta World" carries that without the contested label. Your call |
| D5 | **Sites outside India** (Kahu jo Daro in Pakistan, 5 in Bangladesh, Changu Narayan in Nepal) | Include / exclude | Include. The period had no modern borders, and Gupta mode hides them by default |
| D6 | **Modern borders in Gupta mode** | Off by default with an optional toggle / always on | Off by default. The toggle uses the existing Survey of India-checked DataMeet boundary |
| D7 | **Where your edits live** | Markdown/YAML in git (rec) / TypeScript / Google Sheet + sync | Files in git |
| D8 | **Udayagiri cave numbering** | Cunningham/Siddham (Virasena = Cave 8) / ASI signboards / show both | Siddham, with the ASI number where it differs |
| D9 | **Unlocatable entries** (113 Makanganj; 116 Shankargarh approximate; 040 Ajaigarh unidentified) | Drop / list in an "unlocated" tray / approximate pin with a halo | An unlocated tray for 113 and 040; a halo pin for 116 |
| D10 | **Duplicate risk: 040 Ajaigarh** may be the Nachna pair (Nachna lay in the old Ajaigarh State) | Keep / merge / hold | Hold until identified |
| D11 | **Renames** | 039 → "Bhumara memorial pillar of Śivadāsa"; 116 drop "early tower" (Banerji says the tower is 10th–11th century) | Accept both |
| D12 | **Images** | Commons only / also seek AIIS and ASI permission for better photos | Commons for launch; ask AIIS later for key sites |
| D13 | **Scope of the next build** | Architecture only first / architecture plus P0 gap layers | Architecture plus the P0 gap layers. A map with no Pataliputra and no Allahabad pillar would miss what lay visitors are looking for |
| D14 | **Credit the friend?** | Name them as the catalogue's compiler on the About page / keep anonymous | Ask them |
| D15 | **Ajanta and other contested chronologies** | Follow one scholar (Spink) / show the debate in a sentence | Show the debate: the date chip gives the range, and the note names both positions |
| D16 | **Entries the evidence moves out of the period** (073 Bangarh, 074 Chandraketugarh, 070 Bakraur if unconfirmed) | Drop / keep as "once thought Gupta" teaching examples | Drop from the map. List them on the About page under "once attributed to the Guptas", which is honest and interesting |
| D17 | **Licence for the published dataset** | CC BY-SA 4.0 (required if it includes Siddham-derived records) / CC BY 4.0 for our own records only, Siddham kept as a separate layer | One dataset under CC BY-SA 4.0. It's simplest, and it matches Siddham and most Commons images |

---

## 11. Open questions I could not settle

- **070 Bakraur:** whether any Gupta phase exists. Needs the ASI's *IAR 1973–74*, which was unreachable.
- **075 Baigram:** where the "Siver mandap" mound is. A rough estimate is 25.298, 89.030, about two miles NE of Hili station; not checked on the ground.
- **092 Mansar Hidimba Tekdi:** no separate published point. 091's excavation site is 21.39634, 79.27813.
- **083 Kashipur:** the September 2026 news report of new finds couldn't be opened.
- **Bibliography code GUJ:** points to the same PDF as KD (Krishna Deva), so the link or the title is wrong. The Khambhalida source link (gujarattourism.com) is dead (404).
- **Ajanta (093–096):** present Spink's short chronology (about 460–480) as one view alongside Bakker, Shastri and others, who extend the work into the 6th century? This is decision D15.
- **Baraho (114):** which Baraho the source's field map shows. It needs the BAR paper's map 1.
- **Sanchi pillar 34:** Wikipedia says its capital is lost; the catalogue implies it survives. Check Marshall's *Guide*.
- **Aphsad (018):** a second coordinate, 1.1 km WNW, from a Google listing. Needs a field or satellite check.
- **Kushinagar (059):** the claim that "the ASI's 1908–09 report" compared plinth mouldings with Bhitargaon wasn't found.
- **UNESCO page:** it blocks automated fetching. It was read through a fetch service, and the coordinate comparisons rest on that copy.

---

## 12. How this guide was checked

You asked that nothing be invented. Every factual claim here comes from one of three places:

1. **The catalogue itself.** Every statement about what the catalogue says was compared with its converted text, and the catalogue's own wording is quoted where it matters. That check changed four rows: 070, 073, 074 and 085 had overstated what the catalogue claims. 086, 097 and 085 were moved to "minor" because the catalogue already calls their dates debated.
2. **Computation from the catalogue's data.** Counts, shared coordinates and distances were re-run with a script. That caught four mistakes of mine:
   - the number of entries sharing a coordinate (26, not 34)
   - entries without images (16, not 18)
   - the share dated to the 7th century or later (one in six, not a quarter)
   - the Vidisha group's span (about 80 km, not "within 50 km")
   
   An illustrative distance, "60 km from Kanpur", was also wrong: it is 27 km.
3. **Web sources.** After the first research pass, three independent audits re-opened the sources for 62 claims: 20 from the error table, 25 from the gap layers and 17 from prior art and data.

   | Audit | Supported | Partly | Contradicted |
   |---|---|---|---|
   | Error table | 16 (+1 corrected) | 3 | 0 |
   | Gap layers | 17 (+1 existence check) | 7 | 0 |
   | Prior art and data | 12 | 5 | 0 |

   Every "partly" was fixed above. The fixes:
   - jiangshan-map's figures (v1.0 had 164 snapshots and 1,382 cities)
   - the Met's quote ("effective *colonial* control")
   - Siddham's host (the Royal Asiatic Society)
   - usaciv, which does state its gaps
   - IAST coverage in both fonts (ḹ is missing)
   - the "Poona" plates, which belong to Wardha district
   - Siddham's numbering, which isn't purely Gupta
   - dates now marked as estimates: Chandragupta II's silver, the Kshatrapa conquest, Sondani
   - Koteshwar's date, which comes from art historians, not the excavators
   - the Chandraketugarh dating, on which ASI sources disagree
   - the "Harshadatta plates" article, now called unverified rather than fabricated

**What is not independently re-checked.** The detailed rows in `docs/research/` beyond those 62 claims rely on the first research pass. Each row there cites the page it came from, and anything that pass could not confirm is marked "unverified". Treat those rows as leads with sources attached, and check them during your review (section 9). Recommendations, proposals and design choices in sections 6–10 are judgement, not fact, and are written as such.

