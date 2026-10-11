/**
 * Pigments of the Ajanta murals: the single source for colours used inside MapLibre paint
 * properties. The same values are declared as CSS custom properties in app/globals.css; keep
 * the two lists in step.
 */
export const PALETTE = {
  lapis: "#1F3A5F",
  lapisRiver: "#3E6A99",
  kaolin: "#ECE6DA",
  geru: "#8E3B26",
  hartal: "#C9973A",
  greenEarth: "#7D8B5F",
  lampBlack: "#1E1B18",
} as const;

/** Washes for state fills, indexed by the `colorIndex` the geo build assigns to each state. */
export const STATE_WASHES = ["#E2B9A3", "#E9D3A1", "#C8CDA8", "#B8C6D3", "#EDE4D3"] as const;
