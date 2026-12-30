/**
 * Official post-2019 modern Indian state & union territory bounds and helpers,
 * matching feature `properties.name` in `public/geo/india-states.geojson`.
 */

export const INDIA_STATE_BOUNDS: Readonly<Record<string, readonly [number, number, number, number]>> = {
  "Andaman and Nicobar Islands": [92.378, 6.766, 93.915, 13.574],
  "Andhra Pradesh": [76.76, 12.627, 84.764, 19.119],
  "Arunachal Pradesh": [91.56, 26.651, 97.388, 29.459],
  Assam: [89.7, 24.154, 96.016, 27.972],
  Bihar: [83.35, 24.288, 88.28, 27.517],
  Chandigarh: [76.71, 30.682, 76.838, 30.761],
  Chhattisgarh: [80.271, 17.795, 84.397, 24.102],
  "Dadra and Nagar Haveli and Daman and Diu": [70.92, 20.086, 73.211, 20.742],
  Delhi: [76.846, 28.405, 77.348, 28.859],
  Goa: [73.685, 14.901, 74.326, 15.75],
  Gujarat: [68.101, 20.121, 74.465, 24.712],
  Haryana: [74.48, 27.654, 77.583, 30.904],
  "Himachal Pradesh": [75.638, 30.379, 79.008, 33.251],
  "Jammu and Kashmir": [73.39, 32.308, 76.773, 35.11],
  Jharkhand: [83.33, 21.984, 87.96, 25.331],
  Karnataka: [74.086, 11.595, 78.586, 18.442],
  Kerala: [74.869, 8.292, 77.403, 12.759],
  Ladakh: [72.531, 32.338, 80.326, 37.077],
  Lakshadweep: [73.018, 8.263, 73.054, 8.276],
  "Madhya Pradesh": [74.054, 21.076, 82.813, 26.869],
  Maharashtra: [72.654, 15.612, 80.895, 22.03],
  Manipur: [92.976, 23.848, 94.744, 25.605],
  Meghalaya: [89.815, 25.03, 92.792, 26.119],
  Mizoram: [92.257, 22.011, 93.427, 24.513],
  Nagaland: [93.329, 25.199, 95.234, 27.034],
  Odisha: [81.397, 17.818, 87.485, 22.557],
  Puducherry: [79.686, 10.827, 79.851, 11.96],
  Punjab: [73.879, 29.56, 76.925, 32.511],
  Rajasthan: [69.484, 23.06, 78.271, 30.194],
  Sikkim: [88.038, 27.071, 88.919, 28.098],
  "Tamil Nadu": [76.234, 8.077, 80.345, 13.565],
  Telangana: [77.242, 15.841, 81.31, 19.912],
  Tripura: [91.156, 22.965, 92.331, 24.525],
  "Uttar Pradesh": [77.106, 23.871, 84.625, 30.401],
  Uttarakhand: [77.575, 28.723, 81.045, 31.456],
  "West Bengal": [85.819, 21.556, 89.87, 27.22],
};

export const MODERN_INDIAN_STATE_SET: ReadonlySet<string> = new Set(
  Object.keys(INDIA_STATE_BOUNDS),
);

export function isModernIndianState(name: string | null | undefined): boolean {
  return Boolean(name && MODERN_INDIAN_STATE_SET.has(name));
}

export type StateFilterOption = {
  readonly name: string;
  readonly count: number;
  readonly isIndianState: boolean;
};

/**
 * Builds ordered state/territory filter options with live site counts:
 * Indian states & UTs first (descending by count, then alphabetical),
 * followed by neighbouring modern countries (Bangladesh, Nepal, Pakistan).
 *
 * When `selectedState` is provided (and not `"all"`), it is preserved even if its
 * match count is zero so controlled state selectors stay in sync with active filters.
 */
export function buildStateFilterOptions(
  counts: Readonly<Record<string, number>>,
  selectedState?: string,
): StateFilterOption[] {
  const activeState = selectedState && selectedState !== "all" ? selectedState : undefined;
  const preserved = new Map<string, number>();

  for (const [name, count] of Object.entries(counts)) {
    if (count > 0 || name === activeState) {
      preserved.set(name, count);
    }
  }
  if (activeState && !preserved.has(activeState)) {
    preserved.set(activeState, 0);
  }

  const options: StateFilterOption[] = Array.from(preserved.entries()).map(([name, count]) => ({
    name,
    count,
    isIndianState: isModernIndianState(name),
  }));

  options.sort((a, b) => {
    if (a.isIndianState !== b.isIndianState) return a.isIndianState ? -1 : 1;
    if (b.count !== a.count) return b.count - a.count;
    return a.name.localeCompare(b.name);
  });

  return options;
}
