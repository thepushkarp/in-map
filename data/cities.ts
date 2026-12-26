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
};

/** Regional-tier dots and labels are hidden below this zoom. */
export const REGIONAL_CITY_MIN_ZOOM = 5.2;

export const cities: readonly City[] = [
  { name: "Pataliputra", modern: "Patna", coordinates: [85.18, 25.60], tier: "capital" },
  { name: "Ujjayini", modern: "Ujjain", coordinates: [75.77, 23.208], tier: "major" },
  { name: "Mathura", coordinates: [77.67, 27.505], tier: "major" },
  { name: "Prayaga", modern: "Prayagraj", coordinates: [81.88, 25.43], tier: "major" },
  { name: "Pundranagara", modern: "Mahasthangarh", coordinates: [89.343, 24.961], tier: "major" },
  { name: "Vidisha", coordinates: [77.8, 23.549], tier: "major" },
  { name: "Dashapura", modern: "Mandsaur", coordinates: [75.077, 24.063], tier: "major" },
  { name: "Varanasi", coordinates: [83.035, 25.326], tier: "major" },
  { name: "Ayodhya", coordinates: [82.204, 26.799], tier: "major" },
  { name: "Vaishali", modern: "Basarh", coordinates: [85.132, 25.978], tier: "major" },

  // Major centres beyond the first ten: ports, pilgrim cities and capitals named in
  // Faxian's record (399–412 CE) and the Allahabad pillar.
  { name: "Tamralipti", modern: "Tamluk", coordinates: [87.92, 22.3], tier: "major" },
  { name: "Kanyakubja", modern: "Kannauj", coordinates: [79.92, 27.07], tier: "major" },
  { name: "Kanchi", modern: "Kanchipuram", coordinates: [79.7, 12.83], tier: "major" },
  { name: "Takshashila", modern: "Taxila", coordinates: [72.79, 33.746], tier: "major" },

  // Regional centres, shown from REGIONAL_CITY_MIN_ZOOM.
  { name: "Kaushambi", modern: "Kosam", coordinates: [81.387, 25.345], tier: "regional" },
  { name: "Shravasti", modern: "Saheth-Maheth", coordinates: [82.051, 27.516], tier: "regional" },
  { name: "Kushinagara", modern: "Kasia", coordinates: [83.888, 26.741], tier: "regional" },
  { name: "Rajagriha", modern: "Rajgir", coordinates: [85.422, 25.002], tier: "regional" },
  { name: "Ahichchhatra", modern: "Ramnagar", coordinates: [79.134, 28.373], tier: "regional" },
  { name: "Padmavati", modern: "Pawaya", coordinates: [78.24, 25.783], tier: "regional" },
  { name: "Airikina", modern: "Eran", coordinates: [78.173, 24.094], tier: "regional" },
  { name: "Kotivarsha", modern: "Bangarh", coordinates: [88.531, 25.413], tier: "regional" },
  { name: "Karnasuvarna", modern: "Rajbadidanga", coordinates: [88.191, 24.03], tier: "regional" },
  { name: "Sthanvishvara", modern: "Thanesar", coordinates: [76.817, 29.967], tier: "regional" },
  { name: "Valabhi", modern: "Vala", coordinates: [71.88, 21.888], tier: "regional" },
  { name: "Bharukaccha", modern: "Bharuch", coordinates: [72.993, 21.712], tier: "regional" },
  { name: "Shripura", modern: "Sirpur", coordinates: [82.187, 21.353], tier: "regional" },
  { name: "Vatsagulma", modern: "Washim", coordinates: [77.13, 20.11], tier: "regional" },
  { name: "Pratishthana", modern: "Paithan", coordinates: [75.38, 19.48], tier: "regional" },
  { name: "Pishtapura", modern: "Pithapuram", coordinates: [82.253, 17.117], tier: "regional" },
  { name: "Vengipura", modern: "Pedavegi", coordinates: [81.1, 16.81], tier: "regional" },
  { name: "Anuradhapura", coordinates: [80.41, 8.335], tier: "regional" },
];
