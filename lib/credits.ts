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
    note: "129 entries; UNESCO Tentative List 6805, ASI & Siddham references",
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
    subject: "Site icon (Chandragupta II gold dinara, c. 400 CE)",
    source: "Cleveland Museum of Art (1977.62)",
    href: "https://clevelandart.org/art/1977.62",
    note: "CC0 Public Domain",
  },
  {
    subject: "State boundaries",
    source: "DataMeet",
    href: "https://datameet.org/",
    note: "CC BY 4.0, simplified",
  },
  {
    subject: "Country boundaries, land and rivers",
    source: "Natural Earth",
    href: "https://www.naturalearthdata.com/",
  },
  {
    subject: "Terrain",
    source: "Mapzen and AWS Terrain Tiles",
    href: "https://github.com/tilezen/joerd/blob/master/docs/attribution.md",
  },
];
