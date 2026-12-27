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
  | "nagas"
  | "kadambas"
  | "pallavas"
  | "kidarites"
  | "hunas"
  | "maitrakas"
  | "maukharis"
  | "pushyabhutis"
  | "later-guptas"
  | "gauda"
  | "chalukyas"
  | "western-gangas"
  | "salankayanas"
  | "vishnukundins"
  | "kalinga"
  | "samatata"
  | "anuradhapura"
  | "traikutakas";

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
    neighbourFeatureIds: [
      "vakatakas",
      "western-kshatrapas",
      "kamarupa",
      "licchavis",
      "yaudheyas",
      "nagas",
      "pallavas",
      "salankayanas",
      "anuradhapura",
    ],
    summary:
      "Chandragupta I united Magadha with the Licchavi kingdom by marriage and began the Gupta era in 319 CE.",
    fillColor: "#F7C644",
    edgeColor: "#E6A81E",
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
    neighbourFeatureIds: [
      "vakatakas",
      "western-kshatrapas",
      "kamarupa",
      "licchavis",
      "pallavas",
      "kadambas",
      "western-gangas",
      "salankayanas",
      "kalinga",
      "samatata",
      "anuradhapura",
    ],
    summary:
      "Harishena's inscription on the Allahabad pillar lists the northern kings Samudragupta annexed and the southern rulers who paid him tribute.",
    fillColor: "#F59B1A",
    edgeColor: "#E0820C",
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
    neighbourFeatureIds: [
      "vakatakas",
      "kamarupa",
      "licchavis",
      "pallavas",
      "kadambas",
      "kidarites",
      "western-gangas",
      "salankayanas",
      "kalinga",
      "samatata",
      "anuradhapura",
    ],
    summary:
      "Chandragupta II took western Malwa and Gujarat from the Western Kshatrapas and left dated cave inscriptions at Udayagiri in 401 CE.",
    fillColor: "#F59216",
    edgeColor: "#DF7A0A",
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
    neighbourFeatureIds: [
      "vakatakas",
      "kamarupa",
      "licchavis",
      "aulikaras",
      "pallavas",
      "kadambas",
      "kidarites",
      "western-gangas",
      "salankayanas",
      "kalinga",
      "samatata",
      "traikutakas",
      "anuradhapura",
    ],
    summary:
      "Stone temples and dated copper-plate land grants survive from Malwa to north Bengal across Kumaragupta I's forty-year reign.",
    fillColor: "#F29018",
    edgeColor: "#DC780C",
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
    neighbourFeatureIds: [
      "vakatakas",
      "kamarupa",
      "licchavis",
      "aulikaras",
      "pallavas",
      "kadambas",
      "hunas",
      "western-gangas",
      "vishnukundins",
      "kalinga",
      "samatata",
      "traikutakas",
      "anuradhapura",
    ],
    summary:
      "Inscriptions at Junagadh and Bhitari record the breach and repair of the Sudarshana dam in Gupta years 136 to 138 (455–457 CE), and Skandagupta's defeat of the Hunas.",
    fillColor: "#F09826",
    edgeColor: "#D87E14",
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
    neighbourFeatureIds: [
      "vakatakas",
      "kamarupa",
      "licchavis",
      "aulikaras",
      "pallavas",
      "kadambas",
      "hunas",
      "maitrakas",
      "western-gangas",
      "vishnukundins",
      "traikutakas",
      "anuradhapura",
    ],
    summary:
      "Budhagupta, Narasimhagupta and later rulers held Magadha and Bengal while Huna invasions and regional dynasties redrew central India.",
    fillColor: "#F0B244",
    edgeColor: "#DA9826",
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
    neighbourFeatureIds: [
      "kamarupa",
      "licchavis",
      "pallavas",
      "chalukyas",
      "maitrakas",
      "maukharis",
      "pushyabhutis",
      "later-guptas",
      "gauda",
      "western-gangas",
      "vishnukundins",
      "anuradhapura",
    ],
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
    coordinates: [71.5, 22.4],
    note: "Saka rulers of Gujarat (Saurashtra and Kutch) until Chandragupta II's western conquest around 400 CE.",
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
  {
    id: "kadambas",
    name: "Kadambas",
    coordinates: [75.0, 14.6],
    note: "Kings of Banavasi in Karnataka, from about 345 CE. The Guptas had a marriage tie with them.",
  },
  {
    id: "pallavas",
    name: "Pallavas",
    coordinates: [79.5, 12.9],
    note: "Kings of Kanchi. Vishnugopa of Kanchi is among the southern rulers named on the Allahabad pillar.",
  },
  {
    id: "kidarites",
    name: "Kidarites",
    coordinates: [72.4, 33.4],
    note: "Rulers of Gandhara and the Punjab in the late fourth and fifth centuries, after the Kushans.",
  },
  {
    id: "hunas",
    name: "Hunas",
    coordinates: [73.4, 31.9],
    note: "The Alchon Hunas. Skandagupta threw back their invasion; under Toramana and Mihirakula they held the Punjab and, for a time, Malwa and Gwalior.",
  },
  {
    id: "maitrakas",
    name: "Maitrakas",
    coordinates: [71.3, 21.8],
    note: "Rulers of Valabhi in Saurashtra from about 470 CE, at first as Gupta generals.",
  },
  {
    id: "maukharis",
    name: "Maukharis",
    coordinates: [80.7, 26.9],
    note: "Kings of Kanyakubja in the sixth century, the leading power of the Ganga plain after the Guptas.",
  },
  {
    id: "pushyabhutis",
    name: "Pushyabhutis",
    coordinates: [76.9, 29.9],
    note: "The family of Sthanvishvara, from which Harsha rose to rule north India from 606 CE.",
  },
  {
    id: "later-guptas",
    name: "Later Guptas",
    coordinates: [85.3, 25.0],
    note: "A separate family that ruled Magadha after the imperial line. Adityasena’s inscription at Aphsad belongs to them.",
  },
  {
    id: "gauda",
    name: "Gauda",
    coordinates: [88.3, 24.2],
    note: "Kingdom of Bengal under Shashanka in the early seventh century, with its capital at Karnasuvarna.",
  },
  {
    id: "chalukyas",
    name: "Chalukyas",
    coordinates: [75.9, 16.3],
    note: "Kings of Badami in the Deccan from 543 CE.",
  },
  {
    id: "western-gangas",
    name: "Western Gangas",
    coordinates: [76.5, 11.9],
    note: "Kings of Kolar and later Talakad in southern Karnataka, from about 350 CE.",
  },
  {
    id: "salankayanas",
    name: "Salankayanas",
    coordinates: [81.2, 16.5],
    note: "Kings of Vengi on the Andhra coast, about 300–440 CE. Hastivarman of Vengi is among the southern rulers named on the Allahabad pillar.",
  },
  {
    id: "vishnukundins",
    name: "Vishnukundins",
    coordinates: [80.9, 16.6],
    note: "Kings of the Andhra country from about 420 CE, after the Salankayanas. They were tied by marriage to the Vakatakas.",
  },
  {
    id: "kalinga",
    name: "Kalinga",
    coordinates: [84.3, 18.6],
    note: "The Kalinga coast. The Allahabad pillar names its rulers at Pishtapura, Kottura and Erandapalla among the southern kings Samudragupta defeated and set free. The Mathara kings ruled here in the fourth and fifth centuries.",
  },
  {
    id: "samatata",
    name: "Samatata",
    coordinates: [91.7, 22.9],
    note: "A frontier kingdom in south-eastern Bengal. The Allahabad pillar lists it among the border states that paid tribute to Samudragupta.",
  },
  {
    id: "anuradhapura",
    name: "Lanka",
    coordinates: [80.7, 7.8],
    note: "The island kingdom ruled from Anuradhapura. The Allahabad pillar counts the people of Simhala among those who sent gifts to Samudragupta, and a Chinese account says king Meghavarna sought his leave to build a monastery for Lankan pilgrims at Bodh Gaya.",
  },
  {
    id: "traikutakas",
    name: "Traikutakas",
    coordinates: [73.2, 19.6],
    note: "Kings of the northern Konkan and the south Gujarat coast in the fifth century, known from copper plates and from silver coins modelled on those of the Western Kshatrapas.",
  },
];

export const NEIGHBOUR_LABELS_BY_ID: ReadonlyMap<NeighbourId, NeighbourLabel> =
  new Map(NEIGHBOUR_LABELS.map((item) => [item.id, item]));
