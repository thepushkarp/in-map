/**
 * Master cartographic palette for Atlas of the Gupta Age:
 * handcrafted physical relief tones, mineral waters, paper, ink, and architectural pigments.
 */
export const PALETTE = {
  // Base land & richer mineral teal sea with luminous coastal shelf glow
  land: "#C8CFA8",
  sea: "#6E9FA8",
  seaShelf: "#92BCC2",
  seaGlow: "#BEDAD9",
  coastWaterline: "#53808C",
  coastline: "#3C626D",

  // Narrow mineral blue river hierarchy
  riverCasing: "#E6E0C8",
  riverMajor: "#2A627A",
  riverPrincipal: "#3C738B",
  riverMinor: "#528397",
  riverLabel: "#21495B",

  // Hypsometric physical elevation ramp (muted sage greens 0–250m -> warm ochre -> straw highlands -> umber -> snow)
  hypsoLowland: "#9EB28E",
  hypsoCoastalSage: "#A5B893",
  hypsoLowerPlain: "#B0C19A",
  hypsoMidPlain: "#BCC99E",
  hypsoUpperPlain: "#C8D0A5",
  hypsoPlainTransition: "#D5D4AC",
  hypsoPlateauLow: "#DFCFA0",
  hypsoHighlandStraw: "#D7BA83",
  hypsoUplandOchre: "#C8A16B",
  hypsoFoothillSienna: "#B48758",
  hypsoMidUmber: "#9C714D",
  hypsoHighUmber: "#89654A",
  hypsoTibetanSteppe: "#A59687",
  hypsoHighPlateau: "#C6BEB4",
  hypsoSnowline: "#E7E3DA",
  hypsoSnowPeak: "#FCFBF7",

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
