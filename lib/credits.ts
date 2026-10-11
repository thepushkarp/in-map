export type Credit = {
  /** What the source provides. */
  subject: string;
  source: string;
  href: string;
  /** Licence or processing note shown after the source. */
  note?: string;
};

/**
 * Credits for the map layers, shown in the info popover. Kept here, not in the MapLibre style, so
 * the popover is the one place that lists them (the built-in attribution control is not used).
 * Add a line whenever a layer or dataset is added.
 */
export const CREDITS: readonly Credit[] = [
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
