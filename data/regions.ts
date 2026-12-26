// Historical region labels displayed as subtle tracked cartographic lettering at broad overview zoom.
// Each region provides ordered candidate anchors in open geographic corridors so collision-aware
// placement avoids city labels, clusters, and rivers rather than stacking text.
export type AncientRegion = {
  name: string;
  coordinates: [number, number];
  anchors?: readonly [number, number][];
  minZoom: number;
  maxZoom: number;
  rotate: number;
};

export const ANCIENT_REGIONS: readonly AncientRegion[] = [
  {
    name: "MAGADHA",
    coordinates: [85.6, 24.05],
    anchors: [
      [85.6, 24.05],
      [86.1, 24.35],
      [84.9, 24.0],
    ],
    rotate: -5,
    minZoom: 3.4,
    maxZoom: 5.9,
  },
  {
    name: "MALAVA",
    coordinates: [75.05, 22.8],
    anchors: [
      [75.05, 22.8],
      [76.45, 22.55],
      [74.7, 23.4],
    ],
    rotate: -4,
    minZoom: 3.4,
    maxZoom: 5.9,
  },
  {
    name: "SAURASHTRA",
    coordinates: [70.4, 21.85],
    anchors: [
      [70.4, 21.85],
      [70.85, 22.55],
      [70.5, 21.35],
    ],
    rotate: 0,
    minZoom: 3.4,
    maxZoom: 5.9,
  },
  {
    name: "VANGA",
    coordinates: [89.8, 23.2],
    anchors: [
      [89.8, 23.2],
      [89.4, 22.7],
      [90.2, 23.8],
    ],
    rotate: 4,
    minZoom: 3.4,
    maxZoom: 5.9,
  },
  {
    name: "DAKSHINAPATHA",
    coordinates: [77.8, 18.25],
    anchors: [
      [77.8, 18.25],
      [77.4, 17.6],
      [78.5, 18.7],
    ],
    rotate: -5,
    minZoom: 3.4,
    maxZoom: 5.9,
  },
  // Mountain ranges, lettered in the same spaced capitals but in ink, since they name the land itself.
  { name: "HIMALAYA", coordinates: [82.4, 29.75], anchors: [[82.4, 29.75], [80.4, 30.7], [85.2, 28.6]], rotate: 17, minZoom: 3.4, maxZoom: 5.9 },
  { name: "HINDU KUSH", coordinates: [70.6, 35.7], anchors: [[70.6, 35.7], [69.4, 35.4]], rotate: -14, minZoom: 3.4, maxZoom: 5.9 },
  { name: "VINDHYA", coordinates: [79.6, 23.35], anchors: [[79.6, 23.35], [78.4, 22.95], [80.9, 23.9]], rotate: -8, minZoom: 3.4, maxZoom: 5.9 },
  { name: "ARAVALLI", coordinates: [73.9, 25.6], anchors: [[73.9, 25.6], [74.6, 26.5]], rotate: -52, minZoom: 3.4, maxZoom: 5.9 },
  { name: "WESTERN GHATS", coordinates: [74.4, 15.4], anchors: [[74.4, 15.4], [74.0, 16.6], [75.0, 14.0]], rotate: 76, minZoom: 3.4, maxZoom: 5.9 },
];

/** Names in `ANCIENT_REGIONS` that are mountain ranges rather than historical regions. */
export const RANGE_NAMES: ReadonlySet<string> = new Set([
  "HIMALAYA",
  "HINDU KUSH",
  "VINDHYA",
  "ARAVALLI",
  "WESTERN GHATS",
]);
