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
  | "shakas-gujarat"
  | "sarva-bhattaraka"
  | "kamarupa"
  | "licchavis"
  | "aulikaras"
  | "yaudheyas"
  | "malavas"
  | "nagas"
  | "kadambas"
  | "pallavas"
  | "later-kushans"
  | "kidarites"
  | "hunas"
  | "nezak-huns"
  | "kashmir"
  | "maitrakas"
  | "maukharis"
  | "pushyabhutis"
  | "later-guptas"
  | "gauda"
  | "chalukyas"
  | "kalachuris"
  | "dakshina-kosala"
  | "western-gangas"
  | "salankayanas"
  | "vishnukundins"
  | "kalinga"
  | "samatata"
  | "kalabhras"
  | "cheras"
  | "pandyas"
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
      "later-kushans",
      "yaudheyas",
      "malavas",
      "nagas",
      "western-kshatrapas",
      "vakatakas",
      "licchavis",
      "kamarupa",
      "kalinga",
      "salankayanas",
      "pallavas",
      "kalabhras",
      "cheras",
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
      "later-kushans",
      "yaudheyas",
      "malavas",
      "western-kshatrapas",
      "vakatakas",
      "licchavis",
      "kamarupa",
      "samatata",
      "kalinga",
      "salankayanas",
      "kadambas",
      "western-gangas",
      "pallavas",
      "kalabhras",
      "cheras",
      "anuradhapura",
    ],
    summary:
      "Harishena's inscription on the Allahabad pillar lists the northern kings Samudragupta annexed and the frontier republics and southern rulers who paid him tribute.",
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
      "kidarites",
      "shakas-gujarat",
      "sarva-bhattaraka",
      "vakatakas",
      "licchavis",
      "kamarupa",
      "samatata",
      "kalinga",
      "salankayanas",
      "kadambas",
      "western-gangas",
      "pallavas",
      "kalabhras",
      "cheras",
      "anuradhapura",
    ],
    summary:
      "Chandragupta II brought Malwa under Gupta rule and left dated inscriptions at Udayagiri (401 CE) and Sanchi (412 CE), while Shaka rulers in northern Gujarat and Sarva Bhattaraka in Saurashtra remained active until Kumaragupta I's reign.",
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
      "kidarites",
      "vakatakas",
      "licchavis",
      "kamarupa",
      "samatata",
      "kalinga",
      "salankayanas",
      "kadambas",
      "western-gangas",
      "pallavas",
      "kalabhras",
      "cheras",
      "anuradhapura",
    ],
    summary:
      "Dated temples, copper-plate land grants and large silver coin hoards in Saurashtra span Kumaragupta I's forty-year reign from western Gujarat to north Bengal.",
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
      "hunas",
      "traikutakas",
      "vakatakas",
      "licchavis",
      "kamarupa",
      "samatata",
      "kalinga",
      "vishnukundins",
      "kadambas",
      "western-gangas",
      "pallavas",
      "kalabhras",
      "cheras",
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
      "hunas",
      "maitrakas",
      "aulikaras",
      "traikutakas",
      "vakatakas",
      "licchavis",
      "kamarupa",
      "dakshina-kosala",
      "kalinga",
      "vishnukundins",
      "kadambas",
      "western-gangas",
      "pallavas",
      "kalabhras",
      "cheras",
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
      "nezak-huns",
      "kashmir",
      "pushyabhutis",
      "maukharis",
      "later-guptas",
      "gauda",
      "samatata",
      "kamarupa",
      "licchavis",
      "maitrakas",
      "kalachuris",
      "dakshina-kosala",
      "kalinga",
      "chalukyas",
      "vishnukundins",
      "western-gangas",
      "pallavas",
      "pandyas",
      "cheras",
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
    note: "Deccan dynasty allied with the Guptas through Prabhavatigupta; patrons of Ramtek and Ajanta until their decline about 510 CE.",
  },
  {
    id: "western-kshatrapas",
    name: "Western Kshatrapas",
    coordinates: [71.5, 22.4],
    note: "Saka rulers of Gujarat, Saurashtra and western Malwa whose long silver coin series runs through the fourth century.",
  },
  {
    id: "shakas-gujarat",
    name: "Shakas",
    coordinates: [71.1, 23.5],
    note: "Residual Western Kshatrapa rule in northern Gujarat and Kutch. Coins of their last king, Rudrasimha III, carry dates up to 415 CE.",
  },
  {
    id: "sarva-bhattaraka",
    name: "Sarva Bhattaraka",
    coordinates: [70.9, 21.75],
    note: "Regional ruler of Saurashtra around 400–415 CE known from abundant trident-reverse silver drachms imitating Western Kshatrapa coins, preceding Kumaragupta I's annexation of the peninsula.",
  },
  {
    id: "kamarupa",
    name: "Kamarupa",
    coordinates: [92.6, 26.5],
    note: "Brahmaputra valley kingdom under the Varman dynasty (founded about 350 CE by Pushyavarman), recorded with neighbouring Davaka as a frontier tributary on the Allahabad pillar.",
  },
  {
    id: "licchavis",
    name: "Licchavis",
    coordinates: [85.3, 27.8],
    note: "Licchavi kings ruled the Kathmandu valley in this period (Manadeva's Changu Narayan pillar is dated 464 CE). The Guptas were tied to a Licchavi family through Queen Kumaradevi.",
  },
  {
    id: "aulikaras",
    name: "Aulikaras",
    coordinates: [75.3, 23.9],
    note: "Dashapura rulers of western Malwa who first governed as Gupta allies (Bandhuvarman, 436 CE) and ruled independently under Prakasadharman and Yashodharman in the sixth century.",
  },
  {
    id: "yaudheyas",
    name: "Yaudheyas",
    coordinates: [75.8, 29.7],
    note: "Warrior republic of eastern Punjab and Haryana, named on the Allahabad pillar alongside the Madrakas and Arjunayanas among frontier peoples who paid tribute to Samudragupta.",
  },
  {
    id: "malavas",
    name: "Malavas",
    coordinates: [75.2, 26.1],
    note: "Autonomous republic of eastern Rajasthan centred on Karkotanagara (Nagar), listed among the tributary frontier peoples on the Allahabad pillar.",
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
    note: "Kings of Banavasi in northern Karnataka (about 345–540 CE), founded by Mayurasharma and linked by marriage to the Guptas.",
  },
  {
    id: "pallavas",
    name: "Pallavas",
    coordinates: [79.5, 12.9],
    note: "Kings of Kanchi in northern Tamil Nadu. Vishnugopa of Kanchi is among the southern rulers captured and released by Samudragupta.",
  },
  {
    id: "later-kushans",
    name: "Later Kushans",
    coordinates: [72.3, 33.4],
    note: "Successors of the Kushans in Gandhara and western Punjab (with Kushano-Sasanians to the west in Kabul). The Allahabad pillar names them as Daivaputra-Shahi-Shahanushahi.",
  },
  {
    id: "kidarites",
    name: "Kidarites",
    coordinates: [72.4, 33.4],
    note: "Rulers of Gandhara and western Punjab from about 360 to the 460s CE, succeeding the Later Kushans and striking gold dinars modelled on Kushan types.",
  },
  {
    id: "hunas",
    name: "Hunas",
    coordinates: [73.4, 31.9],
    note: "Skandagupta repulsed early Huna raids (Kidarite or early Alchon) in the 450s; later Alchon rulers Toramana and Mihirakula held Punjab and, briefly, Malwa and Gwalior.",
  },
  {
    id: "nezak-huns",
    name: "Nezak Huns",
    coordinates: [70.8, 33.9],
    note: "Bull-crown rulers of Kabul and Gandhara (about 484–665 CE) known from abundant coinage and from Xuanzang's account of the kingdom of Kapisa.",
  },
  {
    id: "kashmir",
    name: "Kashmir",
    coordinates: [75.0, 34.0],
    note: "Valley kingdom centred on Pravarapura (Srinagar); the Karkota dynasty rose about 625 CE under Durlabhavardhana, and Xuanzang noted its sway over Taxila.",
  },
  {
    id: "maitrakas",
    name: "Maitrakas",
    coordinates: [71.3, 21.8],
    note: "Rulers of Valabhi in Saurashtra from about 470 CE, founded by the Gupta general Bhatarka and ruling independently across Gujarat into the eighth century.",
  },
  {
    id: "maukharis",
    name: "Maukharis",
    coordinates: [80.7, 26.9],
    note: "Kings of Kanyakubja in the sixth century, the principal power of the middle Ganga plain after the imperial Guptas.",
  },
  {
    id: "pushyabhutis",
    name: "Pushyabhutis",
    coordinates: [76.9, 29.9],
    note: "The family of Sthanvishvara (Thanesar), from which Harsha rose to rule north India from 606 to 647 CE.",
  },
  {
    id: "later-guptas",
    name: "Later Guptas",
    coordinates: [85.3, 25.0],
    note: "A separate dynasty that ruled Magadha after the imperial line. Adityasena’s inscription at Aphsad belongs to them.",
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
    note: "Kings of Vatapi (Badami) in the Deccan from Pulakeshin I in 543 CE, builders of the rock-cut cave temples at Badami and Aihole.",
  },
  {
    id: "kalachuris",
    name: "Kalachuris",
    coordinates: [75.8, 21.8],
    note: "Early Kalachuri kings of Mahishmati (Krishnaraja, Shankaragana and Buddharaja, about 550–625 CE) ruling Malwa, the Narmada valley and northern Maharashtra.",
  },
  {
    id: "dakshina-kosala",
    name: "Dakshina Kosala",
    coordinates: [82.4, 21.15],
    note: "Upper Mahanadi kingdom ruled by the Sharabhapuriyas (sixth century) and the Panduvamshis of Sirpur, patrons of the brick Lakshmana temple.",
  },
  {
    id: "western-gangas",
    name: "Western Gangas",
    coordinates: [77.1, 12.6],
    note: "Kings of Kolar and later Talakad in southern Karnataka from about 350 CE, one of the longest-lasting dynasties of the southern Deccan.",
  },
  {
    id: "salankayanas",
    name: "Salankayanas",
    coordinates: [81.2, 16.5],
    note: "Kings of Vengi on the Andhra coast (about 300–440 CE). Hastivarman of Vengi is among the southern rulers named on the Allahabad pillar.",
  },
  {
    id: "vishnukundins",
    name: "Vishnukundins",
    coordinates: [80.9, 16.6],
    note: "Kings of the Andhra country (about 420–624 CE), allied by marriage to the Vakatakas and succeeded at Vengi by the Eastern Chalukyas in 624 CE.",
  },
  {
    id: "kalinga",
    name: "Kalinga",
    coordinates: [84.3, 18.6],
    note: "Coastal Odisha and north Andhra, ruled by the Matharas in the fourth and fifth centuries and by the Early Eastern Gangas of Kalinganagara from 498 CE.",
  },
  {
    id: "samatata",
    name: "Samatata",
    coordinates: [91.7, 22.9],
    note: "Frontier kingdom in south-eastern Bengal named on the Allahabad pillar; later home to independent Vanga kings (sixth century) and the Rata and Khadga dynasties.",
  },
  {
    id: "kalabhras",
    name: "Kalabhras",
    coordinates: [78.5, 9.8],
    note: "Rulers in the Tamil country between about 300 and 575 CE, known from the Buddhist commentator Buddhadatta and from the later Pandya Velvikudi grant.",
  },
  {
    id: "cheras",
    name: "Cheras",
    coordinates: [76.35, 10.15],
    note: "Rulers of the Malabar coast and Kongu country centred on Vanchi (Karur) and the port of Muziris, active in Indian Ocean trade throughout this period.",
  },
  {
    id: "pandyas",
    name: "Pandyas",
    coordinates: [78.35, 9.5],
    note: "Kings of Madurai in southern Tamil Nadu, revived under Kadungon around 575 CE after ending Kalabhra rule.",
  },
  {
    id: "anuradhapura",
    name: "Lanka",
    coordinates: [80.7, 7.8],
    note: "The island kingdom ruled from Anuradhapura. The Allahabad pillar counts the people of Simhala among those who sent gifts to Samudragupta, and king Meghavarna built a monastery for Lankan pilgrims at Bodh Gaya.",
  },
  {
    id: "traikutakas",
    name: "Traikutakas",
    coordinates: [73.2, 19.6],
    note: "Kings of northern Konkan and south Gujarat in the later fifth century (earliest dated grant 456–457 CE), known from copper plates and silver coins modelled on Western Kshatrapa drachms.",
  },
];

export const NEIGHBOUR_LABELS_BY_ID: ReadonlyMap<NeighbourId, NeighbourLabel> =
  new Map(NEIGHBOUR_LABELS.map((item) => [item.id, item]));
