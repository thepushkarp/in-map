import * as THREE from "three";

export type MaterialSlot = "sandstone" | "carved" | "cap" | "recess" | "earth";

/**
 * Hand-painted architectural sandstone, terracotta, weathered cap, shadow recess,
 * and dry hillside earth palette tuned to the Atlas of the Gupta Age.
 */
export const MINIATURE_COLORS = {
  // Warm buff / honey sandstone masonry
  sandstoneLight: 0xd8bd95,
  sandstoneBase: 0xc9a87e,
  sandstoneWarm: 0xc29970,
  sandstoneMid: 0xb58f69,
  sandstoneWeathered: 0x9d7f60,

  // Rosy sandstone & terracotta trim (column shafts, balustrades, carved frames)
  roseLight: 0xc99672,
  roseBase: 0xba8460,
  roseDeep: 0xa46e4e,

  // Lime-stuccoed stupa dome & warm ochre highlights
  stuccoLight: 0xdec7a1,
  stuccoBase: 0xd3b88f,
  ochreGold: 0xcca068,

  // Weathered dark stone roof coping, water spouts & strata seams
  capLight: 0x7e6e5c,
  capBase: 0x6a5c4d,
  capDark: 0x574b3e,

  // Rock strata tones (Vindhyan / Deccan sandstone hills)
  rockSunlit: 0xc7a882,
  rockBuff: 0xb1916d,
  rockOchre: 0x997b5b,
  rockShadow: 0x7c644c,

  // Restrained olive-ochre dry hillside scrub / earth
  earthLight: 0x8e8965,
  earthBase: 0x7c7858,

  // Deep interior shadow recess (sanctuary interior & rock-cut cave chamber)
  recessInner: 0x261e18,
  recessDeep: 0x19130f,
} as const;

const MATERIAL_CONFIGS: Readonly<
  Record<MaterialSlot, { roughness: number; metalness: number }>
> = {
  sandstone: { roughness: 0.87, metalness: 0.03 },
  carved: { roughness: 0.75, metalness: 0.04 },
  cap: { roughness: 0.91, metalness: 0.02 },
  recess: { roughness: 0.98, metalness: 0.0 },
  earth: { roughness: 0.94, metalness: 0.01 },
};

/**
 * Creates a fresh, self-contained MeshStandardMaterial for a given architectural
 * surface slot. All color nuance is driven by linear vertex colors so each slot
 * merges into a single low-draw-call mesh while remaining safely disposable.
 */
export function createSlotMaterial(slot: MaterialSlot): THREE.MeshStandardMaterial {
  const cfg = MATERIAL_CONFIGS[slot];
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: cfg.roughness,
    metalness: cfg.metalness,
  });
}
