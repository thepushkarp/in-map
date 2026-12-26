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
];
