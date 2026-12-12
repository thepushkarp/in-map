/**
 * Pigments of the Ajanta murals: the single source for colours used inside MapLibre paint
 * properties. The same values are declared as CSS custom properties in app/globals.css; keep
 * the two lists in step.
 */
export const PALETTE = {
  lapis: "#1F3A5F",
  lapisRiver: "#4F6F8C",
  riverMajor: "#5F809C",
  riverMinor: "#8CA6BC",
  kaolin: "#F5F0E6",
  geru: "#8E3B26",
  selectionHalo: "#A84236",
  hartal: "#C9973A",
  greenEarth: "#7D8B5F",
  lampBlack: "#1E1B18",
} as const;

/** Soft, low-chroma washes for modern state fills (kept very faint under warm ivory land). */
export const STATE_WASHES = ["#E5C3B0", "#EBDBB2", "#CDD2B4", "#C2CFD9", "#D3C5D2"] as const;
