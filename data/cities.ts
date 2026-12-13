// Approximate historical settlement anchors, in longitude/latitude order.
// See docs/gupta-cities.md for evidence and location limits. Earlier entries
// have first choice of label space when several cities share a small viewport.
export type City = {
  name: string;
  modern?: string;
  coordinates: [number, number];
};

export const cities: readonly City[] = [
  { name: "Pataliputra", modern: "Patna", coordinates: [85.18, 25.60] },
  { name: "Ujjayini", modern: "Ujjain", coordinates: [75.77, 23.208] },
  { name: "Mathura", coordinates: [77.67, 27.505] },
  { name: "Prayaga", modern: "Prayagraj", coordinates: [81.88, 25.43] },
  { name: "Pundranagara", modern: "Mahasthangarh", coordinates: [89.343, 24.961] },
  { name: "Vidisha", coordinates: [77.8, 23.549] },
  { name: "Dashapura", modern: "Mandsaur", coordinates: [75.077, 24.063] },
  { name: "Varanasi", coordinates: [83.035, 25.326] },
  { name: "Ayodhya", coordinates: [82.204, 26.799] },
  { name: "Vaishali", modern: "Basarh", coordinates: [85.132, 25.978] },
];
