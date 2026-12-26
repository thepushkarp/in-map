// Approximate historical settlement anchors, in longitude/latitude order.
// See docs/gupta-cities.md for evidence and location limits. Earlier entries
// have first choice of label space when several cities share a small viewport.
//
// Tiers: "capital" and "major" show from the opening view. "regional" cities
// (other important urban centres of 319–675 CE, inside and outside the empire)
// appear from REGIONAL_CITY_MIN_ZOOM so the overview stays uncluttered.
export type CityTier = "capital" | "major" | "regional";

export type City = {
  name: string;
  modern?: string;
  coordinates: [number, number];
  tier: CityTier;
  /** One or two sentences on why the city mattered in the Gupta period. */
  significance?: string;
};

/** Regional-tier dots and labels are hidden below this zoom. */
export const REGIONAL_CITY_MIN_ZOOM = 5.2;

export const cities: readonly City[] = [
  { name: "Pataliputra", modern: "Patna", coordinates: [85.18, 25.60], tier: "capital",
    significance: "The old capital of Magadha and, by tradition, the chief city of the Guptas. The Chinese pilgrim Faxian, who came about 405 CE, described its palace, its monasteries and its free hospitals." },
  { name: "Ujjayini", modern: "Ujjain", coordinates: [75.77, 23.208], tier: "major",
    significance: "Chief city of Malwa, on the trade road to the western ports. It came under the Guptas after Chandragupta II defeated the Western Kshatrapas." },
  { name: "Mathura", coordinates: [77.67, 27.505], tier: "major",
    significance: "A great centre of stone sculpture and of Buddhist, Jain and Hindu worship. Inscriptions dated in the Gupta era were found here." },
  { name: "Prayaga", modern: "Prayagraj", coordinates: [81.88, 25.43], tier: "major",
    significance: "The meeting place of the Ganga and the Yamuna. The pillar now in Allahabad Fort carries Harishena’s praise of Samudragupta." },
  { name: "Pundranagara", modern: "Mahasthangarh", coordinates: [89.343, 24.961], tier: "major",
    significance: "Chief town of Pundravardhana, the Gupta province in north Bengal, known from the copper plates of Damodarpur." },
  { name: "Vidisha", coordinates: [77.8, 23.549], tier: "major",
    significance: "An old trading town of eastern Malwa. The Udayagiri caves and Sanchi lie close by, and Chandragupta II came here on his western campaign." },
  { name: "Dashapura", modern: "Mandsaur", coordinates: [75.077, 24.063], tier: "major",
    significance: "Seat of the Aulikara kings of western Malwa. Its inscriptions record the Sun temple of the silk weavers and the victories of Yashodharman." },
  { name: "Varanasi", coordinates: [83.035, 25.326], tier: "major",
    significance: "A holy city on the Ganga. Sarnath, beside it, produced the best-known Buddha images of the Gupta period." },
  { name: "Ayodhya", coordinates: [82.204, 26.799], tier: "major",
    significance: "The old city of Kosala, also called Saketa. A copper plate in Samudragupta’s name was issued from here." },
  { name: "Vaishali", modern: "Basarh", coordinates: [85.132, 25.978], tier: "major",
    significance: "Home of the Licchavis, the family of Queen Kumaradevi. Many clay seals of Gupta officials and merchants were dug up here." },

  // Major centres beyond the first ten: ports, pilgrim cities and capitals named in
  // Faxian's record (399–412 CE) and the Allahabad pillar.
  { name: "Tamralipti", modern: "Tamluk", coordinates: [87.92, 22.3], tier: "major",
    significance: "The great port of Bengal. Faxian stayed here for two years, about 409–411 CE, and then sailed for Sri Lanka." },
  { name: "Kanyakubja", modern: "Kannauj", coordinates: [79.92, 27.07], tier: "major",
    significance: "A town on the Ganga that became the leading city of north India under the Maukharis and Harsha, in the sixth and seventh centuries." },
  { name: "Kanchi", modern: "Kanchipuram", coordinates: [79.7, 12.83], tier: "major",
    significance: "Capital of the Pallavas. Its king Vishnugopa is among the southern rulers whom Samudragupta defeated and released." },
  { name: "Takshashila", modern: "Taxila", coordinates: [72.79, 33.746], tier: "major",
    significance: "The old centre of learning in the north-west. Faxian visited its Buddhist shrines about 400 CE." },

  // Regional centres, shown from REGIONAL_CITY_MIN_ZOOM.
  { name: "Kaushambi", modern: "Kosam", coordinates: [81.387, 25.345], tier: "regional",
    significance: "Old capital of the Vatsa country, on the Yamuna. The pillar with Samudragupta’s inscription is widely thought to have stood here first." },
  { name: "Shravasti", modern: "Saheth-Maheth", coordinates: [82.051, 27.516], tier: "regional",
    significance: "The city of the Jetavana monastery, where the Buddha spent many rainy seasons. Faxian found it thinly peopled." },
  { name: "Kushinagara", modern: "Kasia", coordinates: [83.888, 26.741], tier: "regional",
    significance: "The place of the Buddha’s death. The great reclining Buddha in its Nirvana shrine was the gift of the monk Haribala." },
  { name: "Rajagriha", modern: "Rajgir", coordinates: [85.422, 25.002], tier: "regional",
    significance: "The first capital of Magadha, ringed by hills. The monastery of Nalanda grew up a few kilometres to the north." },
  { name: "Ahichchhatra", modern: "Ramnagar", coordinates: [79.134, 28.373], tier: "regional",
    significance: "Old capital of north Panchala. A large terraced brick temple of the Gupta period was excavated here." },
  { name: "Padmavati", modern: "Pawaya", coordinates: [78.24, 25.783], tier: "regional",
    significance: "Capital of the Naga kings, whom Samudragupta overthrew. A brick temple platform of the period survives." },
  { name: "Airikina", modern: "Eran", coordinates: [78.173, 24.094], tier: "regional",
    significance: "A town on the Bina river held by Gupta governors. Its monuments carry inscriptions of Budhagupta and of the Huna king Toramana." },
  { name: "Kotivarsha", modern: "Bangarh", coordinates: [88.531, 25.413], tier: "regional",
    significance: "Headquarters of a district of Pundravardhana, named in the Damodarpur copper plates." },
  { name: "Karnasuvarna", modern: "Rajbadidanga", coordinates: [88.191, 24.03], tier: "regional",
    significance: "Capital of Shashanka, king of Gauda, early in the seventh century. Xuanzang described the Raktamrittika monastery beside it." },
  { name: "Sthanvishvara", modern: "Thanesar", coordinates: [76.817, 29.967], tier: "regional",
    significance: "Home of the Pushyabhuti family, from which Harsha came to the throne in 606 CE." },
  { name: "Valabhi", modern: "Vala", coordinates: [71.88, 21.888], tier: "regional",
    significance: "Capital of the Maitrakas of Saurashtra, whose line began with a Gupta general about 470 CE. It was a noted seat of learning." },
  { name: "Bharukaccha", modern: "Bharuch", coordinates: [72.993, 21.712], tier: "regional",
    significance: "The ancient port at the mouth of the Narmada, through which the trade of Malwa reached the western sea." },
  { name: "Shripura", modern: "Sirpur", coordinates: [82.187, 21.353], tier: "regional",
    significance: "Capital of Dakshina Kosala, with brick temples and monasteries of the sixth and seventh centuries." },
  { name: "Vatsagulma", modern: "Washim", coordinates: [77.13, 20.11], tier: "regional",
    significance: "Capital of the western branch of the Vakatakas, the patrons of the later caves at Ajanta." },
  { name: "Pratishthana", modern: "Paithan", coordinates: [75.38, 19.48], tier: "regional",
    significance: "The old Satavahana capital on the Godavari, a trading town on the road to the south." },
  { name: "Pishtapura", modern: "Pithapuram", coordinates: [82.253, 17.117], tier: "regional",
    significance: "A coastal town of Kalinga. Its king is named among the southern rulers defeated by Samudragupta." },
  { name: "Vengipura", modern: "Pedavegi", coordinates: [81.1, 16.81], tier: "regional",
    significance: "Capital of Vengi. Its king Hastivarman is named among the southern rulers defeated by Samudragupta." },
  { name: "Anuradhapura", coordinates: [80.41, 8.335], tier: "regional",
    significance: "Capital of Sri Lanka. Its king Meghavarna sent gifts to Samudragupta and built a monastery at Bodh Gaya for pilgrims from the island." },
];
