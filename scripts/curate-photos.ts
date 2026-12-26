/**
 * Verifies the hand-curated Commons selections against their file pages and the
 * bundled JPEGs. The catalogue uses Commons file titles as attribution anchors.
 *
 *   bun scripts/curate-photos.ts --check
 *   bun scripts/curate-photos.ts --apply [--upgrade-primaries]
 */
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";
import type { CatalogueDocument, CatalogueEntry, SiteImage } from "../lib/catalogue";

const ROOT = resolve(import.meta.dir, "..");
const CATALOGUE = join(ROOT, "data/catalogue.json");
const MEDIA = join(ROOT, "public/sites");
const COMMONS = "https://commons.wikimedia.org";
const USER_AGENT = "AtlasOfTheGuptaAge/1.0 (https://github.com/thepushkarp/in-map; cultural heritage atlas)";
const LONG_EDGE = 1400;
const MIN_BYTES = 15 * 1024;
const MIN_CURATED_EDGE = 900;
const EXCLUDED_SITE = "101";

type Role = "image" | "detailImage";
type Selection = readonly [id: string, role: Role, file: string, caption: string];
type Job = { site: CatalogueEntry; role: Role; title: string; caption: string; upgrade: boolean };
type WikimediaImage = {
  url: string;
  thumburl?: string;
  width: number;
  height: number;
  size: number;
  mime: string;
  extmetadata: Record<string, { value: string } | undefined>;
};
type CommonsPage = { title: string; imageinfo?: WikimediaImage[] };
type CommonsResponse = {
  error?: { info: string };
  query?: {
    pages: CommonsPage[];
    normalized?: { from: string; to: string }[];
    redirects?: { from: string; to: string }[];
  };
};

// Each title has been reviewed alongside the site's primary image and Commons description.
const selections: readonly Selection[] = [
  ["001", "detailImage", "Portico and Sanctum - Temple 17 - Buddhist Monument - Sanchi Hill 2013-02-21 4510.JPG", "The square sanctuary doorway seen from inside Temple 17’s pillared porch."],
  ["002", "detailImage", "Pillar at Cave1 Udayagiri.jpg", "A surviving carved porch pillar at the entrance to Cave 1."],
  ["003", "detailImage", "Nachna Parvati-Tempel Jali 1999.JPG", "Carved stone lattice window and sculpted surround at the Parvati temple."],
  ["004", "detailImage", "Ancient Brick Temple Right View.jpg", "Side elevation of Bhitargaon’s brick tower and its moulded plinth."],
  ["005", "detailImage", "Entrance of the worship in Dashavatara Temple in Deogarh-2.jpg", "The richly carved western doorway of the Dashavatara temple."],
  ["006", "detailImage", "0010222 Tigowa temples site, Tigawan, Madhya Pradesh 066.jpg", "Carved capital and horizontal beams inside the Kankali Devi temple porch."],
  ["007", "detailImage", "0122121 5th-century Bhumara Shiva Temple, Bharkuleshwar mandir, Bhumra Madhya Pradesh 034.jpg", "The restored sandstone Shiva shrine at Bhumara, seen from the front."],
  ["008", "detailImage", "0010122 Shiva temple, Sakor, Damoh district, Madhya Pradesh 050.jpg", "The entrance and stepped plinth of the Shiva shrine at Sakor."],
  ["011", "detailImage", "300–340 CE Vishnu temple, Padmavati brick temple platform, Pawaya, Madhya Pradesh 054.jpg", "Brick terraces and paved surface of the Padmavati temple platform."],
  ["012", "detailImage", "Plinth of Nandan garh Stupa Champaran.jpg", "Side view of the terraced brick plinth at Nandangarh."],
  ["013", "detailImage", "Goddess Yamuna. Delhi National Museum ni01-10.jpg", "Terracotta river goddess Yamuna from Ahichhatra, now in the National Museum, New Delhi."],
  ["014", "detailImage", "Maniyar Math - Rajgir - 07.jpg", "Stone steps beside the brick walls of the Maniyar Math shrine."],
  ["015", "detailImage", "Nalanda Temple 3 ei7-09.jpg", "The north stair of Temple 3 framed by smaller votive stupas."],
  ["016", "detailImage", "Mahabodhi Temple - Eastern Entrance (9219470029).jpg", "The eastern approach to the Mahabodhi temple and its central spire."],
  ["017", "detailImage", "Base Panel reliefs of Temple 2 at ancient ruins of Nalanda University 108.jpg", "Carved panels and geometric motifs along the stone base of Nalanda Temple 2."],
  ["019", "detailImage", "Carvings on the wall of Mundeshwari Devi.jpg", "Carved bands and hanging garland motifs on the exterior of Mundeshwari temple."],
  ["020", "detailImage", "Bhitari pillar (inscription).jpg", "Archival close-up of Skandagupta’s inscription on the Bhitari pillar."],
  ["021", "detailImage", "006 Varaha rescues Bhudevi (33565393271).jpg", "Varaha raising the earth goddess Bhudevi in the rock-cut panel of Cave 5."],
  ["022", "detailImage", "011 Vishnu (32881394093).jpg", "Standing Vishnu carved beside Cave 6 at Udayagiri."],
  ["023", "detailImage", "0112621 Cave 7, Udaygiri Tawa Cave, Vidisha district, Madhya Pradesh 015.jpg", "The rock-cut entrance of Cave 7 beneath its overhanging stone."],
  ["024", "detailImage", "0112621 Cave 17, Udayagiri Caves, Vidisha district, Madhya Pradesh 051.jpg", "Carved entrance stonework at Udayagiri Cave 17."],
  ["026", "detailImage", "Sanchi Pillar 35 Vajrapani statue.jpg", "The sandstone Vajrapani figure from the top of Sanchi Pillar 35."],
  ["027", "detailImage", "Buddhist monuments -Sanchi -Madhya Pradesh -IMG 3450.jpg", "Temple 18’s surviving colonnade with the Great Stupa beyond it."],
  ["028", "detailImage", "Temple 45, seated buddha statue.jpg", "Seated Buddha and surviving columns inside Temple 45 at Sanchi."],
  ["029", "detailImage", "Vishnu temple mandapa at Eran, Madhya Pradesh.jpg", "The stone-pillared mandapa of the Vishnu shrine at Eran."],
  ["030", "detailImage", "Eran Budhagupta pillar capital circa 476–495 CE.jpg", "The sculpted capital of Buddhagupta’s standard at Eran."],
  ["031", "detailImage", "0112321 Varaha at Ancient Hindu site Eran, Madhya Pradesh 081.jpg", "Sculpted figures across the flank and legs of Eran’s monolithic Varaha."],
  ["035", "detailImage", "Brick Temple Foundation, Dhitwara Madhya Pradesh 04.jpg", "An exposed corner of the brick temple foundations at Dithwara."],
  ["036", "detailImage", "0102421 Bagh Cave 3, Madhya Pradesh 023.jpg", "The pillared porch and rock-cut approach to Bagh Cave 3."],
  ["037", "detailImage", "0111421 Dhamnar Buddhist Caves, southern group, Chandwasa Madhya Pradesh 077.jpg", "Rock-cut façades in the southern group of the Dhamnar Buddhist caves."],
  ["038", "detailImage", "0111321 Sondhni Vijayastambha, Mandasor Victory Pillars site, Mandsaur Madhya Pradesh 046.jpg", "A fallen carved pillar member at Yashodharman’s victory monument at Sondani."],
  ["047", "detailImage", "Caves no 34 and 35.jpg", "The rock-cut entrances of caves 34 and 35 at Kolvi."],
  ["050", "detailImage", "Iron Pillar Inscriptions.JPG", "The inscribed face of the iron pillar in the Quwwat al-Islam courtyard."],
  ["053", "detailImage", "Kahaum pillar (top portion).jpg", "Archival photograph of the carved upper section of the Kahaon pillar."],
  ["054", "detailImage", "Sculpture of Aditya, the Sun god, of Gupta period, from Garhwa, Allahabad, 1870s.jpg", "Archival photograph of the carved Surya and planetary figures from Garhwa."],
  ["055", "detailImage", "029 Stupa Decoration, Sarnath (9237144869).jpg", "Carved ornament on the lower stone facing of the Dhamekh stupa."],
  ["056", "detailImage", "Dharmarajika Stupa.JPG", "The circular brick foundations of the Dharmarajika stupa and its surrounding votive bases."],
  ["057", "detailImage", "Buddhist monastery near Dhamekh Stupa, Sarnath.jpg", "Excavated brick foundations in Sarnath’s main shrine and monastery precinct."],
  ["058", "detailImage", "Chaukhandi Stupa, Saranath1.jpg", "Chaukhandi’s octagonal summit tower and the retaining wall at the foot of the stupa."],
  ["059", "detailImage", "Reclining Buddha statue inside Parinirvana Temple, Kushinagar.jpg", "The reclining Buddha draped in saffron inside Kushinagar’s Nirvana shrine."],
  ["065", "detailImage", "Rock sculpture(2).JPG", "Carved figures on the rock wall at the Son Bhandar caves."],
  ["066", "detailImage", "Ruins of Patliputra at Kumhrar.JPG", "Brick cells of the Arogya Vihara above the surrounding grounds at Kumrahar."],
  ["067", "detailImage", "Ahoka Stupa Distant View.jpg", "The Kolhua stupa beyond the excavated brick foundations, with the Mauryan pillar to the right."],
  ["068", "detailImage", "Remains of Swastika Shaped Monastery at Archeological remains of Vaishali, Kolhua in Bihar, India. 02.jpg", "Brick foundations and enclosure walls of the swastika-plan monastery at Kolhua."],
  ["069", "detailImage", "Bihar - Buddha Statue, Kesariya (9236934929).jpg", "A seated Buddha in one of the brick niches of the Kesariya stupa."],
  ["070", "detailImage", "Bodh Gaya - Stupa Bricks (9219580421).jpg", "A close view of Sujata stupa’s stepped brickwork."],
  ["072", "detailImage", "Moghalmari Buddhist site in West Midnapore District 07.jpg", "Exposed brick walls and low partitions in the Moghalmari monastery."],
  ["073", "detailImage", "Brick structures on mound at Bangarh at Gangarampur in Dakshin Dinajpur district 20.jpg", "Exposed brick courses in a surviving wall at Bangarh."],
  ["074", "detailImage", "Excavated Brick Structure - Khana-Mihir Mound - Berachampa - North 24 Parganas 2015-04-11 7158.JPG", "Exposed face and layered brickwork of the temple mound at Khana Mihirer Dhipi."],
  ["076", "detailImage", "Govinda Bhita (14).jpg", "An oblique view of the brick platforms at Govinda Bhita."],
  ["077", "detailImage", "Gokul Medh (17).jpg", "Side view of the exposed brickwork on the terraced mound at Gokul Medh."],
  ["078", "detailImage", "\"Borot Bhayna\"- Top view with multiple rooms.jpg", "The excavated brick compartments at the top of the Bharat Bhayna shrine mound."],
  ["079", "detailImage", "Lalitgiri Monastery 3 1.jpg", "Brick stairs leading into Monastery 3 at Lalitgiri."],
  ["080", "detailImage", "Garuda at Da Parbatia Gate.jpg", "Garuda carved in the lintel ornament of the Da Parbatia doorway."],
  ["081", "detailImage", "Changu Narayan-Manadeva-Saeule-06-2013-gje.jpg", "The worn lower shaft and circular base of Manadeva’s inscribed pillar."],
  ["082", "detailImage", "N-BR-69 Raja Vishal Garh (4).jpg", "A diagonal view across the excavated brick foundations at Raja Vishal ka Garh."],
  ["083", "detailImage", "Ruins of Temple Kashipur.jpg", "An exposed brick wall of the excavated Govishana temple platform at Kashipur."],
  ["086", "detailImage", "Stone Relic Casket Devni Mori.jpg", "The inscribed stone relic casket excavated from the Devni Mori stupa."],
  ["087", "detailImage", "Khambhalida Buddhist Caves.jpg", "The rock face and cave entrances of the Khambhalida Buddhist group."],
  ["088", "detailImage", "View from the south-east of the old temple at Gop, Gujarat.jpg", "Archival view of the Gop temple and the ruins around its base."],
  ["089", "detailImage", "0101821 Kevala Narasimha Temple, Ramtek Maharashtra 090.jpg", "A carved stone frieze on the Kevala Narasimha temple at Ramtek."],
  ["091", "detailImage", "Pravarapura Palace complex in Mansar archaeological site.jpg", "A ground-level view of the raised brick remains at the Mansar palace site."],
  ["092", "detailImage", "Hidimba Tekdi, Mansar (MNS III).jpg", "Curving brick courses and projecting terraces of the Hidimba Tekdi sanctuary."],
  ["093", "detailImage", "004 Cave 16, Shrine and Paintings (33488547313).jpg", "The seated Buddha in the main shrine of Ajanta Cave 16."],
  ["094", "detailImage", "002 Cave 19, Buddha Figures (33567323543).jpg", "Sculpted Buddha figures on the façade of Ajanta Cave 19."],
  ["095", "detailImage", "Ajanta caves - cave 26 exterior vrvbajel0924 (30).jpg", "The horseshoe-shaped window and rock-cut façade of Ajanta Cave 26."],
  ["096", "detailImage", "Birds Eye view of Ghatotkach Caves near Janjala village, Maharashtra 01.jpg", "The Ghatotkacha vihara cut into a wooded hillside."],
  ["097", "detailImage", "0010822 6th century Tala Enigmatic statue, Devrani Jethani temple Chattisgarh 040.jpg", "Detail of the figure known as the Rudra sculpture from the Devrani temple precinct."],
  ["098", "detailImage", "Laxman temple at sirpur,chhattisgarh,india.JPG", "The Lakshmana temple’s brick tower rising above its stone platform."],
  ["099", "detailImage", "6th to 7th century Rajivalochan Vishnu Temple, Rajim, Chhattisgarh - 55.jpg", "The paved courtyard and shrines of the Rajiv Lochan temple complex at Rajim."],
  ["100", "detailImage", "Buddhist Stupa ruins, Kahujodaro.jpg", "The surviving brick stupa mound at Kahu jo Daro, near Mirpur Khas."],
  ["102", "detailImage", "043 Cave 3, Meditation (34060625615).jpg", "The inner shrine and rock-cut pillars of Cave 3 at Aurangabad."],
  ["103", "detailImage", "Elephanta Cave 1 4.jpg", "Rock-cut columns in the pillared hall of Elephanta’s Great Cave."],
  ["105", "detailImage", "Mohar Gupta Empire era Jain temple, Madhya Pradesh, Pataini Devi.jpg", "Archival front view of the Pataini Devi shrine and its carved doorway."],
  ["106", "detailImage", "0122221 Chaturmukh Mahadeva temple, Nachna Madhya Pradesh 031.jpg", "The rear elevation of the Chaumukhnath temple tower at Nachna."],
  ["108", "detailImage", "0112421 Saptamatrika Caves, Badoh-Pathari Madhya Pradesh 110.jpg", "A weathered figure carved into the rock at the Saptamatrika sanctuary."],
  ["110", "detailImage", "0112421 Satmarhi group of Hindu temples, Badoh Pathari, Madhya Pradesh 101.jpg", "Pilaster ornament and carved stone courses in the Satmarhi shrine group at Badoh."],
  ["110", "image", "0112421 Satmarhi group of Hindu temples, Badoh Pathari, Madhya Pradesh 051.jpg", "Carved entrance to a freestanding stone shrine of the Satmarhi group at Badoh."],
  ["112", "detailImage", "Mahua mandapika temple, Shiva mandir number 1, Madhya Pradesh 019.jpg", "Carved wall pilasters and relief panels on the Mahua Shiva shrine."],
  ["115", "detailImage", "Karnasubarana, a historical place of Murshidabad 02.jpg", "A sunken brick chamber at the Raktamrittika monastery excavation."],
  ["117", "detailImage", "Bharateswara Temple, Bhubaneswar 01.jpg", "Carved exterior stonework at Bharateshvara, one of the three Bhubaneswar shrines."],
  ["118", "detailImage", "Parashurameshvara Temple - Bhubaneshwar, Decorated Vimana.jpg", "A sculpted medallion and surrounding relief work on Parashurameshvara’s tower."],
  ["127", "detailImage", "Ashoka Inscription on rock at the foot of Girnar Hill, near Junagadh, photo by D. H. Sykes,1869.jpg", "D. H. Sykes’s 1869 photograph of the inscribed boulder at the foot of Girnar."],
  // Stage 1 additions & low-resolution primary upgrades
  ["010", "image", "Temple Remain of Darah village.jpg", "Surviving stone sanctuary walls and carved pillars of the Bhim ki Chauri temple at Darra."],
  ["013", "image", "Fragmented sculpture of Dakshinamurti Shiva, 6th century CE, Ahichhatra, Gupta Period, National Museum, New Delhi.jpg", "Sixth-century Gupta terracotta Dakshinamurti Shiva panel from the Ahichhatra Shiva temple, now in the National Museum, New Delhi."],
  ["020", "image", "Bhitari pillar inscription.jpg", "Skandagupta’s Gupta Brahmi inscription recording the Vishnu temple and pillar at Bhitari."],
  ["030", "image", "Eran Budhagupta pillar built circa 476–495 CE.jpg", "The monolithic sandstone Garuda standard of Budhagupta at Eran."],
  ["031", "image", "Eran - Monolithic Varaha and ruined Vishnu Temple in background.jpg", "The monolithic Varaha boar at Eran with the ruined Vishnu temple in the background."],
  ["034", "image", "Ekmukha-linga, circa 5th century CE, Gupta Period, Khoh, Madhya Pradesh, housed in the Allahabad Museum.jpg", "Fifth-century sandstone single-faced Shiva linga from Khoh, now in the Allahabad Museum."],
  ["038", "image", "0111321 Sondhni Vijayastambha, Mandasor Victory Pillars site, Mandsaur Madhya Pradesh 030.jpg", "Yashodharman’s carved sandstone victory pillar shaft at Sondani, near Mandsaur."],
  ["040", "image", "Ajaygarh temples.jpg", "Early stone temple remains at Ajaigarh in Panna district."],
  ["041", "image", "Kunda(MadhyaPradesh)Gupta-Tempel.jpg", "The small flat-roofed fifth-century sandstone shrine at Kunda, near Tigawa."],
  ["042", "image", "Wallsbayana.jpg", "Hilltop fortifications of Bijayagadh at Bayana, where Vishnuvardhana’s 372 CE sacrificial pillar stands."],
  ["051", "image", "380 CE Chandragupta II Mathura Lakulisa Pillar Inscription.jpg", "Chandragupta II’s 380 CE Shaiva pillar inscription from Mathura."],
  ["052", "image", "Bilsad pillar inscription of Kumaragupta in the Year 96.jpg", "Kumaragupta I’s 415 CE pillar inscription recording the Mahasena temple complex at Bilsar."],
  ["053", "image", "461 CE Kahaum pillar inscription, Kakubha, Jainism, Skandagupta.jpg", "Skandagupta-era inscription of 461 CE on Madra’s Jain pillar at Kahaon."],
  ["054", "image", "408 CE Gadhwa stone inscription, Sanskrit, Hinduism, Chandragupta II and Kumaragupta.jpg", "Fifth-century Gupta stone inscription recording the charitable foundation at Garhwa."],
  ["062", "image", "Excavations at Bhita.jpg", "Marshall’s field photograph of the excavated ancient settlement at Bhita."],
  ["064", "image", "Inscriptions on the Bihar Pillar.jpg", "Cunningham’s survey record of the inscribed sandstone pillar from Bihar Sharif."],
  ["065", "image", "Son Bhandar Caves, Rajgir.jpg", "Rock-cut façade and entrance of the Son Bhandar Jain caves at Rajgir."],
  ["069", "image", "Buddhist Stupa at Kesariya at Champaran (east) district of Bihar, India. 30.jpg", "The terraced brick Buddhist stupa rising in stepped tiers at Kesariya."],
  ["073", "image", "Brick structures on mound at Bangarh at Gangarampur in Dakshin Dinajpur district 39.jpg", "Excavated brick walls and structures across the ancient mound at Bangarh."],
  ["086", "image", "Head of Buddha Shakyamuni LACMA M.79.8.jpg", "Fourth-century terracotta head of the Buddha excavated from the Devni Mori stupa, now at LACMA."],
  ["092", "image", "Hidimba Tekdi, Mansar Excavations Site (MNS III).jpg", "Excavated Vakataka brick sanctuary terraces on Hidimba Tekdi (MNS III) at Mansar."],
  ["120", "image", "473 CE, Mandsaur inscription of the Silk Weavers Guild, now at Gujri Mahal Gwalior, Madhya Pradesh.jpg", "The 473 CE Mandsaur stone inscription of the silk weavers’ guild recording the Dashapura Sun temple, now in Gujari Mahal Museum, Gwalior."],
  ["124", "image", "534 CE Mandasor stone inscription, Shaivism Well Construction, Yasodharman Vishnuvarhana, Sanskrit.jpg", "Yashodharman-Vishnuvardhana’s Mandasor stone inscription recording Nirdosha’s memorial well."],
  ["128", "image", "Gwalior Fort, Gwalior, Madhya Pradesh 04.jpg", "The sandstone hilltop plateau of Gwalior Fort, site of Matricheta’s early sixth-century Sun temple."],
  ["130", "image", "Ashoka Pillar in Allahabad.jpg", "The inscribed sandstone pillar in Allahabad Fort bearing Samudragupta’s Prayaga Prashasti."],
  ["130", "detailImage", "Allahabad stone pillar inscription of Samudragupta.jpg", "Samudragupta’s Gupta Brahmi Prayaga Prashasti inscription on the Allahabad pillar."],
];

function normalizedTitle(title: string): string {
  return title.normalize("NFC").replaceAll("_", " ").trim();
}

function creditedTitle(url?: string): string | undefined {
  if (!url) return;
  const parsed = new URL(url);
  if (parsed.origin !== COMMONS || !parsed.pathname.startsWith("/wiki/File:")) return;
  return normalizedTitle(decodeURIComponent(parsed.pathname.slice("/wiki/".length)));
}

function filePage(title: string): string {
  const encoded = encodeURIComponent(title.slice("File:".length).replaceAll(" ", "_"))
    .replace(/[!'()*]/g, (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase());
  return COMMONS + "/wiki/File:" + encoded;
}

function plainText(html = ""): string {
  return html
    .replace(/<span\b[^>]*display:\s*none[^>]*>[^<]*<\/span>/gi, "")
    .replace(/<\/(?:div|p|li)>|<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:#(x[\da-f]+|\d+)|([a-z]+));/gi, (entity, numeric: string, named: string) => {
      if (numeric) {
        const value = numeric[0].toLowerCase() === "x"
          ? Number.parseInt(numeric.slice(1), 16)
          : Number.parseInt(numeric, 10);
        return value <= 0x10ffff ? String.fromCodePoint(value) : entity;
      }
      const entities: Record<string, string> = {
        amp: "&", apos: "'", gt: ">", lt: "<", nbsp: " ", quot: '"', ndash: "–", mdash: "—",
        rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", middot: "·",
      };
      return entities[named.toLowerCase()] ?? entity;
    })
    .replace(/\s+/g, " ").trim();
}

function attribution(page: CommonsPage, info: WikimediaImage) {
  const read = (key: string) => plainText(info.extmetadata[key]?.value);
  const terms = read("UsageTerms");
  const shortName = read("LicenseShortName");
  const cc = /^CC BY(-SA)? ([1-4]\.\d)(?: ([A-Z]{2}))?$/.exec(shortName);
  const licence = cc || shortName === "CC0" || shortName === "Public domain" ? shortName : undefined;
  const restricted = /\b(?:NC|ND|non[\s-]*commercial|no[\s-]*deriv\w*|copyrighted|fair[\s-]*use)\b/i;
  if (!licence || restricted.test(shortName + " " + terms)) {
    throw new Error("ineligible Commons licence " + JSON.stringify(shortName || terms));
  }
  // Commons spells the photographer’s surname correctly in the Girnar file title;
  // anonymous ancient LACMA public-domain works store museum attribution in Credit rather than Artist.
  const artist =
    read("Artist") ||
    (licence === "Public domain" && page.title.includes("LACMA")
      ? "Los Angeles County Museum of Art (LACMA)"
      : "");
  const credit = artist === "D.H.Skyes" ? "D. H. Sykes" : artist;
  if (!credit || /<[^>]*>|&(?:#\w+|[a-z]+);/i.test(credit)) {
    throw new Error("missing or malformed Commons author");
  }
  const licenceUrl = cc
    ? "https://creativecommons.org/licenses/" + (cc[1] ? "by-sa" : "by") + "/" + cc[2] + "/" + (cc[3] ? cc[3].toLowerCase() + "/" : "")
    : licence === "CC0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : undefined;
  if (licenceUrl) {
    const reported = new URL(read("LicenseUrl"));
    if (reported.host !== "creativecommons.org"
      || !(reported.pathname + "/").startsWith(new URL(licenceUrl).pathname)) {
      throw new Error("Commons licence URL disagrees with " + licence);
    }
  }
  return { credit, creditUrl: filePage(page.title), licence, ...(licenceUrl ? { licenceUrl } : {}) };
}

async function wikimediaFetch(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    await Bun.sleep(250);
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(25_000) });
    if (response.ok) return response;
    await response.body?.cancel();
    if (attempt >= 3 || ![429, 500, 502, 503, 504].includes(response.status)) {
      throw new Error("Wikimedia HTTP " + response.status + " for " + url);
    }
    const retryAfter = response.headers.get("Retry-After");
    const seconds = Number(retryAfter);
    const delay = retryAfter && !Number.isFinite(seconds)
      ? Date.parse(retryAfter) - Date.now()
      : seconds * 1000;
    await Bun.sleep(Math.max(1500 * 2 ** attempt, delay || 0));
  }
}

async function lookup(titles: string[]): Promise<Map<string, CommonsPage>> {
  const pages = new Map<string, CommonsPage>();
  const unique = [...new Set(titles)];
  for (let start = 0; start < unique.length; start += 12) {
    const batch = unique.slice(start, start + 12);
    const query = new URLSearchParams({
      action: "query", format: "json", formatversion: "2", redirects: "1",
      titles: batch.join("|"), prop: "imageinfo", iiprop: "url|size|mime|extmetadata",
      iiurlwidth: String(LONG_EDGE),
      iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl|UsageTerms",
    });
    const result = await (await wikimediaFetch(COMMONS + "/w/api.php?" + query)).json() as CommonsResponse;
    if (result.error || !result.query) throw new Error(result.error?.info || "Commons returned no file pages");
    const aliases = new Map(
      [...(result.query.normalized ?? []), ...(result.query.redirects ?? [])].map(({ from, to }) => [from, to]),
    );
    const returned = new Map(result.query.pages.map((page) => [page.title, page]));
    for (const title of batch) {
      let resolved = title;
      for (let hops = 0; hops <= aliases.size && aliases.has(resolved); hops++) {
        resolved = aliases.get(resolved)!;
      }
      const page = returned.get(resolved);
      if (page?.imageinfo?.length) pages.set(title, page);
    }
  }
  return pages;
}

function mediaUrl(raw: string): string {
  const url = new URL(raw);
  if (url.protocol !== "https:" || !["thumb.wikimedia.org", "upload.wikimedia.org"].includes(url.host)) {
    throw new Error("unexpected Commons media host " + url.origin);
  }
  url.search = "";
  return url.href;
}

async function readJpeg(bytes: Buffer) {
  if (bytes.length <= MIN_BYTES || !bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    throw new Error("expected a JPEG larger than 15 KiB");
  }
  const { format, width, height } = await sharp(bytes).metadata();
  const ratio = width / height;
  if (format !== "jpeg" || !width || !height || ratio < 0.5 || ratio > 2.5) {
    throw new Error("JPEG dimensions outside the supported 0.5–2.5 aspect ratio");
  }
  return { width, height };
}

async function download(info: WikimediaImage): Promise<Buffer> {
  if (!["image/jpeg", "image/png", "image/tiff", "image/webp"].includes(info.mime)) {
    throw new Error("unsupported Commons MIME type " + info.mime);
  }
  const url = mediaUrl(info.thumburl ?? info.url);
  let response: Response;
  try {
    response = await wikimediaFetch(url);
  } catch (error) {
    const original = mediaUrl(info.url);
    if (url === original || info.size > 12_000_000) throw error;
    response = await wikimediaFetch(original);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  return sharp(bytes, { failOn: "warning" })
    .rotate()
    .resize({ width: LONG_EDGE, height: LONG_EDGE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 87, mozjpeg: true })
    .toBuffer();
}

function filenameFor(id: string, role: Role): string {
  if (!/^\d{3}$/.test(id) || id === EXCLUDED_SITE) throw new Error("ineligible catalogue ID " + id);
  return id + (role === "detailImage" ? "-detail.jpg" : ".jpg");
}

function makeJobs(document: CatalogueDocument, upgrades: boolean): Job[] {
  const sites = new Map(document.sites.map((site) => [site.id, site]));
  const titles = new Set<string>();
  const targets = new Set<string>();
  const jobs = selections.map(([id, role, file, caption]) => {
    const target = filenameFor(id, role);
    const site = sites.get(id);
    if (!site || !caption || plainText(caption) !== caption) throw new Error("invalid selection for " + id);
    const title = normalizedTitle("File:" + file);
    if (titles.has(title) || targets.has(target)) throw new Error("duplicate selection for " + target + ": " + title);
    titles.add(title);
    targets.add(target);
    const otherRole = role === "image" ? "detailImage" : "image";
    if (creditedTitle(site[otherRole]?.creditUrl) === title) {
      throw new Error(id + ": primary and detail use the same Commons file");
    }
    return { site, role, title, caption, upgrade: false };
  });
  if (upgrades) {
    for (const site of document.sites) {
      const image = site.image;
      const title = creditedTitle(image?.creditUrl);
      if (site.id === EXCLUDED_SITE || !image || !title || image.width >= 800 || image.src !== "/sites/" + filenameFor(site.id, "image")) continue;
      if (jobs.some((job) => job.site === site && job.role === "image")) continue;
      jobs.push({ site, role: "image", title, caption: image.caption, upgrade: true });
    }
  }
  return jobs;
}

function checksum(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

async function verifySelection({ site, role, title, caption }: Job) {
  const image = site[role];
  const filename = filenameFor(site.id, role);
  if (image?.src !== "/sites/" + filename || creditedTitle(image.creditUrl) !== title
    || image.caption !== caption || !image.credit || plainText(image.credit) !== image.credit
    || !/^(?:CC BY(?:-SA)? [1-4]\.\d(?: [A-Z]{2})?|CC0|Public domain)$/.test(image.licence)) {
    throw new Error(site.id + ": catalogue differs from verified selection " + title);
  }
  const bytes = await readFile(join(MEDIA, filename));
  const { width, height } = await readJpeg(bytes);
  if (width !== image.width || height !== image.height || Math.max(width, height) < MIN_CURATED_EDGE) {
    throw new Error(filename + ": JPEG dimensions differ from the catalogue or fall below the minimum");
  }
  if (role === "detailImage") {
    if (!site.image) throw new Error(site.id + ": detail requires a primary");
    const primary = await readFile(join(MEDIA, filenameFor(site.id, "image")));
    if (checksum(bytes) === checksum(primary)) throw new Error(site.id + ": repeated image bytes");
  }
}

async function check(document: CatalogueDocument) {
  for (const job of makeJobs(document, false)) await verifySelection(job);
  console.log("Verified " + selections.length + " curated JPEGs and catalogue attributions.");
}

async function apply(document: CatalogueDocument, initial: string, upgrades: boolean) {
  const jobs = makeJobs(document, upgrades);
  const pending: Job[] = [];
  for (const job of jobs) {
    if (!job.upgrade && creditedTitle(job.site[job.role]?.creditUrl) === job.title
      && job.site[job.role]?.caption === job.caption) {
      try {
        await verifySelection(job);
        continue;
      } catch (error) {
        console.log("Re-verifying " + job.site.id + " " + job.role + ": " + String(error));
      }
    }
    pending.push(job);
  }
  const total = pending.length;
  const pages = await lookup(pending.map((job) => job.title));
  const staged: { job: Job; image: SiteImage; bytes: Buffer }[] = [];
  const skipped: { site: string; role: string; reason: string }[] = [];
  await Promise.all(Array.from({ length: 3 }, async () => {
    let job: Job | undefined;
    while ((job = pending.shift())) {
      const { site, role, title, upgrade } = job;
      try {
        const page = pages.get(title);
        const info = page?.imageinfo?.[0];
        if (!page || !info) throw new Error("Commons file page was not found");
        if (upgrade && info.width <= site.image!.width) throw new Error("Commons source has no extra width");
        const other = role === "image" ? site.detailImage : site.image;
        if (creditedTitle(other?.creditUrl) === page.title) throw new Error("same Commons file as the other view");
        const credit = attribution(page, info);
        const filename = filenameFor(site.id, role);
        const bytes = await download(info);
        const { width, height } = await readJpeg(bytes);
        if ((!upgrade && Math.max(width, height) < MIN_CURATED_EDGE) || (upgrade && width < 800)) {
          throw new Error("insufficient native resolution at the target size");
        }
        const image = {
          ...(upgrade && site.image?.date ? { date: site.image.date } : {}),
          src: "/sites/" + filename, caption: job.caption, ...credit, width, height,
        };
        staged.push({ job, image, bytes });
      } catch (error) {
        skipped.push({ site: site.id + " " + site.name, role: upgrade ? "primary upgrade" : role, reason: String(error) });
      }
      const completed = staged.length + skipped.length;
      if (completed % 25 === 0) console.log("Checked " + completed + " of " + total + " Commons files.");
    }
  }));

  if (await readFile(CATALOGUE, "utf8") !== initial) {
    throw new Error("catalogue changed during curation. Re-run against the latest file.");
  }

  const temporary = await mkdtemp(join(tmpdir(), "in-map-photos-"));
  let upgradesCount = 0;
  let missingCount = 0;
  try {
    const ordered = staged.sort((a, b) =>
      a.job.site.id.localeCompare(b.job.site.id) || Number(a.job.role === "detailImage") - Number(b.job.role === "detailImage"),
    );
    for (const { job, bytes, image } of ordered) {
      const { site, role, upgrade } = job;
      const filename = filenameFor(site.id, role);
      if (role === "detailImage" && !site.image) {
        skipped.push({ site: site.id + " " + site.name, role, reason: "primary image unavailable" });
        continue;
      }
      if (role === "detailImage") {
        const primary = await readFile(join(MEDIA, filenameFor(site.id, "image")));
        if (checksum(bytes) === checksum(primary)) {
          skipped.push({ site: site.id + " " + site.name, role, reason: "same JPEG bytes as primary" });
          continue;
        }
      }
      const stagedPath = join(temporary, filename);
      await writeFile(stagedPath, bytes);
      await rename(stagedPath, join(MEDIA, filename));
      if (upgrade) upgradesCount++;
      if (role === "image" && !site.image) missingCount++;
      site[role] = image;
    }
    const updated = JSON.stringify(document, null, 2) + "\n";
    if (updated !== initial) {
      const stagedCatalogue = join(temporary, "catalogue.json");
      await writeFile(stagedCatalogue, updated);
      await rename(stagedCatalogue, CATALOGUE);
    }
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }

  console.table({
    "Sites with a detail photo": document.sites.filter((site) => site.detailImage).length,
    "Primary images upgraded": upgradesCount,
    "Previously unillustrated sites given a primary photo": missingCount,
  });
  if (skipped.length) console.table(skipped.sort((a, b) => a.site.localeCompare(b.site)));
  const noDetail = document.sites.filter((site) => !site.detailImage);
  if (noDetail.length) {
    console.log("No verified second view: " + noDetail.filter((site) => site.id !== EXCLUDED_SITE).map((site) => site.id).join(", "));
    console.log("Excluded by catalogue policy: " + EXCLUDED_SITE);
  }
  if (skipped.some(({ role }) => role !== "primary upgrade")) process.exitCode = 1;
}

const args = process.argv.slice(2);
if (!(args.length === 1 && args[0] === "--check")
  && !(args[0] === "--apply" && (args.length === 1 || (args.length === 2 && args[1] === "--upgrade-primaries")))) {
  throw new Error("Usage: bun scripts/curate-photos.ts --check | --apply [--upgrade-primaries]");
}
const initial = await readFile(CATALOGUE, "utf8");
const document = JSON.parse(initial) as CatalogueDocument;
if (args[0] === "--check") await check(document);
else await apply(document, initial, args.includes("--upgrade-primaries"));
