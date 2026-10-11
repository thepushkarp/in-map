# City text: claims and sources

Sources behind every factual claim in `summary` and `significance` in `data/cities.ts`.

**Confidence labels**
- **Confirmed**: two or more independent reputable sources agree.
- **Single source**: one reputable source only. Treat as provisional.
- **Traditional/uncertain**: rests on tradition, an identification scholars dispute, or sources that disagree.

Wikipedia pages are listed only as pointers to the scholarship they cite, never as the sole support.

**Gupta-era conversion.** The Gupta era is generally reckoned from 319/320 CE. Britannica dates it from 320 and ties it to Chandra Gupta I's coronation or marriage. Other historians (Sircar, Majumdar) argue the epoch may instead mark Samudragupta's accession. A Gupta year N falls in roughly N + 319/320 CE, and the exact CE year depends on the month. The map text therefore says "about". Sources: [Britannica Scholars, Chandra Gupta I](https://kids.britannica.com/scholars/article/Chandra-Gupta-I/19968); Bhandarkar in [Epigraphia Indica XXI](https://jainqq.org/pagetext/Epigraphia_Indica_Vol_21/032575/16), which converts via Saka + 241; [pointer: Wikipedia, Chandragupta I](https://en.wikipedia.org/wiki/Chandragupta_I).

## Wording softened after an independent review

A second review compared each card with this file and found claims stronger than their sources. The cards were changed to match; the claims below were removed or weakened, so some source lines further down support more than the card now says.

- **Ajanta:** the murals are dated "largely to the 5th and 6th centuries" (UNESCO), not the 5th century alone, and "famous" and "most of" are gone.
- **Mathura:** the pillar's date is "read as about 380 CE", and the claim that it is one of the earliest dated records of the reign was dropped (no source line).
- **Ujjain:** the annexation is "generally thought" rather than stated flatly; one hedge per claim.
- **Nalanda:** "largest of its time" was dropped.
- **Sanchi:** "one of the oldest Buddhist sites in India" was dropped (no source line).
- **Chandigarh:** Le Corbusier "took over the plan in 1951"; the plan was begun by others.
- **Madurai:** "built around the Meenakshi Temple" became "home to the Meenakshi Temple".
- **Delhi:** Old Delhi was begun in 1639; "built in the 1640s" overstated it.
- **Dispur:** the pillar text praises Samudragupta; it is not his own inscription. The "around 400 CE" date for Kamarupa's capital was dropped.

## Needs PC's review

These claims are disputed, rest on a single source, or involve a judgement call:

1. **Delhi, Iron Pillar "Chandra".** Most scholars identify him with Chandragupta II. S. R. Goyal argued for Samudragupta, and others have proposed further candidates. The inscription is undated and is dated by palaeography. The pillar's original site ("Vishnupada hill") is unknown; Balasubramaniam's proposal of Udayagiri is not established.
2. **Delhi, Indraprastha at the Purana Qila.** This is a tradition recorded at least since Abul Fazl. Painted Grey Ware finds (2014, 2017) show early occupation. Upinder Singh notes they do not prove a link to the epic. I kept the `ancientName` and the text calls it tradition.
3. **Patna as the Gupta capital.** Pataliputra is generally given as the capital (Britannica, NCERT). V. A. Smith suggested the court resided at Ayodhya, and later Gupta kings may have moved the court. The text says "generally regarded".
4. **Ujjain.** The idea that it was a "second capital" of Chandragupta II is an inference (D. C. Sircar: it "might have become" one). Kalidasa's link to Chandragupta II's court is possible but unproven. The "nine gems" tradition is late (Sircar calls it "worthless for historical purposes"). The text is hedged.
5. **Nalanda's founder.** Xuanzang and a seal name "Shakraditya". Identifying him with Kumaragupta I is a scholarly identification (Pinkney, Scharfe; numismatic support), not a direct record. Britannica only says the monasteries date to the Gupta period (5th century).
6. **Sanchi Temple 17.** "Among the earliest surviving Gupta-period temples" rests on Marshall, as cited, and secondary sources. It needs an ASI or monograph citation. The Gupta year 93 inscription is on the Great Stupa railing, not on Temple 17.
7. **Udayagiri.** The claim that most caves date to Chandragupta II's reign (about 400 CE) follows Bakker and Willis. The Cave 6 date is given as 401 CE by most sources; Sharan and Balasubramaniam compute 26 June 402 CE.
8. **Mathura pillar, year 61.** The date clause is damaged. Bhandarkar converts it to 380 CE, but it is uncertain whether the year is current or expired, and whether the regnal-year reading is the 1st or the 5th.
9. **Damodarpur plates.** The latest plate's year is disputed (224 by Dikshit; Willis argues for 154). Only the earliest plate, year 124, is cited.
10. **Kanchipuram, Vishnugopa.** The inscription says the southern kings were "captured, released and favoured" (*grahana-moksha-anugraha*). Reading this as reinstatement is the standard interpretation. That he was a Pallava rests on later Pallava genealogy (single secondary source checked).
11. **Ayodhya and Saketa.** The identification is generally accepted. Malalasekera's *Dictionary of Pali Proper Names* notes that the two may have been distinct cities.
12. **Srinagar and Pravarapura.** The identification follows Stein on topographical grounds. Pravarasena's 6th-century date is approximate.
13. **Bhubaneswar and Tosali.** Tosali's location is disputed (Sisupalgarh, Dhauli, Radhanagar in Jajpur). I removed the `ancientName`.
14. **Ajanta.** The date of the second phase follows UNESCO (5th–6th century). Walter Spink's short chronology (about 460–480 CE, under Harishena) is influential but not universally accepted.
15. **Thiruvananthapuram.** The year it became Travancore's capital conflicts: 1745 (Britannica, district site) versus 1795 (other accounts). The text says "18th century".
16. **Shimla.** The summer capital is dated from 1864 (Kanwar) or 1865 (Britannica). The text gives no year.
17. **Single-source modern facts** (low risk, but unconfirmed): Gandhinagar 1966/1970 (Britannica), Shillong 1874 (Britannica), Gangtok (Britannica), Agartala and the Haroa river (Britannica), Lucknow 1775 (Britannica).
18. **Names and states that changed.** Port Blair was renamed Sri Vijaya Puram in September 2024, and the `name` field is updated. Kerala was renamed Keralam with effect from 25 August 2026. The `state` field still says "Kerala" because it must match `public/geo/states.geojson`. The summary mentions the new name.

---

## Tier 1

### Delhi
- Old Delhi is Shahjahanabad, built from 1639 with the court entering in 1648; New Delhi was dedicated in 1931. **Confirmed.** [Britannica, Delhi history](https://www.britannica.com/place/Delhi/History); [Britannica Scholars, New Delhi](https://kids.britannica.com/scholars/article/New-Delhi/55454); [Britannica summary](https://www.britannica.com/summary/Delhi)
- Indraprastha at the Purana Qila. **Traditional/uncertain.** [Indian Express 2024](https://indianexpress.com/article/long-reads/indraprastha-can-excavations-at-purana-qila-find-its-mahabharata-link-9364812/); [Indian Express 2025](https://indianexpress.com/article/cities/delhi/the-search-for-indraprastha-what-archaeology-says-about-the-links-of-delhi-with-the-ancient-capital-of-the-pandavas-10340907/); [The Hindu 2023](https://www.thehindu.com/news/national/purana-qila-excavations-reveal-pre-mauryan-era-settlement/article66912593.ece)
- Iron Pillar: undated Sanskrit inscription of a king "Chandra", commonly identified with Chandragupta II, with a minority view for Samudragupta; set up on "Vishnupada hill", so brought to Delhi later. **Confirmed (identification: traditional/uncertain).** [Fleet, CII III via whatisindia](https://whatisindia.com/inscriptions/earlyguptakings/theguptainscriptions55.html); [V. A. Smith, JRAS](https://www.cambridge.org/core/journals/journal-of-the-royal-asiatic-society/article/abs/art-ithe-iron-pillar-of-delhi-mihrauli-and-the-emperor-candra-chandra/AFA01972B40D1C75071E1C59BAE885F8); [note on Goyal's view](https://mail.jatland.com/home/Personal_and_geographical_names_in_the_Gupta_inscriptions/I_A_Note_on_the_King_Candra_of_the_Meharaull_Iron_Pillar_Inscription); [Balasubramaniam](https://www.iupindia.in/407/IJHC_History_of_Delhi_7.html); [NCERT](https://www.ncert.nic.in/textbook/pdf/gees107.pdf)
- **Changed:** the old text gave no hint of the dispute or of the pillar's relocation.

### Mumbai
- Capital of Maharashtra; financial centre. **Confirmed.** [Britannica](https://www.britannica.com/place/Mumbai)
- Seven islands joined by causeways and reclamation, 1782 to 1845. **Confirmed.** [TIFR, reclamation history](https://theory.tifr.res.in/bombay/history/reclamation.html); [Harvard exhibit](https://hum54-15.omeka.fas.harvard.edu/exhibits/show/hornby-vellard)
- Elephanta caves carved mid-5th to 6th century; UNESCO site. **Confirmed.** [UNESCO 244](https://whc.unesco.org/en/list/244/); [pointer: Wikipedia](https://en.wikipedia.org/wiki/Elephanta_Caves)
- **Changed:** "middle of the first millennium" is now the specific UNESCO date.

### Kolkata
- Capital of British India 1772–1911; on the east bank of the Hooghly. **Confirmed.** [Britannica](https://www.britannica.com/place/Kolkata); [Britannica Scholars, New Delhi](https://kids.britannica.com/scholars/article/New-Delhi/55454) (move decreed 1911)
- Damodarpur plates (Dinajpur, now Bangladesh) record land sales in Pundravardhana; plate 1 is dated Gupta year 124 under Kumaragupta I. **Confirmed.** [Basak, EI XV](https://jainqq.org/explore/032569/142); [Siddham IN00026](https://siddham.network/inscription/in00026/); [text listing](https://indepigr.narod.ru/gupta/content27.htm); [Griffiths, Pratna Samiksha 2015](https://docslib.org/doc/10149467/new-documents-for-the-early-history-of-pu-ravardhana-arlo-gri-iths)
- **Changed:** "cultural capital" (promotional) removed; the vague "5th and 6th centuries" is now a specific dated plate.

### Chennai
- Fort St George built 1639–40; renamed from Madras in 1996. **Single source** (Britannica); widely attested. [Britannica](https://www.britannica.com/place/Chennai)
- **Removed:** "long the gateway to South India" (vague).

### Bengaluru
- Capital of Karnataka; on the Deccan plateau above 900 m (Britannica: 949 m; city site: about 900 m). **Confirmed.** [Britannica Scholars](https://kids.britannica.com/scholars/article/Bengaluru/13158); [Greater Bengaluru Authority](https://gba.karnataka.gov.in/)
- Major IT centre. **Confirmed.** [Greater Bengaluru Authority](https://gba.karnataka.gov.in/); [pointer: Wikipedia](https://en.wikipedia.org/wiki/Bangalore)
- **Removed:** "climate stays mild all year" (unsourced).

### Hyderabad
- Founded 1591 by Muhammad Quli Qutb Shah, with the Charminar at its centre; technology centre. **Confirmed.** [GHMC](https://www.ghmc.gov.in/City_History.aspx); [Encyclopaedia Iranica](https://www.iranicaonline.org/articles/hyderabad/); [The Hindu](https://www.thehindu.com/news/cities/Hyderabad/remembering-muhammad-quli-the-citys-founder/article8433711.ece)
- **Removed:** pearl and biryani traditions (unsourced).

## Tier 2

### Amaravati
- New capital of Andhra Pradesh; replaced Hyderabad in 2024. **Confirmed.** [Britannica, Hyderabad](https://www.britannica.com/place/Hyderabad-India); [pointer: Wikipedia](https://en.wikipedia.org/wiki/Amaravati)
- Great Stupa founded around 200 BCE; the adjoining city (Dharanikota) was Dhanyakataka, a Satavahana regional capital; reliefs now in museums including the British Museum. **Confirmed.** [British Museum gallery](https://www.britishmuseum.org/collection/galleries/india-amaravati); [British Museum blog](https://www.britishmuseum.org/blog/power-patronage-great-shrine-amaravati); [Barrett 1954](https://www.discoveringbuddha.org/wp-content/uploads/2024/10/1954-Sculptures-from-Amaravati-in-the-British-Museum-Douglas-Barrett-1954.pdf)
- **Changed:** "Dhanyakataka" named the city at Dharanikota, not the stupa. The `ancientName` was removed because the modern capital is a different site.

### Itanagar
- Named after Ita Fort ("fort of bricks"), usually dated to the 14th–15th century; builder uncertain (usually attributed to the Chutia kings). **Confirmed.** [Itanagar district administration](https://itanagar.nic.in/tourist-place/ita-fort/); [Arunachal Times](https://archive.arunachaltimes.in/index.php/2025/09/02/itafort-forgotten-but-unforgettable/); [pointer: Wikipedia](https://en.wikipedia.org/wiki/Ita_Fort)

### Dispur
- Capital after the 1972 reorganisation; part of Guwahati. **Single source.** [Britannica, Dispur](https://www.britannica.com/place/Dispur)
- Guwahati was Pragjyotisha, capital of Kamarupa, about 400 CE. **Single source** (Britannica); standard. [Britannica, Guwahati](https://www.britannica.com/place/Guwahati)
- Kamarupa is listed among the frontier (*pratyanta*) kingdoms paying taxes and homage in the Allahabad inscription. **Confirmed.** [Siddham OB00001 text](http://siddham.co.uk/object/ob00001); [text with Fleet's variants](http://indepigr.ivran.ru/gupta/content6.htm)

### Patna
- One of the oldest cities in India; south bank of the Ganga. **Single source.** [Britannica](https://www.britannica.com/place/Patna)
- **Removed:** "among the oldest continuously inhabited cities in South Asia" (not supported in the form stated).
- Mauryan capital; Gupta capital. **Confirmed (Gupta: see review item 3).** [Britannica Students, Gupta dynasty](https://kids.britannica.com/students/article/Gupta-dynasty/274704); [NCERT](https://www.ncert.nic.in/textbook/pdf/gees107.pdf); [Triveni, on Smith's Ayodhya view](https://www.wisdomlib.org/history/compilation/triveni-journal/d/doc67162.html)
- Faxian: journey 399–412; about three years at Pataliputra; described Ashoka's "spirit-built" palace. **Confirmed.** [Legge translation, chapters 27 and 36](https://www.gutenberg.org/cache/epub/64535/pg64535-images.html); [Britannica, Faxian](https://www.britannica.com/biography/Faxian); [EBSCO](https://www.ebsco.com/research-starters/religion-and-philosophy/faxian-travels-india) (gives "more than two years")

### Raipur
- Chhattisgarh formed 1 November 2000 with Raipur as capital; Raipur rose under the British after 1845, replacing Ratanpur. **Confirmed.** [National Portal of India (archived)](https://web.archive.org/20110707025600/http:/india.gov.in:80/knowindia/st_chhattisgarh.php); [Frontline 2000](https://frontline.thehindu.com/other/article30255354.ece)
- **Removed:** "rice-trading centre" (unsourced).

### Panaji
- Capital since 1843; on the Mandovi estuary. **Single source.** [Britannica](https://www.britannica.com/place/Panaji)
- Fontainhas is the Portuguese-era quarter. **Confirmed.** [Culture Trip](https://theculturetrip.com/asia/india/articles/a-guide-to-fontainhas-goas-latin-quarter); [pointer: Wikipedia, citing Goa Tourism](https://en.wikipedia.org/wiki/Fontainhas_(quarter))

### Gandhinagar
- Named after Gandhi; begun 1966; offices moved 1970; on the Sabarmati north of Ahmedabad. **Single source.** [Britannica](https://www.britannica.com/place/Gandhinagar)
- **Removed:** "grid of sectors" (not checked).

### Ahmedabad
- Founded 1411 by Ahmad Shah on the east bank of the Sabarmati; World Heritage site 2017. **Confirmed.** [UNESCO 1551](https://whc.unesco.org/en/list/1551/); [UNESCO decision 41 COM 8B.17](https://whc.unesco.org/en/decisions/6889/); [Ahmedabad Municipal Corporation](https://www.ahmedabadcity.gov.in/SP/AboutAhmedabad)
- Largest city in Gujarat. **Confirmed.** [Ahmedabad Municipal Corporation](https://www.ahmedabadcity.gov.in/SP/AboutAhmedabad); [Britannica](https://www.britannica.com/place/Ahmedabad) (population)

### Chandigarh
- Le Corbusier took over the plan in 1951; union territory and shared capital since 1966; Capitol Complex inscribed by UNESCO in 2016. **Confirmed.** [Chandigarh Administration](https://chandigarh.gov.in/about-us); [Chandigarh Administration, history](https://chandigarh.gov.in/know-chandigarh/planning-architecture/historical-background); [EBSCO](https://www.ebsco.com/research-starters/history/le-corbusier-designs-and-builds-chandigarh); [Indian Express 2016](https://indianexpress.com/article/cities/chandigarh/city-on-top-of-world-as-capitol-complex-gets-heritage-status-2920512/)
- **Changed:** "1950s" is now the specific 1951 date.

### Shimla
- About 2,200 m; built by the British; summer capital of British India. **Confirmed.** [Britannica](https://www.britannica.com/place/Shimla); [Kanwar, Modern Asian Studies](https://www.cambridge.org/core/journals/modern-asian-studies/article/abs/changing-profile-of-the-summer-capital-of-british-india-simla-18641947/241C23F6C91694E982F76E15F2D9E0FB)

### Ranchi
- Capital of Jharkhand (created 15 November 2000); on the Subarnarekha; industrial and trade centre. **Confirmed.** [Britannica](https://www.britannica.com/place/Ranchi); [Rediff 2000](https://business.rediff.com/news/2000/oct/30gov.htm)
- **Removed:** "known for its waterfalls" and the Chota Nagpur plateau (not checked).

### Thiruvananthapuram
- Became Travancore's capital in the 18th century (1745 or 1795; see review); Padmanabhaswamy Temple. **Confirmed.** [Britannica](https://www.britannica.com/place/Thiruvananthapuram); [district administration](https://trivandrum.nic.in/en/history/)
- Kerala renamed Keralam, effective 25 August 2026. **Confirmed.** [The Hindu](https://www.thehindu.com/news/national/kerala/govt-notifies-keralam-as-new-name-for-state-effective-tuesday/article71389972.ece); [Gazette, Act 18 of 2026](https://gazettetracker.com/g/CG-DL-E-14082026-275472)
- **Changed:** "built around the Padmanabhaswamy Temple" was too strong.

### Bhopal
- Upper Lake created in the 11th century; city of lakes. **Confirmed.** [Ramsar site 1206](https://rsis.ramsar.org/ris/1206); [Incredible India](https://prod.incredibleindia.gov.in/content/incredible-india-v2/en/destinations/bhopal/upper-lake-and-lower-lake.html)
- Bhimbetka about 45 km south-east; UNESCO site. **Confirmed.** [ASI](https://asi.nic.in/pages/WorldHeritageBhimbetka); [UNESCO 925](https://whc.unesco.org/en/list/925/); [Bhopal district](https://bhopal.nic.in/en/tourist-place/bhimbetka/)
- **Changed:** "45 km to the south" is now "south-east"; Sanchi's distance changed from 45 to about 40 km (UNESCO).
- Sanchi: Gupta year 93 inscription on the Great Stupa railing near the east gate; grant by Amrakardava, an officer of Chandragupta II. **Confirmed.** [Siddham IN00012](https://siddham.network/inscription/in00012/); [Siddham OB00011](https://siddham.network/object/ob00011/); [World History Encyclopedia](https://www.worldhistory.org/image/11427/sanchi-inscription-of-chandragupta-ii/) (412–13 CE)
- Temple 17 is Gupta period. **Single source/secondary** (see review item 6). [ANU archive, "Sanchi: Temple 17, Gupta Period"](https://openresearch-repository.anu.edu.au/entities/anuarchivesitem/894c0894-ae6a-4a8d-a4fd-7442c641e9ad); [UNESCO 524](https://whc.unesco.org/en/list/524/) (Gupta additions)

### Imphal
- Manipur valley at about 760 m; seat of the Manipur kings; 1944 battle. **Confirmed.** [Britannica](https://www.britannica.com/place/Imphal); [National Army Museum](https://www.nam.ac.uk/explore/battle-imphal); [CWGC](https://www.cwgc.org/our-work/blog/legacy-of-liberation-kohima-imphal-and-the-turning-point-in-the-far-east/)

### Shillong
- Shillong Plateau at about 1,520 m; capital of Assam province from 1874. **Single source.** [Britannica](https://www.britannica.com/place/Shillong)

### Aizawl
- On a ridge; Mizoram union territory created in 1972. **Single source.** [Britannica](https://www.britannica.com/place/Aizawl)
- **Removed:** "about 1,100 metres". Britannica gives about 900 m, and other sources differ.

### Kohima
- Farthest Japanese advance, 1944; a turning point of the Burma campaign. **Confirmed.** [Britannica](https://www.britannica.com/place/Kohima); [National Army Museum](https://www.nam.ac.uk/explore/battle-imphal); [CWGC](https://www.cwgc.org/our-work/blog/legacy-of-liberation-kohima-imphal-and-the-turning-point-in-the-far-east/)

### Bhubaneswar
- On the Kuakhai; medieval temples. **Single source.** [Britannica](https://www.britannica.com/place/Bhubaneshwar)
- **Removed:** "several hundred medieval shrines" (unsourced count).
- Dhauli separate edicts addressed to officials at Tosali. **Confirmed.** [Hultzsch translation, via pointer](https://en.wikipedia.org/wiki/Ashoka's_Major_Rock_Edict); [Odisha Review 2006](https://magazines.odisha.gov.in/orissareview/july2006/engpdf/49-53.pdf); [Inscriptions of Orissa (Rajaguru)](https://www.wisdomlib.org/history/book/inscriptions-of-orissa-rajaguru/d/doc1883085.html)
- Tosali's location. **Traditional/uncertain.** [Frontline 2005](https://frontline.thehindu.com/other/exploring-an-ancient-kingdom/article30206484.ece); [Odisha Review 2006](https://magazines.odisha.gov.in/orissareview/july2006/engpdf/49-53.pdf)

### Jaipur
- Founded 1727 by Sawai Jai Singh II on a grid plan; World Heritage site 2019. **Confirmed.** [UNESCO 1605](https://whc.unesco.org/en/list/1605/); [UNESCO decision 43 COM 8B.16](https://whc.unesco.org/en/decisions/7374/)
- **Removed:** "with the Amber Fort above it". Amber is a separate town to the north, not above the city.

### Gangtok
- About 1,700 m; seat of the Sikkim kingdom until 1975. **Single source.** [Britannica](https://www.britannica.com/place/Gangtok)
- **Removed:** Kangchenjunga views (unsourced).

### Agartala
- Near the Bangladesh border, on the Haroa river; Ujjayanta Palace. **Single source.** [Britannica](https://www.britannica.com/place/Agartala)

### Lucknow
- On the Gomti; Asaf-ud-Daula moved the Awadh capital from Faizabad in 1775. **Single source.** [Britannica](https://www.britannica.com/place/Lucknow)
- **Removed:** "etiquette, poetry and kebabs" (stereotype; unsourced).

### Dehradun
- Uttarakhand formed 9 November 2000 with Dehradun as its (temporary) capital; Gairsain declared summer capital in 2020. **Confirmed.** [Indian Express](https://indianexpress.com/article/india/after-governor-nod-gairsain-is-now-uttarakhands-summer-capital-6449547/); [The Hindu](https://www.thehindu.com/news/national/other-states/gairsain-declared-summer-capital-of-uttarakhand/article31777398.ece); [Rediff 2000](https://business.rediff.com/news/2000/oct/30gov.htm)

### Srinagar
- Summer capital of Jammu & Kashmir; on the Jhelum by Dal Lake. **Confirmed.** [Srinagar district](https://srinagar.nic.in/about-district/); [Britannica, J&K (archived)](https://web.archive.org/web/20190820091609/https:/www.britannica.com/place/Jammu-and-Kashmir)
- Rajatarangini (12th century): Pravarasena founds Pravarapura, identified with Srinagar. **Traditional/uncertain** (identification; date). [Stein's translation](https://archive.org/details/dli.pahar.1528); [Indica Today](https://www.indica.today/long-reads/kashmir-history-rajatarangini-kalhana-ii/); [Kamakoti summary of Stein](https://kamakoti.org/kamakoti/details/Rajatarangini1.html)

### Leh
- About 3,500 m; hub of trade between Kashmir/Punjab, Tibet and Central Asia. **Confirmed.** [1911 Britannica](https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Leh); [Columbia Encyclopedia](https://www.encyclopedia.com/reference/encyclopedias-almanacs-transcripts-and-maps/leh); [Incredible India](https://www.incredibleindia.gov.in/en/ladakh/leh)

### Puducherry
- French until the de facto transfer of 1 November 1954 (de jure 1962). **Confirmed.** [Treaty of Cession](https://www.commonlii.org/in/other/treaties/INTSer/1956/12.html); [Puducherry government manual](https://dpar.py.gov.in/Archives/Office%20Manual%20-%20FULL%20BOOK.pdf); [The Hindu](https://www.thehindu.com/news/cities/puducherry/date-with-history/article7820923.ece)
- **Removed:** "grid of pastel streets" (only Wikipedia found).

### Sri Vijaya Puram (id `port-blair`)
- Renamed from Port Blair, announced 13 September 2024 and gazetted 14 September. **Confirmed.** [PIB](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2054647); [The Hindu](https://www.thehindu.com/news/national/andaman-and-nicobar-islands/port-blair-to-be-renamed-as-sri-vijaya-puram-says-amit-shah/article68638369.ece)
- Cellular Jail completed 1906; national memorial since 1979. **Confirmed.** [A&N administration](https://dt.andaman.gov.in/DetailNews.aspx?newsid=66dZ7Pk5GfCCY31aa7A6/GHd3gQbZIXeUCGlKBAZvjg=); [UNESCO tentative list](https://whc.unesco.org/en/tentativelists/5888)

### Kavaratti
- Capital of Lakshadweep, on a coral atoll; about 360 km off the Malabar coast. **Confirmed.** [NCSCM island database](https://dwiep.ncscm.res.in/Island/IslandDetails/INLK018); [pointer: Wikipedia](https://en.wikipedia.org/wiki/Kavaratti)
- **Removed:** "capital since 1964" (only Wikipedia found).

### Daman
- Portuguese 1559–1961; capital of the merged UT formed 26 January 2020. **Confirmed.** [DNH&DD administration](https://ddd.gov.in/introduction/); [Merger Act 2019](https://upload.indiacode.nic.in/view-casepdf?id=AC_CEN_3_20_00078_201944_1576735558443&type=act)

## Tier 3

### Prayagraj
- Confluence of the Ganga and Yamuna; Kumbh Mela. **Confirmed.** [Britannica](https://www.britannica.com/place/Prayagraj); [NDTV](https://www.ndtv.com/allahabad-news/allahabad-is-now-prayagraj-says-uttar-pradesh-minister-siddharth-nath-singh-after-cabinet-meeting-1932852)
- Renamed by the UP cabinet on 16 October 2018. **Confirmed.** [The Hindu](https://www.thehindu.com/news/national/other-states/up-cabinet-okays-prayagraj/article25241533.ece); [Indian Express](https://indianexpress.com/article/india/allahabad-officially-named-as-prayagraj-allahabad-university-hc-5404894/)
- The name grew from Akbar's Ilahabas/Ilahavas (fort begun in the 1570s); "Allahabad" spread later. **Confirmed.** [The Hindu](https://www.thehindu.com/news/national/other-states/prayagraj-divides-allahabad/article25274402.ece); [NDTV](https://www.ndtv.com/allahabad-news/allahabad-is-now-prayagraj-says-uttar-pradesh-minister-siddharth-nath-singh-after-cabinet-meeting-1932852)
- **Changed:** "Allahabad from the 16th century" is now a more precise origin.
- The Allahabad Pillar carries Ashoka's edicts and Harishena's prashasti of Samudragupta: northern kings uprooted, southern kings captured and released, frontier rulers paying tribute; possibly moved from Kausambi. **Confirmed.** [Siddham OB00001](https://siddham.network/object/ob00001/); [Zenodo IN00001 (Fleet, CII III)](https://zenodo.org/records/891412); [e-PG Pathshala module](https://epgp.inflibnet.ac.in/epgpdata/uploads/epgp_content/S000829IC/P001689/M022047/ET/1504072712P08-M33-AllahabadPillarInscriptionofSamudragupta-ET.pdf)

### Varanasi
- One of the seven sacred Hindu cities; left (west) bank of the Ganga. **Single source.** [Britannica](https://www.britannica.com/place/Varanasi)
- **Removed:** "one of the world's oldest living cities" (not verified).
- Sarnath, north of the city, is where the Buddha is said to have first taught. **Confirmed.** [Britannica, Sarnath](https://www.britannica.com/place/Sarnath); [UNESCO 1056](https://whc.unesco.org/en/list/1056/) (four holy sites)
- 5th-century seated Buddha in *dharmachakra* gesture, in the Sarnath Museum. **Confirmed.** (Excavation in 1904–05 by Oertel is given only by Wikipedia, so it is not in the map text.) [ASI museum label (photo)](https://www.wisdomlib.org/gallery/archaeological-museum-sarnath-gallery-1/12013); [pointer: Wikipedia (Leidy, Fisher, Huntington)](https://en.wikipedia.org/wiki/Buddha_Preaching_his_First_Sermon_(Sarnath))

### Ayodhya
- On the Sarayu; revered as Rama's birthplace. **Confirmed.** [Britannica](https://www.britannica.com/place/Ayodhya); [Dictionary of Pali Proper Names, Ayojjha](https://www.palikanon.com/english/pali_names/ay/ayojjhaa.htm)
- Saketa in Buddhist and Jain texts, generally identified with Ayodhya. **Traditional/uncertain.** [Britannica](https://www.britannica.com/place/Ayodhya) (lists "Saketa"); [Dictionary of Pali Proper Names, Saketa](https://www.aimwell.org/DPPN/saketa.html)
- Karamdanda inscription, Gupta year 117, mentions Brahmins "of Ayodhya" (*Ayodhyaka*). **Confirmed.** [Siddham IN00025](https://siddham.network/inscription/in00025/); [DHARMA edition](https://dharmalekha.info/texts/INSSiddham00025); [Konow, EI X (listing)](https://indepigr.narod.ru/gupta/content25.htm)
- **Added.** "Setting of the Ramayana" was reworded to Britannica's phrasing.

### Mathura
- On the Yamuna about 40 km north-west of Agra; Krishna's birthplace in Hindu tradition. **Confirmed.** [Britannica](https://www.britannica.com/place/Mathura)
- A leading sculpture centre, most distinctive in the Kushan and Gupta periods. **Confirmed.** [Britannica, Mathura art](https://www.britannica.com/topic/Mathura-art); [Smithsonian, Freer](https://www.si.edu/object/standing-buddha%3Afsg_F1994.17)
- Pillar inscription of Chandragupta II, Gupta year 61 (about 380 CE), found 1928; Shaiva (Pashupata) dedication. **Confirmed (date: see review item 8).** [Bhandarkar, EI XXI](https://jainqq.org/pagetext/Epigraphia_Indica_Vol_21/032575/16); [Siddham OB00008](https://siddham.network/object/ob00008/?section=metadata); [Siddham IN00008](https://siddham.network/inscription/in00008/)

### Ujjain
- Shipra river; one of the seven sacred cities; on the prime meridian of ancient Indian astronomers. **Confirmed.** [Britannica](https://www.britannica.com/place/Ujjain); [V. A. Smith, via Wikisource](https://en.wikisource.org/wiki/History_of_India/Volume_2/Chapter_11) ("the Indian Greenwich", quoted in the summary)
- Capital of Avanti. **Single source** (Britannica). [Britannica](https://www.britannica.com/place/Ujjain)
- Chandragupta II defeated the Western Kshatrapas around 400 CE. **Confirmed.** [V. A. Smith](https://en.wikisource.org/wiki/History_of_India/Volume_2/Chapter_11) (388–401); [Triveni](https://www.wisdomlib.org/history/compilation/triveni-journal/d/doc67162.html) (395–402); [pointer: Wikipedia](https://en.wikipedia.org/wiki/Chandragupta_II) (397–409, coin evidence)
- Second capital, Vikramaditya, Kalidasa. **Traditional/uncertain.** [Britannica, Kalidasa](https://www.britannica.com/biography/Kalidasa) (5th century); [Indian Antiquary LIV](https://jainqq.org/pagetext/Indian_Antiquary_Vol_54/032546/310); [ThePrint (Kanisetti, citing Sircar)](https://theprint.in/opinion/vikramaditya-legend-gupta-king-chandragupta/2633310/)
- **Changed:** "centre of Indian astronomy" is now the specific meridian fact.

### Vidisha
- Heliodorus pillar at Besnagar, late 2nd century BCE, dedicated to Vasudeva by the envoy of Antialkidas. **Confirmed.** [Indica Today (after Bhandarkar)](https://www.indica.today/long-reads/besnagar-pillar-inscription-heliodorus/); [Vigasin, Vestnik drevnei istorii 2024](https://journals.eco-vector.com/0321-0391/article/view/648593); Cecil and Bisschop, *Archives of Asian Art* (2019)
- **Removed:** "once a major trading hub" (not verified).
- Udayagiri Cave 6 inscription, Gupta year 82, of a feudatory of Chandragupta II. **Confirmed.** [Siddham IN00009](https://siddham.network/inscription/in00009/); [DHARMA edition](https://dharmalekha.info/texts/INSSiddham00009); [Bakker (Brill)](https://brill.com/downloadpdf/display/book/9789004412071/BP000016.pdf)
- Cave 5 Varaha relief, early 5th century. **Confirmed.** [British Library photo note (RBSI)](https://rarebooksocietyofindia.org/postDetail.php?id=196174216674_10150273920461675); [Bakker (Brill)](https://brill.com/downloadpdf/display/book/9789004412071/BP000016.pdf)

### Bodh Gaya
- Place of the Buddha's enlightenment; UNESCO site since 2002. **Confirmed.** [UNESCO 1056](https://whc.unesco.org/en/list/1056/); [Britannica](https://www.britannica.com/place/Bodh-Gaya)
- Present temple from the 5th–6th century, late Gupta, among the earliest brick Buddhist temples still standing. **Confirmed.** [UNESCO 1056](https://whc.unesco.org/en/list/1056/); [Britannica](https://www.britannica.com/place/Bodh-Gaya)
- Restored in the 1880s (Beglar, under Cunningham). **Confirmed.** [Architexturez](https://architexturez.net/pst/az-cf-183641-1498207144); [H. P. Ray 2008](https://exa.ai/library/publication/l6xn4m0ky5w); [Cunningham 1892](https://archive.org/details/cu31924008747788)
- *Uruvela* (उरुवेला), the Pali name of the locality. **Confirmed.** [Dictionary of Pali Proper Names](https://www.palikanon.com/english/pali_names/u/uruvelaa.htm); [Wisdomlib](https://www.wisdomlib.org/definition/uruvela)

### Rajgir
- Capital of Magadha before Pataliputra; the Buddha stayed there often. **Confirmed.** [Bihar Tourism (archived)](https://web.archive.org/web/20230206091106/http:/bstdc.bihar.gov.in/rajgir.htm); [pointer: Wikipedia](https://en.wikipedia.org/wiki/Rajgir)
- **Changed:** "first capital" is now "capital before Pataliputra".
- Nalanda was the largest monastic centre of its time; monasteries founded in the Gupta period (5th century); Shakraditya named as founder. **Confirmed (Kumaragupta I identification: see review item 5).** [Britannica, Nalanda](https://www.britannica.com/topic/Nalanda); [UNESCO 1502](https://whc.unesco.org/en/list/1502/); [pointer: Wikipedia](https://en.wikipedia.org/wiki/Nalanda_mahavihara)

### Kanchipuram
- Pallava capital, 3rd to 9th century. **Confirmed.** [Britannica](https://www.britannica.com/place/Kancheepuram); [NCERT](https://www.ncert.nic.in/textbook/pdf/gees107.pdf)
- Silk saris (GI-registered 2005). **Confirmed.** [IP India GI register, application 15](https://search.ipindia.gov.in/GIRPublicSearch/Application/Details/15); [Kancheepuram district](https://kancheepuram.nic.in/about-district/gi-tag-product-kancheevaram-silks-and-sarees/)
- Vishnugopa of Kanchi among the southern kings captured and released. **Confirmed.** [Siddham OB00001 text](http://siddham.co.uk/object/ob00001); [whatisindia (Fleet)](https://whatisindia.com/inscriptions/earlyguptakings/politicalhistory17.html); [pointer: Wikipedia](https://en.wikipedia.org/wiki/Vishnugopa_I)
- **Changed:** "defeated and then reinstated" now follows the inscription's wording.

### Madurai
- On the Vaigai; Meenakshi Temple; Pandya capital; described in Sangam poetry. **Confirmed.** [Encyclopedia.com](https://www.encyclopedia.com/places/asia/indian-political-geography/madurai); [1911 Britannica](https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Madura_(India)); [Britannica, Chilappatikaram](https://www.britannica.com/topic/Chilappatikaram)

### Chhatrapati Sambhajinagar
- Renamed from Aurangabad (named after Aurangzeb); central approval 24 February 2023. **Confirmed.** [NDTV](https://www.ndtv.com/india-news/centre-approves-name-change-for-aurangabad-osmanabad-3812062); [Indian Express](https://indianexpress.com/article/cities/mumbai/aurangabad-osmanabad-renamed-chhatrapati-sambhaji-nagar-dharashiv-8465248/)
- Ajanta about 105 km north-east. **Single source.** [Britannica](https://www.britannica.com/place/Ajanta-Caves)
- Ellora is near the city. **Single source.** [UNESCO 243](https://whc.unesco.org/en/list/243/)
- Ajanta's two phases: 2nd–1st century BCE, and 5th–6th century CE under the Basim (Vatsagulma) branch of the Vakatakas. **Confirmed.** [UNESCO 242](https://whc.unesco.org/en/list/242/); [Live History India (after Spink)](https://www.peepultree.world/livehistoryindia/story/history-of-india-2000-years/western-vakatakas)
- Prabhavatigupta, daughter of Chandragupta II, married Rudrasena II of the Nandivardhana branch. **Confirmed.** [Poona plates, EI XV](https://jainqq.org/explore/032569/62); [Heritage University of Kerala journal](https://heritageuniversityofkerala.com/JournalPDF/Volume8.1/53.pdf); [Bakker (Brill)](https://brill.com/downloadpdf/display/book/9789004412071/BP000016.pdf)
- **Corrected:** the old text said Ajanta's Vakataka patrons were "relatives by marriage of the Guptas". The marriage tie belonged to the other (Nandivardhana) branch, not the Vatsagulma branch that patronised Ajanta.
