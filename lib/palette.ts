/**
 * Master cartographic palette for Atlas of the Gupta Age:
 * five material families — paper, water, earth, ink, and mineral pigment.
 * Mirrors the CSS custom properties declared in app/globals.css; keep both in step.
 */
export const PALETTE = {
  // Cartographic surfaces & hydrography
  land: "#F4EBD6",
  sea: "#BBD2D9",
  seaShelf: "#DDEBED",
  seaGlow: "#E8F0EC",
  coastline: "#456978",
  riverMajor: "#34728E",
  riverPrincipal: "#496F84",
  riverMinor: "#5B7987",
  riverLabel: "#284F63",
  reliefShadow: "#887C64",
  reliefHighlight: "#FFF9E9",
  reliefAccent: "#A79A7C",
  boundary: "#766B58",

  // Paper, ink & ornamental pigments
  paper: "#FCF7EA",
  paperInset: "#F3E9D5",
  ink: "#28241F",
  inkSecondary: "#555044",
  rule: "#D3C5A9",
  ruleStrong: "#A99570",
  geru: "#9F3C24",
  regional: "#40566B",
  selectionHalo: "#A33E42",
  brass: "#A67A32",
  lapis: "#1F3A5F",

  // Semantic aliases retained for shared helpers
  kaolin: "#FCF7EA",
  lapisRiver: "#40566B",
  hartal: "#A67A32",
  greenEarth: "#7D8B5F",
  lampBlack: "#28241F",
} as const;

/** Mineral washes for modern state fills (rendered at 6–10% opacity so geography leads). */
export const STATE_WASHES = ["#D9987D", "#D7B665", "#99AD83", "#8FAFC0", "#B69BB1"] as const;
