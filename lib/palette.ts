/**
 * Master cartographic palette for Atlas of the Gupta Age:
 * handcrafted physical relief tones, mineral waters, paper, ink, and architectural pigments.
 */
export const PALETTE = {
  // Base land & richer mineral teal sea with luminous coastal shelf glow
  land: "#CBD5AE",
  sea: "#6598A7",
  seaShelf: "#8DB9BA",
  seaGlow: "#AED3CB",
  coastWaterline: "#53808C",
  coastline: "#3C626D",

  // Narrow mineral blue river hierarchy
  riverCasing: "#E6E0C8",
  riverMajor: "#316E80",
  riverPrincipal: "#3F7C8D",
  riverMinor: "#5A8E9C",
  riverLabel: "#21495B",

  // Thar desert sand, laid as a soft wash over the lowland tint
  tharSand: "#E8D8B5",

  // Hypsometric physical elevation ramp (muted sage greens 0–250m -> warm ochre -> straw highlands -> umber -> snow)
  hypsoLowland: "#BFCDA3",
  hypsoCoastalSage: "#C5D2A8",
  hypsoLowerPlain: "#CBD5AE",
  hypsoMidPlain: "#D0D7B0",
  hypsoUpperPlain: "#D6D8B0",
  hypsoPlainTransition: "#DCD5AA",
  hypsoPlateauLow: "#DBC692",
  hypsoHighlandStraw: "#D6B77F",
  hypsoUplandOchre: "#C29F6E",
  hypsoFoothillSienna: "#B08A60",
  hypsoMidUmber: "#A07B59",
  hypsoHighUmber: "#94725B",
  hypsoTibetanSteppe: "#B3A592",
  hypsoHighPlateau: "#CFC8BC",
  hypsoSnowline: "#E8E5DB",
  hypsoSnowPeak: "#F2F0E7",

  // Sculptural multidirectional hillshade (base + warm local detail) & atmospheric 3D horizon
  reliefShadow: "#473526",
  reliefShadowWarm: "#56412F",
  reliefShadowDeep: "#3D2E22",
  reliefDetailShadow: "#4A3321",
  reliefDetailShadowWarm: "#5A3E29",
  reliefDetailShadowDeep: "#3C291B",
  reliefHighlight: "#FFF9E6",
  reliefHighlightWarm: "#F7EED7",
  reliefHighlightSoft: "#FFF3D4",
  reliefAccent: "#8B7558",
  sky: "#A8C5CC",
  skyHorizon: "#E2E4D9",
  skyFog: "#D3DDD7",

  // Paper, ink & ornamental pigments (shared with UI & monument cards)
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
