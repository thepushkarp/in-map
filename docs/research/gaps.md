# Gap analysis: what a public Gupta-period map needs beyond "Architecture of the Gupta Age"

Prepared 29 November 2026 for the in-map project. Inputs read: `doc/entries.json` (129 entries), `doc/front-matter.md`, `data/cities.ts` (50 cards; 21 carry a Gupta-related `significance`).

## How to read this report

- **Priority.** P0 = must have at launch; P1 = strong second wave; P2 = nice to have / needs more research.
- **Coordinates** are `lat, lon` (decimal degrees). Each gives its source and precision:
  - `SID` = Siddham object record (findspot coordinate published by the ERC "Beyond Boundaries" team; usually site- or village-level, sometimes a Wikimapia point). Verified by scraping `https://siddham.network/object/obNNNNN/` on 29 Nov 2026.
  - `WP` = Wikipedia page coordinate via the MediaWiki API (town or site centroid; ±1–3 km unless stated).
  - `CAT` = coordinate already in the catalogue (`entries.json`).
  - `CITY` = coordinate already in `data/cities.ts`.
  - `PUB` = coordinate printed in a cited publication.
  - `—` = no coordinate verified in this pass; do not map until one is sourced.
- **Location confidence**: High (findspot or monument known to the site), Medium (town/region known, exact spot not), Low (identification itself disputed).
- "Verified" means I opened the URL given and saw the claim. Where I only saw a search snippet I say so. Nothing here should go to production copy without the writing-guide pass and PC's review, in the same way as `docs/city-sources.md`.

## Headline findings

1. **The catalogue already carries most inscribed *monuments*** (Eran, Bhitari, Bihar Sharif, Kahaum, Supia, Mehrauli, Mathura pillar, Udayagiri, Junagadh/Sudarshana, Mandasor group, Gangdhar, Tumain, Indor, Gunaighar, Baigram, Gwalior, Sondani, Bilsar, Changu Narayan). What it lacks is everything **portable or non-architectural**: copper-plate charters, seals, coins and hoards, sculpture as objects, texts and people, travellers, and political geography.
2. **The single biggest omission is the Allahabad (Prayagraj) pillar** and its list of kings. The front matter deliberately excludes it from the tally ("earlier pillar"), so no entry exists, though `cities.ts` (Prayagraj, Kanchipuram, Dispur) already leans on it. P0.
3. **A ready-made, openly licensed inscription layer exists.** Siddham (siddham.network) has about 215 Gupta-horizon inscriptions (IN00001–IN00215), including Vakataka, Parivrajaka/Uchchakalpa, Aulikara, Huna, Maukhari and Later Gupta records, and its object pages carry findspot coordinates (198 object records scraped, ~170 with coordinates). The EpiDoc archive is on Zenodo under **CC BY-SA 4.0**. 106 of those findspots are more than 3 km from any catalogue entry, i.e. genuinely new map points (list in Layer 3).
4. **No trustworthy polygon dataset exists for empire extent.** aourednik/historical-basemaps (GPL-3.0) has a "Gupta Empire" polygon for 400 and 500 CE that puts Ajanta and Ramtek (Vakataka), Guwahati (Kamarupa, a tributary) and Sialkot (Mihirakula's capital c. 515–540) inside the empire, and in 500 CE still includes Gujarat and Malwa with no Huna presence. Schwartzberg's atlas (DSAL) is scholarly but all rights reserved. Recommendation: do not draw a hard border; map evidence points (dated inscriptions, coins) per reign, with an optional soft "sphere" hull.
5. **Several popular "facts" in sources are wrong or contested**, and the map should not repeat them: Wikipedia's Kalighat article calls Kalighat the largest Gupta hoard (Bayana, 1,821 recovered coins, is larger); the Sultanganj Buddha is radiocarbon-dated to about 600–650 and may be post-Gupta; Taregna's Aryabhata "observatory" has no archaeological support; at least one 2026 web article (a "dot-matrix encryption" in "Harshadatta copper plates") has no scholarly record and should be treated as unverified. See "Source hazards".

---
## Layer 1. Political geography

### 1a. Capitals, royal seats and major cities

Of these, Prayagraj, Ayodhya, Mathura, Ujjain, Vidisha, Patna (Pataliputra) and Kanchipuram already exist as modern-city cards; the gap is an *ancient-place* layer with ancient names, period roles and evidence, decoupled from modern city cards.

| Name | Type | Coords (source, precision) | Date | Why it matters | Loc. conf. | Key source | Pri |
|---|---|---|---|---|---|---|---|
| Pataliputra / Kusumapura (Patna) | capital | 25.6125, 85.1283 (WP, ancient-city centroid); Kumrahar 25.5989, 85.1847 (WP/CAT 066) | 4th–5th c. | Generally regarded as the Gupta capital; Faxian stayed ~3 years; Aryabhata names Kusumapura | Medium (city known; palace not) | Legge tr. Faxian ch. XXVII, XXXVI https://archive.org/download/arecordofbuddhis02124gut/2124.txt | P0 |
| Ayodhya / Saketa | city, possible royal seat | 26.799, 82.199 (CITY) | 5th c. | Karamdanda linga (GE 117) names Brahmins of Ayodhya; Faxian's Sha-che, which Legge follows Cunningham in equating with Saketa | Medium; Saketa=Ayodhya debated (see cities.ts note 11) | Siddham IN00025; Legge ch. XIX note 1 | P1 |
| Ujjayini (Ujjain) | Kshatrapa capital; possible Gupta secondary seat | 23.18, 75.785 (CITY) | after c. 397–409 | Western Kshatrapa capital taken by Chandragupta II; "second capital" is an inference | Medium | Chandragupta II, Wikipedia https://en.m.wikipedia.org/wiki/Chandragupta_II (dates 397–409 from coin evidence) | P0 |
| Prayaga (Prayagraj) | sacred confluence; pillar site | 25.4311, 81.8750 (SID OB00001, the pillar in the fort) | 4th c. | Allahabad prashasti | High | https://siddham.network/object/ob00001/ | P0 |
| Vidisha / Besnagar | regional city | 23.5408, 77.8010 (SID OB00005, Besnagar/Durjanpur) | c. 370s–400 | Ramagupta's Jain image inscriptions (the only epigraphs of Ramagupta) | High | https://siddham.network/inscription/in00005/ | P0 |
| Airikina (Eran) | provincial centre | 24.0938, 78.1727 (CAT 029) | 4th–6th c. | Named in Samudragupta's Eran stone; seat of Gupta governors; Huna conquest | High | Siddham IN00002 | in CAT; add place record P1 |
| Mathura | city, art centre | 27.4925, 77.6736 (WP) | 4th–6th c. | Year-61 pillar; sculpture workshops | High | CAT 051 | in CAT/CITY |
| Kaushambi | city | 25.3390, 81.3929 (WP) | 4th–6th c. | Ghoshitarama (CAT 060); Faxian mentions it; Toramana seal reported (Wikipedia, Toramana, unverified primary) | High | https://en.wikipedia.org/wiki/Toramana | P1 |
| Valabhi (Vala) | Maitraka capital | 21.8878, 71.8795 (WP) | from c. 475–500 | Maitraka dynasty founded by a Gupta general (senapati Bhatarka); gap: no Gujarat political centre in catalogue | Medium | WP coordinate only; Maitraka history to be sourced (not verified this pass) | P1 |
| Nandivardhana (Nagardhan) | Vakataka (eastern branch) capital | 21.3370, 79.3156 (PUB: Shah et al., Man & Environment 2026, "21°20'13.4"N; 79°18'56.3"E") | late 4th–5th c. | Excavations 2015–18 found two clay sealings of Prabhavatigupta, linking site to Nandivardhana | High | http://manandenvironment.org/images/ispqs/6.pdf ; https://indianexpress.com/article/india/1500-year-old-sealing-unearthed-near-nagpur-reveals-power-of-vakataka-queen-6231089/ | P0 |
| Pravarapura (Pavnar/Paunar) | Vakataka capital (Pravarasena II) | — (not verified) | 5th c. | Later Vakataka seat; no coordinate verified | Medium | to source (Bakker 1997) | P2 |
| Vatsagulma (Washim) | Vakataka western-branch seat | 20.1, 77.15 (WP); Washim plates findspot 20.0998, 77.1487 (SID OB00163) | 4th–5th c. | Branch that patronised Ajanta | High | https://siddham.network/object/ob00163/ | P1 |
| Dashapura (Mandsaur) | Aulikara capital | 24.072, 75.069 (WP) | 5th–6th c. | Already the setting of CAT 120–124 | High | CAT | add place record P1 |
| Pundravardhana (Mahasthangarh) | bhukti (province) seat | 24.9611, 89.3428 (WP) | 5th–6th c. | Damodarpur plates name the Pundravardhana-bhukti and its uparika governor | Medium | https://whatisindia.com/inscriptions/earlyguptakings/theguptainscriptions133.html | P0 |
| Kanyakubja (Kannauj) | Maukhari seat | 27.0564, 79.9190 (WP); seal-matrix findspot 27.0325, 79.9475 (SID OB00138) | 6th c. | Maukhari rivals of the Later Guptas | Medium | Siddham IN00151 | P2 |
| Pushkarana (Pokharna, Bankura) | seat of Chandravarman | Susunia inscription 23.3974, 86.9946 (SID OB00114) | 4th c. | Susunia rock names Chandravarman of Pushkarana; often linked to the Chandravarman of the Allahabad list | Medium (identification of king debated) | https://siddham.network/object/ob00114/ | P1 |
| Banavasi | Kadamba capital | 14.5341, 75.0177 (WP) | 4th–6th c. | Kadambas married daughters into the Gupta family (Talagunda) | High | see 1b | P2 |
| Sakala (Sialkot) | Alchon Huna capital | 32.4925, 74.5311 (WP) | c. 515–540 | Xuanzang names it Mihirakula's capital | Medium | https://en.wikipedia.org/wiki/Sagala ; Litvinsky, UNESCO History of Civilizations of Central Asia III https://podgorski.com/assets/documents/vol_III_silk_road_the_hephthalite_empire_BIS.pdf | P1 |
| Anuradhapura | capital of Meghavarna (Sri Lanka) | 8.335, 80.4108 (WP) | 4th c. | Sri Lankan embassy to Samudragupta for a monastery at Bodh Gaya (per Xuanzang) | High | https://en.wikipedia.org/wiki/Samudragupta | P1 |

### 1b. Provinces, feudatories and contemporary powers (as point-based "realms", not polygons)

| Realm | Seat / anchor point (coords, source) | Date | Evidence | Pri |
|---|---|---|---|---|
| Vakatakas (Nandivardhana & Vatsagulma branches) | Nagardhan 21.3370, 79.3156 (PUB); Washim (SID) | c. 250–500 | ~45 Vakataka charters on Siddham (IN00155–IN00200) incl. Prabhavatigupta's Pune, Riddhapur and Miregaon charters | P0 |
| Western Kshatrapas | Ujjain (CITY); Junagadh (CAT 127) | to c. 388/397 | Last dated Rudrasimha III coins Saka 310 or 319 = 388/397; Chandragupta II's Kshatrapa-type silver dated GE 90 = 409–410 (Altekar, cited by Shelat) https://jainqq.org/explore/006798/47 | P0 |
| Aulikaras of Dashapura | Mandsaur | 5th–6th c. | Balogh, *Inscriptions of the Aulikaras* (2019), already in bibliography as AU | in CAT; realm label P1 |
| Maukharis | Kannauj; Barabar/Nagarjuni caves (SID OB00139, OB00141) | 6th c. | Haraha inscription of Isanavarman's family (SID IN00142; findspot 26.4230, 80.5234) | P1 |
| Maitrakas | Valabhi | late 5th–8th c. | NM Delhi Gupta gallery notes Maitraka continuation https://www.nationalmuseumindia.gov.in/en/gupta-art | P1 |
| Parivrajakas and Uchchakalpas | Khoh 24.3658, 80.7191 (SID OB00070) | GE 156–214 | 17 charters dated in the Gupta era (SID IN00077–IN00093) | P1 |
| Alchon Hunas (Toramana, Mihirakula) | Kura 32.5286, 72.2225 (SID OB00092, Salt Range, Pakistan); Sanjeli 23.0597, 73.9742 (SID OB00094) | c. 490–540 | Kura and Sanjeli are not in CAT; Eran boar and Gwalior are | P0 |
| Kadambas | Talagunda (coordinate not verified) | 455–470 | Talagunda pillar: Kakusthavarman's daughters married to "the Guptas and others" (Kielhorn, EI 8) https://en.wikipedia.org/wiki/Talagunda_pillar_inscription | P2 |
| Pallavas of Kanchi | Kanchipuram (CITY) | 4th–6th c. | Vishnugopa in Allahabad list | in CITY |
| Licchavis of Nepal | Changu Narayan (CAT 081) | 464 | Manadeva pillar | in CAT |
| Kamarupa, Davaka, Samatata, Nepala, Karttripura (frontier states) | Guwahati 26.1722, 91.7458 (WP, for Kamarupa); others region-only | 4th c. | Allahabad list "frontier kingdoms"; Samatata WP centroid 23.5, 91.0 is a regional placeholder | P1 |
| Later Guptas of Magadha | Aphsad (CAT 018); Mandar Hill 24.8412, 87.0354 (WP); Deo-Baranark (SID 25.2499, 84.4595) | 6th–8th c. | Siddham IN00208–IN00215 | P1 |
| Traikutakas (western Deccan) | Elephanta, Morabandar (CAT 103 vicinity) | 5th c. | 2026 ASI find of a copper plate of Maharaja Indrasena, founder, at Elephanta https://theprint.in/india/rare-copper-plate-inscriptions-found-during-excavations-at-elephanta-island-near-mumbai-asi/2974061/ (preliminary, unpublished) | P2 |

### 1c. Data for empire extent over time: what exists and how reliable

| Dataset | What it is | Licence | Assessment |
|---|---|---|---|
| Schwartzberg, *A Historical Atlas of South Asia* (DSAL, 2nd impr. 1992) plate III.D "The Gupta-Vakataka Age, c. A.D. 300–500" and "Cultural sites of the Classical Age, c. 300–700", "Monuments of South Asia, 4th–7th c." | Scholarly reference maps, raster (IIIF/Mirador) | "No part of this atlas may be ... reproduced" without permission (all rights reserved, J. E. Schwartzberg) | Best scholarly reference to *check against*; cannot be traced or redistributed without permission. https://dsal.uchicago.edu/reference/schwartzberg/bootstrap_index.html |
| aourednik/historical-basemaps `world_400.geojson`, `world_500.geojson`, `world_600.geojson` | Global polygons, `BORDERPRECISION`=1 (approximate) for all South Asian features | GPL-3.0 | **Not fit for purpose.** My point-in-polygon test (29 Nov 2026): 400 CE "Gupta Empire" contains Ajanta and Ramtek (Vakataka), Guwahati (Kamarupa), Sialkot and Junagadh (before the c. 409 conquest). 500 CE still contains Malwa, Gujarat and Sialkot with no Huna polygon, and Valabhi as Gupta. 600 CE labels Pataliputra "Shaskanka" (sic) and has "Chauhans" in Rajasthan (anachronistic). Repo README itself says verify before academic use. https://github.com/aourednik/historical-basemaps |
| worldhistory.org "Extent of the Gupta Empire, 320–550 CE" | Single raster | per-image licence | One-period blob; no time steps |

**Recommendation.** Build extent from evidence, not polygons: a time-sliced point layer of dated royal inscriptions and coin findspots per reign (Siddham gives most of these), plus a softly shaded, explicitly labelled "approximate sphere of authority" hull per reign generated from those points, with tributaries (Allahabad frontier states) and allies (Vakatakas) drawn differently from directly ruled areas. Offer Schwartzberg as an external "compare with" link.

---
## Layer 2. Samudragupta's Allahabad (Prayagraj) prashasti: a "campaign" layer

**Anchor object.** Allahabad pillar, in the Allahabad Fort: 25.4311, 81.8750 (SID OB00001, Survey of India sheet 63G15). Text by Harishena; Siddham IN00001 (Balogh); Fleet CII III no. 1. Siddham records it as possibly posthumous (Indoskript dates the record c. 380–415, uncertain). The pillar is an earlier (Ashokan) shaft, possibly moved from Kaushambi. **Visitability:** it stands inside an Army-held fort; public access is restricted (I did not find an official statement in this pass; confirm before calling it visitable). P0.

**What the text gives.** Five groups of rulers, each with a different relationship (from the summary of identifications at https://en.wikipedia.org/wiki/Samudragupta, which cites the standard literature: Fleet, Raychaudhuri, Tej Ram Sharma, Ashvini Agrawal, Bakker; not independently re-verified against each scholar):

### 2a. Dakshinapatha: 12 kings "captured and released" (grahana-moksha-anugraha)

| King & kingdom | Proposed location(s) | Coords (source) | Consensus | Pri |
|---|---|---|---|---|
| Mahendra of Kosala | Dakshina Kosala (Chhattisgarh/W. Odisha) | region only | Good (region) | P0 (region) |
| Vyaghraraja of Mahakantara | Bastar–Kanker forests, or Jeypore forest | region only | Weak | P1 |
| Mantaraja of Kurala | Kolleru lake area / Kolada (Bhanjanagar) / Cherla (Telangana) | — | Disputed | P2 |
| Mahendragiri of Pishtapura | Pithapuram, Andhra Pradesh | 17.1167, 82.2667 (WP) | Good | P0 |
| Svamidatta of Kottura | Kotturu, Srikakulam (alternatives exist) | — | Medium | P1 |
| Damana of Erandapalla | Errandapali / Yendipalli / Endipalli (three candidates) | — | Disputed | P2 |
| Vishnugopa of Kanchi | Kanchipuram (Pallava) | 12.835, 79.70 (CITY) | Good | P0 (in CITY) |
| Nilaraja of Avamukta | uncertain (Godavari region?) | — | Weak | P2 |
| Hastivarman of Vengi | Pedavegi, Andhra Pradesh (Shalankayana) | 16.7708, 81.1039 (WP) | Good | P0 |
| Ugrasena of Palakka | Palakkada (Pallava viceroyalty) or Pakkai (Nellore) | — | Disputed | P2 |
| Kubera of Devarashtra | Kalinga coast (Yelamanchili taluka proposed) | — | Medium | P1 |
| Dhananjaya of Kusthalapura | Kolanupaka (Telangana) or a tract in Dakshina Kosala | — | Disputed | P2 |

### 2b. Aryavarta: kings "violently uprooted"

Rudradeva, Matila, Nagadatta, Chandravarman, Ganapatinaga, Nagasena, Achyuta(-nandin), Balavarman. Only a few have usable anchors: **Nagasena** (Padmavati = Pawaya, CAT 011), **Ganapatinaga** (coins at Padmavati, Vidisha, Mathura), **Achyuta** (Ahichchhatra, CAT 013/063), **Chandravarman** (Susunia, SID OB00114, if the identification holds). Rudradeva, Matila, Nagadatta and Balavarman have no agreed location. P1 for the four anchored names, as "probable seat" points; others in a text panel only.

### 2c. Forest kingdoms (atavika-rajya)
Not named individually. Parivrajaka charters mention "eighteen forest kingdoms" in central India (Khoh region). Represent as a shaded zone label with low confidence, not points. P2.

### 2d. Frontier states (pratyanta) paying tribute
Samatata (SE Bengal), Davaka (Assam), Kamarupa (Assam; Guwahati CITY), Nepala (Kathmandu valley), Karttripura (probably Kumaon/Garhwal; the Kartarpur, Punjab view is rejected per the same summary). Region-level only. P0 as region labels (already referenced in the Dispur card).

### 2e. Tribal republics (gana)
Malavas (Nagar, Rajasthan = Karkota-nagara; CAT 046 is Nagari/Madhyamika, a different site, so do not conflate), Arjunayanas (Mathura region coins), Yaudheyas (Sutlej–Yamuna; note the Bijayagadh/Bayana Yaudheya inscription SID OB00098, 26.8878, 77.2411), Madrakas (Ravi–Chenab), Abhiras, Prarjunas, Sanakanikas (Udayagiri: the Sanakanika feudatory of Cave 6, CAT 022), Kakas (Sanchi hill area?), Kharaparikas. P1 as region labels; Sanakanikas and Yaudheyas can be points.

### 2f. Distant powers claiming "self-surrender, gifts of maidens, requests for charters"
Daivaputra-Shahi-Shahanushahi (Kushan/Kidarite/Sasanian readings all proposed), Shaka-Murundas (Western Kshatrapas?), Saimhalaka (Meghavarna of Sri Lanka, who sought permission for a monastery at Bodh Gaya), "all island dwellers" (possibly SE Asia; no evidence of subordination). These are diplomatic claims in a eulogy, not conquests. P1, styled as arrows of "claimed homage".

**Feasibility.** High for a layer with three visual classes: (1) points with good identifications (Pithapuram, Vengi, Kanchi, Padmavati, Ahichchhatra, Susunia); (2) region labels (Kosala, frontier states, ganas); (3) a text-only list for the unlocatable. Do *not* draw a campaign route: the inscription gives no itinerary, and arrows imply an order the text does not state. Each item needs a `confidence` field and an "other proposals" field. The rhetoric is a court eulogy; cards should say "the eulogy claims".

---

## Layer 3. Inscriptions not tied to buildings

### 3a. What the catalogue already covers
Inscribed monuments: 020 Bhitari, 021–025 Udayagiri, 026 Sanchi pillars, 030–032 Eran, 038 Sondani, 039 Bhumara, 042 Bayana/Bijayagadh pillar, 048 Bihar Kotra, 049 Supia, 050 Mehrauli, 051 Mathura pillar, 052 Bilsar, 053 Kahaum, 064 Bihar Sharif, 075 Baigram, 081 Changu Narayan, 119–129 (Gangdhar, Mandasor x3, Chhoti Sadri, Risthal, Tumain, Indor, Junagadh, Gwalior, Gunaighar).

### 3b. Major Gupta-horizon inscriptions missing from the catalogue (with findspot, repository, Siddham ID)

Repository given only where I saw it stated; "—" means not verified.

| Inscription | Date | Findspot coords (SID) | Repository | Why it matters | Siddham | Pri |
|---|---|---|---|---|---|---|
| Allahabad prashasti of Samudragupta | c. 350–380 (posthumous?) | 25.4311, 81.8750 | in situ, Allahabad Fort | list of kings; core text | IN00001 | P0 |
| Eran stone of Samudragupta | 4th c. | 24.0897, 78.1644 | — (Indian Museum Kolkata per standard literature; not verified) | earliest Gupta record at Eran; "Airikina" | IN00002 | P0 |
| Nalanda and Gaya copper plates of Samudragupta | regnal-year dates; often regarded as later forgeries (check revised CII III) | Nalanda 25.1367, 85.4439; Gaya 24.7942, 84.9989 | — | good teaching case on forgery | IN00003–04 | P2 |
| Vidisha Jain image inscriptions of Ramagupta (3) | late 4th c. | 23.5408, 77.8010 | State Museum, Bhopal (SID) | only epigraphic proof of Ramagupta | IN00005–07 | P0 |
| Sanchi railing inscription of Chandragupta II's officer Amrakardava | GE 93 = 412–413 | 23.4794, 77.7397 | in situ (Great Stupa railing) | dated record of Chandragupta II in Malwa | IN00012 | P0 (attach to Sanchi; CAT has temple, not railing) |
| Mathura stone inscription of Chandragupta II | c. 380–415 | 27.4926, 77.6739 | — | genealogy fragment | IN00013 | P2 |
| Gadhwa donations 1–6 | GE 98–148 for the dated ones (Siddham titles) | 25.2262, 81.586 | — (Lucknow State Museum per older lit., not verified) | sattra (alms-house) endowments | IN00010–11, 21, 30, 58–59, 63 | P1 (CAT 054 covers site) |
| Basarh clay seals of Dhruvasvamini and Ghatotkachagupta | early 5th c. | 25.9777, 85.1324 | — | queen's seal; administrative seals of Tirabhukti | IN00016, IN00031 | P0 (Vaishali seals) |
| Dhanaidaha copper plate | GE 113 = 432–433 | 24.2335, 89.1167 (Bangladesh) | — | earliest Gupta plate from Bengal (Banglapedia) | IN00023 | P0 |
| Karamdanda linga inscription | GE 117 | 26.6741, 82.0166 | — | names Ayodhya Brahmins | IN00025 | P1 |
| Damodarpur plates 1–5 | GE 124, 128, 163, [lost], 224 | 25.5051, 88.7111 (Dinajpur, Bangladesh) | Varendra Research Museum, Rajshahi (Sen 1942; Fleet/whatisindia No. 38) | Pundravardhana-bhukti administration, land sales | IN00026, 28, 44, 46, 56 | P0 |
| Mankuwar and Govindnagar Buddha image inscriptions | reign of Kumaragupta I | 25.2999, 81.8101; 27.5156, 77.6639 | — | dated Buddha images | IN00029, IN00073 | P1 |
| Baigram, Jagadishpur, Kalaikuri-Sultanpur plates | reign of Kumaragupta I (Baigram GE 128 per CAT) | 25.2961, 89.0269 (CAT 075); 24.5067, 88.9222; 24.8100, 88.9297 | Varendra Research Museum (Kalaikuri, Sen 1942; Siddham place page) | north Bengal land sales | IN00061, 62, 74 | P1 |
| Paharpur plate | GE 159 = 479 | 25.0308, 88.9764 (Bangladesh) | — | Jain vihara of Guhanandin; CAT 129-adjacent note only | IN00065 | P0 (CAT front matter mentions, no entry) |
| Sarnath Buddha image inscriptions (Kumaragupta II, Budhagupta) | late 5th c. | 25.3725, 83.0250 | Sarnath Museum (standard; not verified) | dated Sarnath images | IN00039, 41, 42 | P0 (with sculpture layer) |
| Varanasi pillar of Budhagupta | late 5th c. | 25.3261, 83.0356 | — | | IN00043 | P2 |
| Nalanda seals (Budhagupta, Narasimhagupta, Kumaragupta II, Vishnugupta, Vainyagupta) | late 5th–6th c. | 25.1350, 85.4431 | Nalanda Museum (not verified) | later Gupta genealogy rests on these | IN00038, 49, 51–54, 57 | P1 |
| Bhitari seal of Kumaragupta II | late 5th c. | 25.5636, 83.2883 | — | | IN00055 | P2 |
| Shankarpur plate of Harivarman | dated in Gupta era (year not checked) | 24.1014, 81.8761 | — | Gupta era in Sidhi | IN00067 | P2 |
| Kura stone of Toramana | c. 495–500 | 32.5286, 72.2225 (Salt Range, Pakistan) | Lahore Museum (Wikipedia, Toramana) | Huna ruler funding a Buddhist vihara | IN00101 | P0 |
| Sanjeli plates (3) of Toramana's time | c. 500 | 23.0597, 73.9742 (Gujarat) | — | Huna rule in Gujarat | IN00103–05 | P1 |
| Tusham rock inscription | 4th–5th c. | 28.8712, 75.9098 (Haryana) | in situ | Vaishnava hermitage, NW frontier | IN00111–15 | P1 |
| Badva yupas (Maukhari) | 3rd c. (Krita era) | 25.1549, 76.2969 | — | pre-Gupta; context only | IN00135–39 | P2 |
| Nandapur plate | GE 169 = 488–489 | 25.2683, 86.2447 (Munger) | — | | IN00133 | P2 |
| Faridpur, Ghagrahati, Kotalipada, Mallasarul plates | 6th c. | 23.599, 89.827 etc. | — | post-Gupta Vanga kings using Gupta forms | IN00128–34 | P2 |
| Haraha inscription (Maukhari) | mid-6th c. | 26.4230, 80.5234 | — | Maukharis vs Andhras, Sulikas, Gaudas | IN00142 | P1 |
| Barabar/Nagarjuni cave dedications of Anantavarman | 6th c. | 25.0056, 85.0655 | in situ | Maukhari; CAT front matter mentions, no entry | IN00152–54 | P1 |
| Prabhavatigupta's Pune, Riddhapur and Miregaon charters | early 5th c. | Riddhapur 21.2411, 77.8074; Miregaon 20.9996, 79.9378; Pune plates — | — | Gupta princess as Vakataka regent; genealogy of Guptas | IN00156, 164, 185 | P0 |
| ~40 other Vakataka charters (Pravarasena II etc.) | 5th c. | see Siddham | — | Vakataka administrative geography | IN00155–00200 | P1 |
| Talagunda pillar of Kakusthavarman | 455–470 | — | in situ | Kadamba–Gupta marriage | not on Siddham (Kadamba community exists; not checked) | P2 |
| Mahanaman stelae, Bodh Gaya | late 6th c. (era debated) | 24.6951, 84.9913 | Indian Museum (stela; not verified) | Sri Lankan monks at Bodh Gaya | IN00119–20 | P1 |
| Aphsad, Mandar Hill, Deo-Baranark, Shahpur (Later Guptas) | 7th–8th c. | Deo-Baranark 25.2499, 84.4595 | — | Later Gupta–Maukhari rivalry | IN00208–14 | P1/P2 |
| Mahasthan copper plate of Vainyagupta | GE 180 = 499–500 | near Mahasthan, Bogura (no coord) | — | first new imperial Gupta plate in decades (D. P. Dubey, 2014); names a mahamatra | not on Siddham (as scraped) | P1 https://timesofindia.indiatimes.com/city/allahabad/au-prof-deciphers-gupta-dynasty-inscription/articleshow/41029500.cms |

### 3c. Siddham coverage and data quality

- **Coverage:** IN00001–IN00215 resolve (titles scraped 29 Nov 2026), plus a few higher IDs (e.g. IN00225 Badoh-Pathari, IN00535–539 Bhulunda charter, Icchawar Buddha). Communities: Gupta, Vakataka, Kadamba, Bodhgaya, Malwa, Sri Lanka and more (https://siddham.network/). Object pages carry coordinates (decimal or DMS) and sometimes the repository; "place" pages list holdings per museum (e.g. https://siddham.network/palce/varendra-research-museum/ — note the site's own "palce" spelling).
- **Licence:** Siddham EpiDoc archive, Zenodo record 2574901, CC BY-SA 4.0 (Zenodo API, 29 Nov 2026). Images may carry separate rights (British Library images are marked ©).
- **Quality warnings:** (1) Bilsad pillars OB00018/19 are given as 28.24, 79.95, about 81 km north-east of Bilsar near Aliganj, Etah (CAT 052: 27.554, 79.193). The catalogue's coordinate matches the Etah description; the Siddham point looks wrong; check before import. (2) Many records share a generic village point (all Damodarpur plates 25.5051, 88.7111; all Khoh plates 24.3658, 80.7191), so treat as locality-precision. (3) Later Gupta and Aulikara fragments (OB00187–00200) have no coordinates.
- **Fleet CII III (1888)** remains the base edition for most imperial records; texts and translations are on whatisindia.com (e.g. https://whatisindia.com/inscriptions/earlyguptakings/theguptainscriptions133.html) and the scans on Zenodo via Siddham. The revised CII III (Bhandarkar, Chhabra & Gai 1981) supersedes many readings; cite it where possible.

A machine-readable cross-check of all 198 Siddham objects against the catalogue (distance to nearest entry) is at [`siddham-vs-catalogue.tsv`](siddham-vs-catalogue.tsv) (object data from Siddham, CC BY-SA 4.0).

---
## Layer 4. Coins and hoards

**Key point for the map: Gupta gold coins carry no mint names.** British Museum records for Kalighat-hoard coins give "Minted in: India" only (search-result view of BM collection records, e.g. https://www.britishmuseum.org/collection/object/C_OR-9476; the page itself returned 403 to my fetcher). A "mint" layer would be speculation; map **findspots and hoards** instead, and show **coin types** as an object gallery, not as places.

| Item | Type | Coords (source) | Date | Why it matters | Conf. | Source | Pri |
|---|---|---|---|---|---|---|---|
| Bayana hoard | gold hoard | Bayana town 26.90, 77.28 (WP; findspot is a field east of Nagla Chhela village, exact point not published in what I saw) | buried early in Skandagupta's reign (c. 455–467); found 17 Feb 1946 | Largest Gupta gold hoard: 1,821 coins recovered; about 285–300 melted or dispersed first; catalogued by A. S. Altekar (1954). Types: King-and-Queen (Chandragupta I–Kumaradevi), Lyrist, Lion-slayer, Rhinoceros-slayer, Elephant-rider, Karttikeya, Chhatra, Ashvamedha | Medium (village known) | https://www.tribuneindia.com/news/archive/spectrum/gold-coins-from-a-golden-age-763670 ; https://livehistoryindia.com/story/eras/the-bayana-hoard-of-gupta-coins | P0 |
| Bayana hoard: where now | museum split | NM Delhi 28.6118, 77.2193 (WP) | — | NM Delhi holds the pot, ~209 coins; Bharatpur Museum 78; CSMVS Mumbai 20; Patna University 18; rest with Govt of Rajasthan (LiveHistoryIndia; single popular source, confirm with NM) | Medium | as above; NM catalogue: https://indianculture.gov.in/ebooks/catalogue-gupta-gold-coins-bayana-hoard-0 | P0 |
| Kalighat hoard | gold hoard | Kalighat, Kolkata (no point; "bank of the Adi Ganga") | found 1783 | First recorded Gupta hoard. More than 200 coins; Warren Hastings sent 172 to London; mostly dispersed or melted. S. Basu Majumdar (2014) traced 117 + 11 probable coins, in BM, Ashmolean, Fitzwilliam, Hunterian (Glasgow). Rich in later rulers (Narasimhagupta, Vishnugupta); possibly Shashanka | Medium | ONS Newsletter 220 https://www.orientalnumismaticsociety.org/archive/ONS_220.pdf ; https://www.coinbooks.org/esylum_v17n28a03.html | P1 |
| Ahiran (Murshidabad) find | gold coins | — | found 2013 | 11 coins of the early series (Chandragupta, Samudragupta) found during NH-34 work; soil had been moved from Gonkar/Hatpara | Low (secondary deposit) | https://www.thehindu.com/todays-paper/tp-national/gold-coins-of-gupta-era-found-in-west-bengal/article4774543.ece | P2 |
| Other hoards (Bharsar, Tanda, Hajipur, etc.) | | — | | LiveHistoryIndia says ~17 Gupta hoards in 200 years, mostly Bengal/UP/Bihar. I could not verify a list; source from Altekar, *Coinage of the Gupta Empire* (1957) or the NM/IIRNS hoard registers | — | — | P1 (research) |
| Gupta silver of Kshatrapa type | coin type | Gujarat/Malwa (region) | from GE 90 = 409–410 | Physical evidence of the western conquest | — | Shelat citing Altekar https://jainqq.org/explore/006798/47 | P0 (as "evidence" overlay on Layer 1) |
| "Samudra" coins of Punjab (Kushan-style) | coin type | Punjab (region) | c. 350–375 | Contested link to Samudragupta | Low | Samudragupta, Wikipedia | P2 |

Coin-type gallery (not mapped): Archer, Standard, Battle-axe, Tiger-slayer, Lyrist, Ashvamedha (Samudragupta, Kumaragupta I), King-and-Queen/Kumaradevi, Lion-slayer, Chhatra, Horseman, Peacock/Karttikeya, Elephant-rider, Rhinoceros-slayer, King-and-Lakshmi. Holdings: NM Delhi, Indian Museum, CSMVS Mumbai (online coin of Chandragupta II: https://csmvs.in/collections/coin-of-chandragupta-ii), British Museum, Bharat Kala Bhavan. Gold fineness fell after Skandagupta (Banglapedia: ~70% under Narasimhagupta, 50% or less later) https://en.banglapedia.org/index.php/Coins. P1.

---

## Layer 5. Sculpture and art: findspot and "where to see it today"

Model each object twice: a **findspot** point (where it was made/found) and a **repository** point (where it is now), linked by a line. This is the single most useful structural addition for a public map.

| Object | Findspot (coords, source) | Now at (coords, source) | Date | Note | Pri |
|---|---|---|---|---|---|
| Seated Buddha preaching (dharmachakra), Sarnath | Sarnath 25.378, 83.0251 (WP) | Sarnath Museum 25.3796, 83.0231 (WP) | 5th c. | already in Varanasi card | P0 |
| Standing Buddha dedicated by the monk Yashadinna | Jamalpur mound, Mathura (mound levelled 1877–78; Vogel 1910) | Government Museum Mathura, acc. A5, 27.4928, 77.6806 (WP); WHAV record https://whav.univie.ac.at/ic/4428/ | 5th c. | inscription on base; height 220 cm (FGS Encyclopedia of Buddhist Arts) | P0 |
| Sultanganj Buddha (copper, 2.3 m, >500 kg) | Sultanganj, Bhagalpur 25.246, 86.738 (WP, town) | Birmingham Museum & Art Gallery 52.4803, −1.9036 (WP) | museum: 500–700; radiocarbon c. 600–650 | found by railway engineer E. B. Harris 1861/62; label "Gupta" with caution (may be post-Gupta) https://en.wikipedia.org/wiki/Sultanganj_Buddha ; https://bmagblog.wordpress.com/2014/10/07/the-sultanganj-buddha-1864-2014/ | P0 |
| Varaha relief, Udayagiri Cave 5 | in situ (CAT 021) | in situ | c. 400 | in CAT | — |
| Ganga and Yamuna, life-size terracottas | Ahichchhatra Shaiva temple (CAT 013) | National Museum, Delhi (acc. L.2 for Ganga) https://museumsofindia.gov.in/repository/record/nat_del-l-2-178 | late 5th c. | | P0 |
| Deogarh panels (e.g. Rama redeeming Ahalya; Lakshmana and Surpanakha) | Deogarh (CAT 005) | NM Delhi Gupta gallery https://www.nationalmuseumindia.gov.in/en/gupta-art | c. 500 | others remain in situ | P0 |
| Nataraja from Nachna; Ekamukha linga from Khoh | Nachna (CAT 003), Khoh (CAT 034) | NM Delhi (NM gallery page) | 5th c. | NM calls the Nachna piece perhaps the earliest dancing Shiva | P1 |
| Nachne Moortishala (58 sculptures) | Nachna (CAT 003) | village museum opened 19 Nov 2025 by ASI Jabalpur Circle | 5th–6th c. | Ramayana panels, Chaturmukha linga https://timesofindia.indiatimes.com/city/bhopal/asi-sets-up-village-museum-with-58-rare-gupta-era-artefacts-in-pannas-nachne/articleshow/125807372.cms | P0 (visitability) |
| Eran Narasimha (8 t, 8 ft) | Eran (CAT 029) | re-erected in situ by ASI, 26 Mar 2025 | 5th c. | https://timesofindia.indiatimes.com/city/bhopal/idol-lay-broken-for-150-years-erans-gupta-age-statue-of-narasimha-stands-tall-again/articleshow/119691486.cms | P1 (update CAT 029 text) |
| Nri-Varaha from Eran | Eran | Sagar University archaeology museum (Dr H. S. Gour Univ.) | Gupta | inscribed base names Varahadatta and Maheshadatta https://www.etvbharat.com/en/bharat/sagar-university-archaeological-museum-preserved-gupta-era-statue-lord-vishnu-nrivaraha-avatar-enn25110101299 | P2 |
| Chausa(garh) Ramayana/Mahabharata terracottas (~50) | Chausagarh, Buxar (Chausa 25.5075, 83.8823, WP) | Sitaram Upadhyay Museum, Buxar (gallery 2025) | 3rd–4th c. claimed; Brahmi labels read as Gupta-era by ASI epigraphist | excavated 2011–14 by Bihar state; unpublished in full https://timesofindia.indiatimes.com/city/patna/rare-terracotta-sculptures-to-be-showcased-at-buxars-museum/articleshow/121342436.cms ; https://www.etvbharat.com/en/state/archaeologists-seek-chausagarh-excavation-say-ancient-brick-temple-may-lie-buried-beneath-mound-enn26010604829 | P1 |
| Vidisha Jain Tirthankaras with Ramagupta inscriptions | Durjanpur/Besnagar (SID) | State Museum Bhopal 23.247, 77.3923 (WP) | late 4th c. | | P0 |
| Mathura Vishnu (NM Delhi) | Mathura | NM Delhi | 5th c. | | P2 |
| Icchawar seated bronze Buddha (Harirāja inscription) | Icchawar, UP | British Museum 1969,0725.1 (Siddham ob00539) 51.5194, −0.1269 | Gupta | | P2 |
| Mahanavika Buddhagupta stele | Province Wellesley, Penang, Malaysia (found 1834) | Indian Museum Kolkata 22.5581, 88.3508 (WP) | 5th c. | mariner from Raktamrittika (CAT 115) | P1 (also Layer 7) |

**Museums layer (P0).** National Museum Delhi; Indian Museum Kolkata; Government Museum Mathura; Sarnath Museum; State Museum Lucknow 26.8453, 80.9547; Allahabad Museum 25.4551, 81.8462; Bihar Museum Patna 25.6081, 85.121 (and Patna Museum, coordinate not retrieved); State Museum Bhopal; Gujari Mahal Museum, Gwalior (holds Mandasor silk-weavers' stone per Siddham OB00036; coordinate not retrieved, Gwalior Fort area); Bharat Kala Bhavan, Varanasi (holds a Bayana Ashvamedha coin and Kalighat coins per sources above; coordinate not retrieved); Varendra Research Museum, Rajshahi 24.3671, 88.5924 (Bengal plates); Sanchi site museum 23.4794, 77.7396; Nalanda site museum; British Museum; Birmingham; Ashmolean 51.7554, −1.26. The government's JATAN/"Museums of India" portal (museumsofindia.gov.in) exposes accession records with origin place, which could seed this layer.

---
## Layer 6. Science, literature and learning (people and texts)

Principle: a person is not a place. Map **the place a text or inscription names**, and label the kind of link: *self-stated in the text*, *stated by an early commentator*, *later tradition*, *modern proposal*. Never put a pin on a "birthplace" unless the evidence type is on the card.

| Person / text | Place link | Coords | Evidence type | Confidence | Source | Pri |
|---|---|---|---|---|---|---|
| Aryabhata, *Aryabhatiya* (he was 23 in Kali 3600 = 499 CE) | Kusumapura, identified with Pataliputra by Bhaskara I (629) | Pataliputra (Layer 1) | self-stated (knowledge "honoured at Kusumapura") + early commentator | Medium–High | Pingree, *Jyotihshastra* §2.9 via https://indike.org/pramana/ins.science.pingree-1981.c4.s2.9 ; MacTutor https://mathshistory.st-andrews.ac.uk/Biographies/Aryabhata_I/ | P0 |
| Aryabhata: "Ashmaka" origin; Kerala hypothesis | Ashmaka (Godavari–Narmada) / Kerala | none | commentator epithet; modern proposal | Low | Pingree: epithet "may only reflect Bhaskara's own origin" | text only |
| Aryabhata: Taregna "observatory" | Taregna 25.3503, 85.0352 (WP) | | modern local tradition | Very low: former Bihar archaeology director said there was "no archaeological evidence" (2009) | https://timesofindia.indiatimes.com/india/visitors-throng-aryabhatas-patna-to-view-eclipse/articleshow/4796583.cms | P2, label "local tradition" or omit |
| Aryabhata and Nalanda | Nalanda | | modern speculation | Very low (Wikipedia: "speculation") | https://en.wikipedia.org/wiki/Aryabhata | omit |
| Varahamihira (*Pancasiddhantika*, epoch Saka 427 = 505 CE; *Brihat Samhita*; *Brihajjataka*) | Avanti / Ujjain | CITY | self-stated "Avantyaka"; Ujjain–Alexandria longitude difference in the text | High (region); Medium (city) | https://bhagol.in/blog/tradition/varahamihira-and-a-century-that-can-be-pinned-down/ ; https://en.wikipedia.org/wiki/Var%C4%81hamihira | P0 |
| Varahamihira: Kapitthaka | Kayatha 23.237, 76.0189 (WP) or Sankissa 27.3339, 79.2711 (WP) | | self-stated name; identification disputed | Low | same | P1 (two candidate pins, or none) |
| Kalidasa | Ujjayini, praised in *Meghaduta*; tradition of Vikramaditya's court | CITY | later tradition; literary inference | Low (date and place) | https://en.wikipedia.org/wiki/Kalidasa (Mirashi's argument; earliest echo in the 473 CE Mandasor silk-weavers' inscription, CAT 120) | P1 |
| *Meghaduta* route (Ramagiri → Amrakuta → Vidisha/Vetravati → Ujjayini → Dashapura → Kurukshetra → Kanakhala → Kailasa/Alaka) | literary itinerary | Ramagiri = Ramtek (CAT 089) or Ramgarh (Chhattisgarh) | literary geography | Ramagiri disputed (Paranjpe argues Ramgarh, not Ramtek) | https://archive.org/stream/in.gov.ignca.29580/29580_djvu.txt | P1 (great storytelling layer if labelled "poem's route") |
| Nalanda's founding | Nalanda (CAT 015, 017) | | Xuanzang + seal "Shakraditya" → Kumaragupta I (scholarly identification) | Medium | cities.ts note 5 | in CITY/CAT |
| Vasubandhu and Asanga | Purushapura (Peshawar 34.0144, 71.5675, WP); Ayodhya (Paramartha's *Life of Vasubandhu* says he taught at Ayodhya under a Gupta king "Vikramaditya") | | late biographical tradition | Low–Medium | not verified this pass | P2 |
| Amarakosha (Amarasimha), Vishakhadatta (*Mudrarakshasa*, *Devichandraguptam*), Puranic redaction | no reliable place | — | tradition only | — | — | text-only "context" panel, P2 |

---

## Layer 7. Travellers and trade

### 7a. Faxian (Fa-hien), c. 399–412 CE: route in India, in order

From Legge's translation, *A Record of Buddhistic Kingdoms* (1886), chapter headings and text (https://archive.org/download/arecordofbuddhis02124gut/2124.txt). Important honesty points: Faxian **names no Gupta king**; his "Middle Kingdom" passage (ch. XVI) is the famous description (no corporal punishment, cowries as money, Chandalas living apart); he **did not visit** some places he describes (Kausambi is given as "when you go north-west ... there is a kingdom named Kausambi"; Dakshina, ch. XXXV, is hearsay). Mark those "described, not visited".

| # | Legge ch. | Faxian's name | Modern identification | Coords (source) | Visited? | Pri |
|---|---|---|---|---|---|---|
| 1 | VI–VIII | Darada, Indus crossing, Woo-chang (Udyana) | Darel / Swat | region | yes | P1 |
| 2 | X | Gandhara | Peshawar valley | region | yes | P1 |
| 3 | XI | Takshasila | Taxila 33.7458, 72.7875 (WP) | yes | P0 |
| 4 | XII | Purushapura | Peshawar 34.0144, 71.5675 (WP) | yes | P0 |
| 5 | XIII | Nagara (He-lo) | Jalalabad area 34.4342, 70.4478 (WP) | yes | P1 |
| 6 | XV | Bhida | Punjab (Legge/Eitel) | region | yes | P2 |
| 7 | XVI | Mathura | 27.4925, 77.6736 (WP) | yes | P0 |
| 8 | XVII | Sankasya | Sankissa 27.3339, 79.2711 (WP) | yes | P0 |
| 9 | XVIII | Kanyakubja | Kannauj 27.0564, 79.9190 (WP) | yes | P0 |
| 10 | XIX | Sha-che | Saketa (Legge after Cunningham) = Ayodhya? | CITY | yes; identification debated | P1 |
| 11 | XX | Sravasti, Jetavana | 27.5171, 82.0506 (WP; CAT 061) | yes | P0 |
| 12 | XXII | Kapilavastu; Lumbini | Tilaurakot 27.58, 83.08 (WP) vs Piprahwa 27.443, 83.1278 (WP) — contested; Lumbini (no WP coord retrieved) | yes | P0 (show both Kapilavastu candidates) |
| 13 | XXIII | Rama(grama) | Ramagrama, Nepal | — | yes | P2 |
| 14 | XXIV | Kusinagara | Kushinagar 26.741, 83.888 (WP; CAT 059) | yes | P0 |
| 15 | XXV | Vaisali | 26.0137, 85.109 (WP; CAT 067) | yes | P0 |
| 16 | XXVII, XXXVI | Pataliputra | Layer 1 | yes, ~3 years; Mahayana and Hinayana monasteries by Ashoka's stupa, 600–700 monks; found the Mahasanghika Vinaya; free dispensaries | P0 |
| 17 | XXVIII–XXX | Rajagriha; Gridhrakuta; Saptaparni cave; "Nala" village (Legge: Nalanda) | Rajgir CITY | yes | P0 |
| 18 | XXXI | Gaya, Bodhi tree | Bodh Gaya CITY | yes | P0 |
| 19 | XXXIII | Gurupada hill | uncertain | — | yes | P2 |
| 20 | XXXIV | Varanasi, Deer Park | Sarnath (CAT 055) | yes | P0 |
| 21 | XXXIV | Kausambi, Ghoshiravana | Kosam 25.3390, 81.3929 (WP) | **described, probably not visited** | P1 |
| 22 | XXXV | Dakshina, "pigeon monastery" | often linked to Deccan rock-cut sites; speculative | — | **hearsay** | P2 (text only) |
| 23 | XXXVII | Champa | Champanagar near Bhagalpur (Legge note) | — | yes | P1 |
| 24 | XXXVII | Tamalipti, seaport; 22 monasteries; 2 years copying sutras | Tamluk 22.30, 87.92 (WP) | yes | P0 |
| 25 | XXXVII–XXXIX | Singhala (Sri Lanka), 14 days' sail; Abhayagiri/Mahavihara | Anuradhapura 8.335, 80.4108 (WP) | yes, ~2 years | P0 |

The Faxian route is the best "journey" feature available: a single dated, first-person itinerary through the Gupta heartland.

### 7b. Ports and routes

| Item | Coords (source) | Evidence | Pri |
|---|---|---|---|
| Tamralipti (Tamluk) | 22.30, 87.92 (WP) | Faxian embarked here for Sri Lanka | P0 |
| Bharuch (Bhrigukachchha) | 21.712, 72.993 (WP) | western port; Gupta-period evidence not verified this pass | P1 |
| Sopara (Shurparaka) | 19.4154, 72.8613 (WP, Nallasopara) | as above | P2 |
| Elephanta / Morabandar | CAT 103 vicinity | 2025–26 ASI excavation: Roman amphora fragments, West Asian torpedo jars, stone anchors, warehouses; Traikutaka plate (5th c.) and Chalukya plate (7th–8th c.) (PTI, 30 Jun 2026; preliminary) | P1 |
| Raktamrittika → Kedah/Province Wellesley | CAT 115 → Bujang Valley 5.7378, 100.414 (WP) | Mahanavika Buddhagupta stele (5th c.), now Indian Museum; a second stele at Sungai Mas https://museumvolunteersjmm.com/2021/06/21/b-is-for-buddhagupta/ | P0 (best SE Asia link) |
| Uttarapatha / Dakshinapatha | lines | No period-specific route geometry exists; draw only as generalised corridors linking dated sites (Faxian's track is the only attested one) | P2 |
| Roman/Byzantine/Sasanian contacts | — | Cosmas Indicopleustes (6th c.) on "Gollas" king of the Huns (cited in Thakur 1967 and Litvinsky); I did not verify Byzantine coin finds this pass | P2 |

---

## Layer 8. Conflict and decline

| Event / item | Place (coords, source) | Date | Evidence | In CAT? | Pri |
|---|---|---|---|---|---|
| Chandragupta II vs Western Kshatrapas | Malwa–Gujarat; Udayagiri (CAT 023 Virasena "came to conquer the whole world"); Sanchi railing GE 93 | c. 397–409 | coins (Layer 4), Udayagiri, Sanchi | partly | P0 |
| Skandagupta vs Pushyamitras and Hunas | Bhitari (CAT 020); Junagadh (CAT 127) "mlecchas" | c. 455 | Bhitari pillar; Junagadh rock | yes (as monuments) | P0 as "event" records |
| Huna conquest of Eran; Toramana yr 1 | Eran boar (CAT 031) | c. 500 | | yes | event P0 |
| Battle at Eran; Goparaja's death and wife's sati | CAT 032 | GE 191 = 510 | | yes | event P0 |
| Toramana in Punjab and Gujarat | Kura 32.5286, 72.2225; Sanjeli 23.0597, 73.9742 (SID) | c. 495–510 | Layer 3 | no | P0 |
| Prakashadharman defeats Toramana | Risthal (CAT 123) | 515–516 | Risthal inscription | yes | event P1 |
| Mihirakula in Gwalior | CAT 128 | yr 15 of Mihirakula | | yes | |
| Yashodharman's victory over Mihirakula | Sondani (CAT 038) | c. 528–532 | Mandasor pillars (SID IN00094–95) | yes | event P0 |
| Narasimhagupta Baladitya captures Mihirakula | Magadha (no site) | c. 520s | Xuanzang, hearsay; identification of Baladitya debated | no | P1, text only |
| Mihirakula's capital | Sakala (Sialkot) | | Xuanzang | no | P1 |
| Later Guptas vs Maukharis | Aphsad (CAT 018); Haraha 26.4230, 80.5234 (SID) | mid-6th c. | Aphsad, Haraha | partly | P1 |

---

## Layer 9. Excavated settlements and urban archaeology

| Site | Coords (source) | What Gupta-period evidence | In CAT? | Pri |
|---|---|---|---|---|
| Nagardhan (Nandivardhana) | 21.3370, 79.3156 (PUB) | palace-scale wall, Prabhavatigupta sealings (2015–18) | no | P0 |
| Basarh/Vaishali seals | CAT 082 | clay sealings incl. Queen Dhruvasvamini's and Ghatotkachagupta's (SID IN00016, IN00031); excavation history (Bloch 1903–04, Spooner 1913–14) not re-checked | yes (buildings) | add seals P0 |
| Bhita | CAT 062 (25.34, 81.74) | seals and urban houses (Marshall 1911–12) | yes | — (note WP "Bhita" page coord 26.08, 80.85 is a different place) |
| Rajghat (Varanasi) | — (coordinate not retrieved) | seals, terracottas, long sequence (BHU excavations) | no | P1 |
| Ahichchhatra | CAT 013/063 | terracottas now in NM Delhi | yes | — |
| Kaushambi, Sravasti, Kumrahar | CAT | | yes | — |
| Hastinapura | 29.17, 78.02 (WP) | Gupta occupation layer reported in B. B. Lal's 1950–52 report (not verified this pass) | no | P2 |
| Sonkh | 27.395, 77.494 (WP) | Härtel's excavation near Mathura; Gupta levels (not verified this pass) | no | P2 |
| Atranjikhera | — | Gupta levels (not verified) | no | P2 |
| Chandraketugarh | 22.6978, 88.6883 (WP; CAT 074) | | yes | — |
| Tamluk | 22.30, 87.92 (WP) | Faxian's port; excavations reported (not verified) | no | P0 (via Faxian) |
| Chausagarh, Buxar | 25.5075, 83.8823 (WP, Chausa) | Ramayana terracottas; brick structure unexcavated | no | P1 |
| Bahaj, Deeg (Rajasthan) | — | ASI 2024–25 dig reports a Gupta period among five phases (Outlook Traveller, 2 Jul 2025); note the article's "Saraswati" framing | no | P2 |
| Agiabir (Mirzapur) | 25.2311, 82.6447 (PUB, JASI 2025 abstract: 25°13'52"N, 82°38'41"E) | Gupta & post-Gupta deposits in BHU sequence | no | P2 |

**Recent (2023–2026) Gupta-period news, verified as reported (all preliminary unless published):**
- Bilsar, Etah: Oct 2025 report of steps, two carved pillars and a shankha-script label naming Mahendraditya (Kumaragupta I) — https://www.livehindustan.com/uttar-pradesh/etah/story-discovery-of-ancient-gupta-temple-remains-in-bilsad-archaeological-significance-201760699304932.html (CAT 052 covers Bilsar; check its BNEW source is this or the 2021 report).
- Nachna: ASI village museum, 19 Nov 2025 (above). CAT 003/106 cover the site.
- Phooldari, Panna: >10 sculptures found in July 2025 during field levelling; ASI says "resemble" Nachna-Kuthara style; no report seen — https://www.etvbharat.com/hi/!state/panna-ancient-gupta-period-sculptures-found-during-field-leveling-madhya-pradesh-news-mps25071005514 (P2, do not map yet).
- Eran Narasimha re-erected, Mar 2025 (above).
- Chausagarh terracottas displayed, 2025 (above).
- Elephanta plates and port finds, Jun 2026 (above).
- Kashipur (Sep 2026) is already in CAT 083 per the front matter. I did not find a Vadnagar Gupta-specific report in this pass.

---

## Layer 10. Natural and sacred landscape

| Feature | Coords (source) | Evidence | Pri |
|---|---|---|---|
| Sudarshana lake, Girnar | CAT 127 (Junagadh rock) | Junagadh rock: dam burst and repair under Skandagupta's governor | in CAT; draw the lake/embankment as a feature P1 |
| Vishnupada hill (Iron Pillar's original setting) | unknown | pillar text says set up on "Vishnupada"; site unknown (cities.ts note 1) | text only |
| Vishnupada, Gaya | Siddham OB00004 point 24.7942, 84.9989 (area of the Vishnupad temple). Note: WP's Vishnupad Temple coordinate 24.6103, 85.0092 is ~20 km south of Gaya town and looks wrong | Gaya plate (spurious?) | P2 |
| Rivers by period names: Vetravati (Betwa), Shipra, Nirvindhya, Charmanvati (Chambal), Sindhu (Kali Sindh), Narmada, Ganga, Yamuna, Bina | `public/geo/rivers.geojson` already exists | names from *Meghaduta* (literary) and inscriptions (e.g. Eran on the Bina) | P1: add `ancientName` + attestation to river features |
| Ganga–Yamuna confluence (Prayaga) | CITY | | in CITY |

---
## What else the catalogue lacks as a dataset

Observed in `entries.json` fields: `num, title, location, lat, lon, coord_note, dating, patron, has_image, licence, sources, description`.

1. **Structured dates.** `dating` is prose. Add `date_from`, `date_to` (CE integers), `date_basis` (inscription / style / excavation / radiocarbon), and `era_original` (e.g. "GE 165", "Malava 524") so the map can time-filter.
2. **Dynasty/ruler tags.** `patron` is prose and mostly "Unknown". Add `polity` (Gupta, Vakataka, Aulikara, Maukhari, Huna, Parivrajaka, Maitraka, Licchavi, Later Gupta, local) and `reign` (named ruler whose date or name the record cites), separately from `patron` (who paid).
3. **Religion tag** (Buddhist, Jain, Shaiva, Vaishnava, Saura, Shakta, Naga, secular) for filtering.
4. **Site vs structure hierarchy.** Udayagiri (6 entries share 23.53639, 77.77222), Sanchi (4 share 23.47944, 77.73965), Eran (3), Ajanta (3), Ahichchhatra (2), Mansar (2), Kolhua (2), Nachna (2) and Badoh–Pathari/Chhapara (2) share identical coordinates. Add `site_id` and per-structure coordinates or a cluster/spiderfy rule; otherwise markers stack.
5. **Missing coordinates.** 113 Makanganj and 116 Shankargarh have `lat/lon = null`.
6. **Object vs findspot vs repository.** For moved objects (Gangdhar stone, Mandasor slabs, Risthal slab, Gwalior stone, Mathura pillar) add `repository_name`, `repository_coords`, `accession_no`, and `findspot_precision`.
7. **Visitability.** `access` (open site, ticketed ASI monument, museum, restricted e.g. Allahabad Fort, submerged e.g. Devni Mori under the Meshvo reservoir, abroad), plus protection status (ASI/State/none) and opening info source.
8. **Names.** IAST and Devanagari for each entry and for ancient place names (cities.ts already carries Devanagari for `ancientName`).
9. **Images.** `has_image` and `licence` exist; add `image_url`, `credit`, `licence_url` per image and check NC/ND licences against the app's licence.
10. **Confidence.** Separate `location_confidence` and `attribution_confidence` (the front matter already reasons this way; make it a field).
11. **Cross-IDs.** Siddham IN/OB IDs, Fleet CII III number, ASI monument number, Wikidata QID, UNESCO component number. This makes later merges cheap.
12. **Front-matter exclusions to reconsider for a public map:** the Allahabad pillar and the Barabar/Nagarjuni Maukhari dedications are excluded from the architecture tally but are among the most famous Gupta-horizon records. Add them as non-architecture entries.

## Source hazards found while researching

- **Unverified content.** "The Geometric Anomaly in the Gupta-era Harshadatta Copper Plates" (vedantatoday.com, 28 Oct 2026) describes "dot-matrix encryption" in copper plates attributed to a "minister Harshadatta". It cites no edition, museum or find-spot, and Siddham has no such record (audit, 29 Nov 2026); treat it as unverified. Expect more AI-generated "discoveries".
- **Wikipedia errors.** Kalighat page calls Kalighat the largest Gupta hoard (Bayana is). Vishnupad Temple coordinate appears ~20 km off. "Bhita" resolves to a different place.
- **Siddham coordinate error** for the Bilsad pillars (see 3c).
- **Popular press framing.** ETV Bharat (Jan 2026) says "a large number of historians currently hold that Ujjain ... was their capital" — not the scholarly consensus. Several pieces fold in Saraswati/Mahabharata framing (Bahaj). The National Museum's own Gupta-gallery text calls the period "the golden era of Indian art", which clashes with `docs/writing-guide.md` ("golden age" is a contested label).
- **Sultanganj Buddha.** Often labelled Gupta; radiocarbon suggests c. 600–650 and the museum says 500–700.

## Questions for the user (judgement calls)

1. **Time window.** Strict imperial span (c. 320–550), or 300–700 to include Later Guptas, Maukharis, Maitrakas and the Huna aftermath? The catalogue runs to the 7th century for architecture; the map should say what it uses and grey out the rest.
2. **Contemporaries.** Treat Vakatakas, Aulikaras, Parivrajakas/Uchchakalpas and Kadambas as their own layers ("neighbours and allies") or fold them into "the Gupta world"? Ajanta and Elephanta are not Gupta monuments; the existing Mumbai and Sambhajinagar cards already say so.
3. **Contested identifications.** Show multiple candidate pins (Kapilavastu: Tilaurakot vs Piprahwa; Kapitthaka: Kayatha vs Sankissa; Ramagiri: Ramtek vs Ramgarh; Saketa = Ayodhya?), one pin with a note, or none?
4. **Allahabad list as a "campaign".** OK to present as "kings the eulogy claims" with confidence styling, and no arrows?
5. **Countries.** `public/geo/states.geojson` is India-only. Many P0 items lie in Bangladesh (Damodarpur, Paharpur, Dhanaidaha, Mahasthan, Gunaighar), Pakistan (Taxila, Peshawar, Kura, Sialkot), Nepal (Lumbini, Kathmandu) and Sri Lanka (Anuradhapura); plus UK museums. Include them, and how should borders be shown (current borders are politically sensitive in Kashmir)?
6. **"Golden age" framing.** The writing guide already avoids it; the brief says "explore the glory". Suggest neutral copy ("what was built, written and dated") and a short "Why historians argue about the 'golden age'" panel. Agree?
7. **Popular traditions** (Taregna, Kalidasa as one of Vikramaditya's "nine gems", Aryabhata at Nalanda): omit, or include in a visibly separate "traditions" style?
8. **Licensing.** Siddham is CC BY-SA 4.0 (share-alike would apply to a derived dataset); historical-basemaps is GPL-3.0; Schwartzberg is all rights reserved. Is share-alike acceptable for the app's data?
9. **Recent finds.** Map only published excavation results, or also press-reported finds (Phooldari, Elephanta plates) with a "preliminary" badge?

## Suggested launch set (P0 summary)

Allahabad pillar + region-level Allahabad list; ancient-place layer (Pataliputra, Ujjayini, Prayaga, Vidisha, Airikina, Pundravardhana, Nandivardhana, Kanchi, Pishtapura, Vengi); Siddham-derived inscription layer filtered to imperial Gupta + Vakataka + Huna records (IN00001–IN00105, IN00155–IN00200); Bengal copper plates; Bayana hoard with museum links; findspot→repository lines for ~10 marquee objects; museums layer; Faxian route (25 stops, visited vs described); Huna/Aulikara conflict events tied to existing catalogue entries; Nagardhan.
