export type ReignId =
  | "all"
  | "chandragupta-i"
  | "samudragupta"
  | "chandragupta-ii"
  | "kumaragupta-i"
  | "skandagupta"
  | "later-imperial"
  | "post-imperial";

export type NeighbourId =
  | "vakatakas"
  | "western-kshatrapas"
  | "kamarupa"
  | "licchavis"
  | "aulikaras"
  | "yaudheyas"
  | "nagas";

export type ReignStop = {
  id: ReignId;
  label: string;
  shortLabel: string;
  startYear: number;
  endYear: number;
  dateRange: string;
  coinSrc: string | null;
  coinCaption: string | null;
  empireFeatureId: string | null;
  neighbourFeatureIds: readonly NeighbourId[];
  summary: string;
  fillColor: string;
  edgeColor: string;
};

export type NeighbourLabel = {
  id: NeighbourId;
  name: string;
  /** [longitude, latitude] visual anchor inside the neighbour polygon. */
  coordinates: readonly [number, number];
  note: string;
};

export const REIGNS: readonly ReignStop[] = [
  {
    id: "all",
    label: "All eras",
    shortLabel: "All",
    startYear: 319,
    endYear: 675,
    dateRange: "319–675 CE",
    coinSrc: null,
    coinCaption: null,
    empireFeatureId: null,
    neighbourFeatureIds: [],
    summary:
      "Dated inscriptions, stone temples, rock-cut caves and brick shrines across the subcontinent from 319 to 675 CE.",
    fillColor: "#B87A40",
    edgeColor: "#8A5427",
  },
  {
    id: "chandragupta-i",
    label: "Chandragupta I",
    shortLabel: "Chandragupta I",
    startYear: 319,
    endYear: 335,
    dateRange: "319–335 CE",
    coinSrc: "/coins/chandragupta-i.jpg",
    coinCaption: "Gold dinar depicting Chandragupta I and Queen Kumaradevi",
    empireFeatureId: "gupta-chandragupta-i",
    neighbourFeatureIds: ["vakatakas", "western-kshatrapas", "kamarupa", "licchavis", "yaudheyas", "nagas"],
    summary:
      "Chandragupta I united Magadha with the Licchavi kingdom by marriage and began the Gupta era in 319 CE.",
    fillColor: "#D97B29",
    edgeColor: "#9E4612",
  },
  {
    id: "samudragupta",
    label: "Samudragupta",
    shortLabel: "Samudragupta",
    startYear: 335,
    endYear: 375,
    dateRange: "335–375 CE",
    coinSrc: "/coins/samudragupta.jpg",
    coinCaption: "Gold dinar of Samudragupta",
    empireFeatureId: "gupta-samudragupta",
    neighbourFeatureIds: ["vakatakas", "western-kshatrapas", "kamarupa", "licchavis"],
    summary:
      "Harishena's inscription on the Allahabad pillar lists the northern kings Samudragupta annexed and the southern rulers who paid him tribute.",
    fillColor: "#D45E2A",
    edgeColor: "#9A3412",
  },
  {
    id: "chandragupta-ii",
    label: "Chandragupta II",
    shortLabel: "Chandragupta II",
    startYear: 375,
    endYear: 415,
    dateRange: "375–415 CE",
    coinSrc: "/coins/chandragupta-ii.jpg",
    coinCaption: "Archer-type gold dinar of Chandragupta II",
    empireFeatureId: "gupta-chandragupta-ii",
    neighbourFeatureIds: ["vakatakas", "kamarupa", "licchavis"],
    summary:
      "Chandragupta II took western Malwa and Gujarat from the Western Kshatrapas and left dated cave inscriptions at Udayagiri in 401 CE.",
    fillColor: "#C84628",
    edgeColor: "#8E2210",
  },
  {
    id: "kumaragupta-i",
    label: "Kumaragupta I",
    shortLabel: "Kumaragupta I",
    startYear: 415,
    endYear: 455,
    dateRange: "415–455 CE",
    coinSrc: "/coins/kumaragupta-i.jpg",
    coinCaption: "Gold dinar of Kumaragupta I",
    empireFeatureId: "gupta-kumaragupta-i",
    neighbourFeatureIds: ["vakatakas", "kamarupa", "licchavis", "aulikaras"],
    summary:
      "Stone temples and dated copper-plate land grants survive from Malwa to north Bengal across Kumaragupta I's forty-year reign.",
    fillColor: "#C23F2B",
    edgeColor: "#861E14",
  },
  {
    id: "skandagupta",
    label: "Skandagupta",
    shortLabel: "Skandagupta",
    startYear: 455,
    endYear: 467,
    dateRange: "455–467 CE",
    coinSrc: "/coins/skandagupta.jpg",
    coinCaption: "Archer-type gold dinar of Skandagupta",
    empireFeatureId: "gupta-skandagupta",
    neighbourFeatureIds: ["vakatakas", "kamarupa", "licchavis", "aulikaras"],
    summary:
      "Inscriptions at Junagadh and Bhitari record the breach and repair of the Sudarshana dam in Gupta years 136 to 138 (455–457 CE), and Skandagupta's defeat of the Hunas.",
    fillColor: "#CC5429",
    edgeColor: "#8F2C12",
  },
  {
    id: "later-imperial",
    label: "Later Imperial Guptas",
    shortLabel: "Later imperial",
    startYear: 467,
    endYear: 550,
    dateRange: "467–550 CE",
    coinSrc: "/coins/later-imperial.jpg",
    coinCaption: "Gold dinar of Narasimhagupta Baladitya",
    empireFeatureId: "gupta-later-imperial",
    neighbourFeatureIds: ["vakatakas", "kamarupa", "licchavis", "aulikaras"],
    summary:
      "Budhagupta, Narasimhagupta and later rulers held Magadha and Bengal while Huna invasions and regional dynasties redrew central India.",
    fillColor: "#D48838",
    edgeColor: "#945418",
  },
  {
    id: "post-imperial",
    label: "Post-Imperial Continuity",
    shortLabel: "Post-Imperial",
    startYear: 550,
    endYear: 675,
    dateRange: "550–675 CE",
    coinSrc: null,
    coinCaption: null,
    empireFeatureId: null,
    neighbourFeatureIds: ["kamarupa", "licchavis"],
    summary:
      "After imperial coinage ended around 550 CE, builders in Bihar, Malwa, Odisha and Chhattisgarh kept working in Gupta architectural forms.",
    fillColor: "#B87A40",
    edgeColor: "#8A5427",
  },
];

export const REIGNS_BY_ID: ReadonlyMap<ReignId, ReignStop> = new Map(
  REIGNS.map((reign) => [reign.id, reign]),
);

export const NEIGHBOUR_LABELS: readonly NeighbourLabel[] = [
  {
    id: "vakatakas",
    name: "Vakatakas",
    coordinates: [77.9, 19.9],
    note: "Deccan dynasty allied with the Guptas by marriage; patrons of Ajanta and Ramtek.",
  },
  {
    id: "western-kshatrapas",
    name: "Western Kshatrapas",
    coordinates: [72.4, 22.6],
    note: "Saka rulers of Gujarat and western Malwa until Chandragupta II's conquest around 400 CE.",
  },
  {
    id: "kamarupa",
    name: "Kamarupa",
    coordinates: [92.6, 26.5],
    note: "Brahmaputra valley kingdom recorded as a frontier tributary in the Allahabad pillar inscription.",
  },
  {
    id: "licchavis",
    name: "Licchavis",
    coordinates: [85.5, 28.2],
    note: "Licchavi kings ruled the Kathmandu valley in this period. The Guptas were tied to a Licchavi family through Queen Kumaradevi, but it is debated which branch she came from.",
  },
  {
    id: "aulikaras",
    name: "Aulikaras",
    coordinates: [75.3, 23.9],
    note: "Dashapura rulers of western Malwa who dated temples and reservoirs in the Malava era.",
  },
  {
    id: "yaudheyas",
    name: "Yaudheyas",
    coordinates: [75.8, 29.7],
    note: "Warrior republic of the eastern Punjab and Haryana, named in the Allahabad pillar among the peoples who paid tribute to Samudragupta.",
  },
  {
    id: "nagas",
    name: "Nagas",
    coordinates: [78.0, 24.9],
    note: "Naga kings ruled from Padmavati and nearby cities until Samudragupta uprooted them, as the Allahabad pillar records.",
  },
];

export const NEIGHBOUR_LABELS_BY_ID: ReadonlyMap<NeighbourId, NeighbourLabel> = new Map(
  NEIGHBOUR_LABELS.map((item) => [item.id, item]),
);
