export type Credit = {
  /** What the source provides. */
  subject: string;
  source: string;
  href: string;
  /** Licence or processing note shown after the source. */
  note?: string;
};

/**
 * Credits for the map layers and datasets, shown in the info popover. Kept here, not in the
 * MapLibre style, so the popover is the one place that lists them (the built-in attribution
 * control is not used). Add a line whenever a layer or dataset is added.
 */
export const CREDITS: readonly Credit[] = [
  {
    subject: "Gupta sites catalogue",
    source: "Architecture of the Gupta Age",
    href: "https://whc.unesco.org/en/tentativelists/6805/",
    note: "UNESCO Tentative List 6805, ASI & Siddham references",
  },
  {
    subject: "Political extents by reign",
    source: "Jay Vardhan Singh",
    href: "https://x.com/Jayvtweets",
    note: "Outlines of the Guptas and their neighbours redrawn from his maps; all boundaries are approximate",
  },
  {
    subject: "Epigraphic database",
    source: "Siddham (Royal Asiatic Society)",
    href: "https://siddham.network/",
    note: "CC BY-SA 4.0",
  },
  {
    subject: "Monument photographs",
    source: "Wikimedia Commons & ASI",
    href: "https://commons.wikimedia.org/",
    note: "individual author credits and licences on each site card",
  },
  {
    subject: "Gupta gold dinar medallions",
    source: "LACMA, Cleveland Museum of Art, British Museum & CNG",
    href: "https://commons.wikimedia.org/wiki/Category:Coins_of_the_Gupta_Empire",
    note: "Public Domain, CC0 & CC BY-SA museum numismatic photographs",
  },
  {
    subject: "Physical geography",
    source: "Modern terrain, rivers and coastlines",
    href: "https://www.naturalearthdata.com/",
    note: "shown for orientation only; river courses and coastlines have changed since the Gupta period",
  },
  {
    subject: "Land, coastlines and rivers",
    source: "Natural Earth",
    href: "https://www.naturalearthdata.com/",
    note: "with Natural Earth Betwa and Son tributaries plus a curated Ken course; note that the Brahmaputra follows its modern post-1787 Jamuna course rather than its ancient channel east of the Madhupur tract",
  },
  {
    subject: "Modern Indian state boundaries",
    source: "Survey of India-aligned India Maps Data (post-2019)",
    href: "https://github.com/udit-001/india-maps-data",
    note: "simplified to 36 states and union territories for the optional state overlay and filter",
  },
  {
    subject: "Terrain",
    source: "Mapzen and AWS Terrain Tiles",
    href: "https://github.com/tilezen/joerd/blob/master/docs/attribution.md",
  },
  {
    subject: "Satellite imagery",
    source: "Esri World Imagery",
    href: "https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9",
    note: "Esri, Maxar, Earthstar Geographics, and the GIS User Community",
  },
  {
    subject: "Music (Veena — Rāga Kīravāṇī)",
    source: "Veena Alapana in Rāga Kīravāṇī — L. Ramakrishnan",
    href: "https://commons.wikimedia.org/wiki/File:Kiravani-L_Ramakrishnan.ogg",
    note: "Solo Saraswati veena · CC0 Public Domain",
  },
  {
    subject: "Music (Veena — Rāga Rītigauḷa)",
    source: "Shri Nilotpala Nayike on Veena — L. Ramakrishnan",
    href: "https://commons.wikimedia.org/wiki/File:Shri_Nilotpala_Nayike,_rendered_on_the_Veena_by_L_Ramakishnan.ogg",
    note: "Solo Saraswati veena · CC0 Public Domain",
  },
  {
    subject: "Music (Veena — Rāga Bhairavī)",
    source: "Viriboni Varnam on Veena — Pushpa Srivatsan",
    href: "https://commons.wikimedia.org/wiki/File:Viriboni,_rendered_on_the_Veena.ogg",
    note: "Solo Saraswati veena (Veena Dhanam bani, 1976) · CC0 Public Domain",
  },
  {
    subject: "Music (Veena — Haratanaya Sree)",
    source: "Haratanaya Sree — Veena Kinhal",
    href: "https://commons.wikimedia.org/wiki/File:Veena_Kinhal_-_01_-_Haratanaya_Sree.ogg",
    note: "Solo Saraswati veena (Tribute to Veena Raja Rao) · CC0 Public Domain",
  },
  {
    subject: "Player artwork",
    source: "Samudragupta lyrist dinar — photo by SpeakingArch",
    href: "https://commons.wikimedia.org/wiki/File:Samudragupta-Lyrist-Dinar.jpg",
    note: "CC BY-SA 4.0; resized, and shown in a round frame",
  },
];
