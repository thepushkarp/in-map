import type * as THREE from "three";
import { MiniatureBuilder } from "./builder";
import { MINIATURE_COLORS as C } from "./materials";

type Face = "+z" | "-z" | "+x" | "-x";

/** Kiln-fired Gupta terracotta brick shades harmonized with MINIATURE_COLORS. */
const BRICK_SUN = 0xbe7a57, BRICK_BASE = 0xa96545, BRICK_DEEP = 0x915237;
const AMALAKA_PROFILE: readonly [number, number][] = [[0.18, 0], [0.29, 0.025], [0.34, 0.075], [0.33, 0.115], [0.26, 0.155], [0.14, 0.175]];
const KALASHA_PROFILE: readonly [number, number][] = [[0.12, 0], [0.145, 0.045], [0.125, 0.095], [0.06, 0.135], [0.085, 0.16], [0.045, 0.195], [0.006, 0.235]];

/** Adds a stepped front (+Z) stairway with flanking two-tier balustrade cheeks. */
function addFrontSteps(
  b: MiniatureBuilder, w: number, steps: number, totalH: number, yBase: number,
  zBack: number, zFront: number, treadColor: number, cheekColor: number, cheekW = 0.1,
): void {
  const run = zFront - zBack, stepH = totalH / steps, treadD = run / steps;
  for (let i = 0; i < steps; i++) {
    const d = zFront - i * treadD - (zBack - 0.03);
    b.addBoxBase(w, stepH + 0.006, d, 0, yBase + i * stepH, zBack - 0.03 + d * 0.5, "sandstone", { color: i % 2 === 0 ? treadColor : C.sandstoneMid });
  }
  const midZ = zBack + run * 0.5, rearD = midZ - (zBack - 0.02), frontD = zFront + 0.02 - midZ;
  for (const sx of [-1, 1] as const) {
    const cx = sx * (w * 0.5 + cheekW * 0.5);
    b.addBoxBase(cheekW, totalH + 0.055, rearD, cx, yBase, zBack - 0.02 + rearD * 0.5, "carved", { color: cheekColor });
    b.addBoxBase(cheekW, totalH * 0.55 + 0.04, frontD, cx, yBase, midZ + frontD * 0.5, "carved", { color: cheekColor });
  }
}

/** Adds an overhanging cornice slab topped by a weathered dark stone/brick cap. */
function addRoofCap(
  b: MiniatureBuilder, w: number, d: number, x: number, yBase: number, z: number,
  corniceColor: number, capColor: number, corniceH = 0.075, capH = 0.055,
): void {
  b.addBoxBase(w, corniceH, d, x, yBase, z, "sandstone", { color: corniceColor });
  b.addBoxBase(w - 0.1, capH, d - 0.1, x, yBase + corniceH, z, "cap", { color: capColor });
}

/** Adds a box aligned to any cardinal wall face (u = lateral, normalCenter = outward). */
function addWallBox(
  b: MiniatureBuilder, face: Face, alongW: number, h: number, normalD: number,
  u: number, y: number, normalCenter: number, slot: "carved" | "recess", color: number,
): void {
  const opts = { color, variation: slot === "recess" ? 0 : 0.025 };
  if (face === "+z" || face === "-z") b.addBoxBase(alongW, h, normalD, u, y, normalCenter, slot, opts);
  else b.addBoxBase(normalD, h, alongW, normalCenter, y, u, slot, opts);
}

/** Adds a carved Gupta doorway/niche with dark recess, jambs, sill, T-lintel & optional jali mullions. */
function addFramedRecess(
  b: MiniatureBuilder, face: Face, u: number, yBase: number, faceCoord: number,
  w: number, h: number, jambW: number, frameColor: number, lintelColor: number,
  overhang = 0.07, mullionColor?: number,
): void {
  const s = face === "+z" || face === "+x" ? 1 : -1;
  const sillH = 0.032, openY = yBase + sillH, openH = Math.max(0.06, h - sillH);
  addWallBox(b, face, w, openH, 0.036, u, openY, faceCoord + s * 0.012, "recess", C.recessDeep);
  addWallBox(b, face, w + jambW * 2 + 0.04, sillH, 0.09, u, yBase, faceCoord + s * 0.034, "carved", frameColor);
  for (const side of [-1, 1] as const) addWallBox(b, face, jambW, openH, 0.088, u + side * (w * 0.5 + jambW * 0.5), openY, faceCoord + s * 0.034, "carved", frameColor);
  addWallBox(b, face, w + jambW * 2 + overhang * 2, Math.max(0.055, jambW * 1.05), 0.105, u, yBase + h, faceCoord + s * 0.042, "carved", lintelColor);
  if (mullionColor !== undefined) {
    addWallBox(b, face, 0.042, openH, 0.032, u, openY, faceCoord + s * 0.038, "carved", mullionColor);
    addWallBox(b, face, w, 0.042, 0.032, u, openY + openH * 0.45, faceCoord + s * 0.038, "carved", mullionColor);
  }
}

/** Places four symmetric corner pilasters around (0, cz). */
function addCornerPilasters(
  b: MiniatureBuilder, halfW: number, halfD: number, yBase: number, h: number,
  size: number, color: number, cz = 0,
): void {
  for (const sx of [-1, 1] as const) for (const sz of [-1, 1] as const) {
    b.addBoxBase(size, h, size, sx * halfW, yBase, cz + sz * halfD, "carved", { color });
  }
}

/** Adds corner pilasters and rhythmic intermediate pilasters around all four walls. */
function addPerimeterPilasters(
  b: MiniatureBuilder, halfW: number, halfD: number, yBase: number, h: number,
  midXs: readonly number[], midZs: readonly number[], width: number, depth: number,
  color: number, skipFrontAbsX = -1,
): void {
  addCornerPilasters(b, halfW, halfD, yBase, h, width + 0.03, color);
  for (const ox of midXs) {
    b.addBoxBase(width, h, depth, ox, yBase, -halfD - depth * 0.28, "carved", { color });
    if (Math.abs(ox) > skipFrontAbsX) b.addBoxBase(width, h, depth, ox, yBase, halfD + depth * 0.28, "carved", { color });
  }
  for (const oz of midZs) {
    b.addBoxBase(depth, h, width, -halfW - depth * 0.28, yBase, oz, "carved", { color });
    b.addBoxBase(depth, h, width, halfW + depth * 0.28, yBase, oz, "carved", { color });
  }
}

/**
 * Early Gupta two-storey flat-roofed sandstone shrine (Nachna Parvati / Bhumara
 * typology): moulded plinth, enclosed square sanctum with pierced stone lattice
 * (jali) windows on sides/rear, carved Gupta T-lintel portal with shallow twin-
 * pilaster hood (+Z), and recessed flat-roofed upper sanctuary pavilion.
 */
export function buildShrine(): THREE.Group {
  const b = new MiniatureBuilder();

  // 1. Stepped moulded stone plinth (adhishthana) & front entrance steps (+Z)
  b.addBoxBase(2.36, 0.12, 2.36, 0, 0.0, 0, "sandstone", { color: C.sandstoneWeathered });
  b.addBoxBase(2.18, 0.11, 2.18, 0, 0.12, 0, "sandstone", { color: C.sandstoneMid });
  b.addBoxBase(2.28, 0.11, 2.28, 0, 0.23, 0, "sandstone", { color: C.sandstoneLight });
  addFrontSteps(b, 0.86, 3, 0.34, 0.0, 1.14, 1.56, C.sandstoneLight, C.roseBase, 0.11);

  // 2. Enclosed square lower sanctum with pilasters & pierced jali windows
  b.addBoxBase(1.76, 1.08, 1.76, 0, 0.34, 0, "sandstone", { color: C.sandstoneBase });
  addPerimeterPilasters(b, 0.86, 0.86, 0.34, 1.08, [-0.42, 0.42], [-0.42, 0.42], 0.12, 0.09, C.roseLight, 0.54);
  for (const face of ["-x", "+x", "-z"] as const) addFramedRecess(b, face, 0, 0.56, face === "+x" ? 0.88 : -0.88, 0.42, 0.52, 0.075, C.roseBase, C.sandstoneLight, 0.06, C.sandstoneWarm);

  // Shallow front portal projection, T-lintel doorway & twin engaged threshold pillars
  b.addBoxBase(1.12, 1.02, 0.18, 0, 0.34, 0.94, "sandstone", { color: C.sandstoneWarm });
  addFramedRecess(b, "+z", 0, 0.34, 1.03, 0.44, 0.72, 0.085, C.roseBase, C.sandstoneLight, 0.06);
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.14, 0.46, 0.14, sx * 0.52, 0.34, 1.07, "carved", { color: C.roseBase });
    b.addCylinderBase(0.062, 0.068, 0.34, 8, sx * 0.52, 0.8, 1.07, "carved", { color: C.roseLight, rotY: Math.PI / 8 });
    b.addBoxBase(0.2, 0.09, 0.18, sx * 0.52, 1.14, 1.07, "carved", { color: C.sandstoneLight });
  }
  addRoofCap(b, 1.32, 0.32, 0, 1.23, 1.04, C.sandstoneLight, C.capBase, 0.075, 0.045);

  // 3. Lower roof cornice, weathered coping & side stone waterspouts
  b.addBoxBase(1.82, 0.06, 1.82, 0, 1.42, 0, "sandstone", { color: C.sandstoneWeathered });
  addRoofCap(b, 2.1, 2.1, 0, 1.48, 0, C.sandstoneLight, C.capBase, 0.085, 0.055);
  for (const side of [-1, 1] as const) for (const wz of [-0.46, 0.46] as const) {
    b.addBoxBase(0.22, 0.07, 0.11, side * 1.1, 1.485, wz, "sandstone", { color: C.sandstoneMid });
    b.addBoxBase(0.23, 0.032, 0.115, side * 1.105, 1.555, wz, "cap", { color: C.capDark });
  }

  // 4. Recessed flat-roofed upper pavilion (upari-garbha, Nachna Parvati signature)
  b.addBoxBase(1.22, 0.07, 1.22, 0, 1.62, 0, "sandstone", { color: C.sandstoneMid });
  b.addBoxBase(1.08, 0.46, 1.08, 0, 1.69, 0, "sandstone", { color: C.sandstoneBase });
  addCornerPilasters(b, 0.53, 0.53, 1.69, 0.46, 0.14, C.roseLight);
  addFramedRecess(b, "+z", 0, 1.71, 0.54, 0.3, 0.33, 0.055, C.roseBase, C.sandstoneLight, 0.05);
  for (const face of ["-x", "+x", "-z"] as const) addFramedRecess(b, face, 0, 1.75, face === "+x" ? 0.54 : -0.54, 0.24, 0.25, 0.045, C.roseBase, C.sandstoneWarm, 0.035);
  addRoofCap(b, 1.32, 1.32, 0, 2.15, 0, C.sandstoneLight, C.capDark, 0.075, 0.06);

  return b.build("shrine");
}

/**
 * Gupta soaring fired-brick shikhara temple (Mahabodhi / early straight-edged
 * brick tower typology): moulded brick-and-stucco plinth, triratha sanctum with
 * recessed side/rear niches, gabled front vestibule (+Z), four corner miniature
 * brick turrets (karna-kuta), 5-tier tapering brick spire, amalaka & kalasha.
 */
export function buildBrickTemple(): THREE.Group {
  const b = new MiniatureBuilder();

  // 1. Stepped moulded brick-and-stucco plinth (main + flush vestibule apron) & front steps (+Z)
  for (const [w, h, d, y, z, slot, color] of [
    [2.28, 0.14, 2.28, 0.0, 0, "carved", BRICK_DEEP], [2.16, 0.06, 2.16, 0.14, 0, "sandstone", C.stuccoBase],
    [2.12, 0.12, 2.12, 0.2, 0, "carved", BRICK_BASE], [1.14, 0.14, 0.14, 0.0, 1.21, "carved", BRICK_DEEP],
    [1.08, 0.06, 0.17, 0.14, 1.165, "sandstone", C.stuccoBase], [1.04, 0.12, 0.18, 0.2, 1.15, "carved", BRICK_BASE],
  ] as const) b.addBoxBase(w, h, d, 0, y, z, slot, { color });
  addFrontSteps(b, 0.78, 3, 0.32, 0.0, 1.26, 1.66, C.stuccoLight, BRICK_DEEP, 0.1);

  // 2. Fired-brick sanctum with bhadra projections, side/rear niches & gabled vestibule
  b.addBoxBase(1.76, 0.92, 1.76, 0, 0.32, 0, "carved", { color: BRICK_BASE });
  b.addBoxBase(1.82, 0.06, 1.82, 0, 0.78, 0, "sandstone", { color: C.stuccoBase });
  addRoofCap(b, 1.96, 1.96, 0, 1.24, 0, C.stuccoLight, C.capBase, 0.075, 0.045);

  for (const face of ["-x", "+x", "-z"] as const) {
    const s = face === "+x" ? 1 : -1;
    addWallBox(b, face, 0.74, 0.92, 0.14, 0, 0.32, s * 0.92, "carved", BRICK_SUN);
    addFramedRecess(b, face, 0, 0.42, s * 0.99, 0.34, 0.56, 0.065, BRICK_DEEP, C.stuccoLight, 0.06);
  }

  b.addBoxBase(0.94, 0.92, 0.34, 0, 0.32, 1.03, "carved", { color: BRICK_SUN });
  addFramedRecess(b, "+z", 0, 0.32, 1.2, 0.44, 0.68, 0.09, BRICK_DEEP, C.stuccoLight, 0.08);
  b.addBoxBase(1.04, 0.07, 0.4, 0, 1.24, 1.04, "sandstone", { color: C.stuccoLight });
  b.addBoxBase(0.78, 0.16, 0.42, 0, 1.31, 0.96, "carved", { color: BRICK_BASE });
  b.addBoxBase(0.52, 0.14, 0.36, 0, 1.47, 0.92, "carved", { color: BRICK_SUN });
  b.addBoxBase(0.58, 0.045, 0.4, 0, 1.61, 0.92, "cap", { color: C.capBase });
  b.addBoxBase(0.24, 0.18, 0.05, 0, 1.37, 1.16, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(0.62, 0.24, 0.24, 0, 1.36, 0.7, "carved", { color: BRICK_DEEP });

  // 3. Four corner miniature brick turrets (karna-kuta) framing the spire skyline
  for (const sx of [-1, 1] as const) for (const sz of [-1, 1] as const) {
    const tx = sx * 0.73;
    const tz = sz * 0.73;
    b.addBoxBase(0.32, 0.3, 0.32, tx, 1.36, tz, "carved", { color: BRICK_SUN });
    b.addBoxBase(0.37, 0.055, 0.37, tx, 1.66, tz, "sandstone", { color: C.stuccoLight });
    b.addBoxBase(0.26, 0.13, 0.26, tx, 1.715, tz, "carved", { color: BRICK_BASE });
    b.addBoxBase(0.16, 0.09, 0.16, tx, 1.845, tz, "cap", { color: C.capLight });
    b.addCylinderBase(0.014, 0.045, 0.08, 8, tx, 1.935, tz, "carved", { color: C.ochreGold, flat: false });
  }

  // 4. Soaring 5-tier tapering brick shikhara with rhythmic niches, amalaka & kalasha
  for (let i = 0; i < 5; i++) {
    const w = 1.24 - i * 0.145;
    const y0 = 1.36 + i * 0.295;
    b.addBoxBase(w - 0.06, 0.055, w - 0.06, 0, y0, 0, "cap", { color: C.capDark });
    b.addBoxBase(w, 0.175, w, 0, y0 + 0.055, 0, "carved", { color: i % 2 === 0 ? BRICK_BASE : BRICK_SUN });
    b.addBoxBase(w + 0.06, 0.065, w + 0.06, 0, y0 + 0.23, 0, "sandstone", { color: C.stuccoLight });
    if (i < 4) for (const face of (i === 0 ? (["-z", "-x", "+x"] as const) : (["+z", "-z", "-x", "+x"] as const))) {
      addWallBox(b, face, 0.24 - i * 0.025, 0.13, 0.04, 0, y0 + 0.075, (face === "+z" || face === "+x" ? 1 : -1) * (w * 0.5 + 0.008), "recess", C.recessDeep);
    }
  }
  b.addCylinderBase(0.24, 0.28, 0.1, 14, 0, 2.835, 0, "cap", { color: C.capBase, flat: false });
  b.addLatheBase(AMALAKA_PROFILE, 16, 0, 2.93, 0, "sandstone", { color: C.sandstoneLight });
  b.addLatheBase(KALASHA_PROFILE, 12, 0, 3.1, 0, "carved", { color: C.ochreGold });

  return b.build("brick_temple");
}

/**
 * Monumental Gupta multi-terraced brick temple (Ahichhatra ACI / Pawaya / Aphsad /
 * Nalanda Temple 3 typology): three broad diminishing pilastered brick terraces
 * with recessed terracotta-plaque niches, four corner terrace turrets, continuous
 * grand axial front stairway (+Z), and a compact summit sanctuary shrine.
 */
export function buildTerracedTemple(): THREE.Group {
  const b = new MiniatureBuilder();

  // 1. Grounded earth-brick base apron, Terrace 1 retaining platform & corner turrets
  b.addBoxBase(3.26, 0.08, 3.06, 0, 0.0, 0, "earth", { color: C.earthBase });
  b.addBoxBase(3.06, 0.34, 2.86, 0, 0.08, 0, "carved", { color: BRICK_DEEP });
  addPerimeterPilasters(b, 1.52, 1.42, 0.08, 0.34, [-1.02, -0.52, 0, 0.52, 1.02], [-0.94, -0.46, 0, 0.46, 0.94], 0.11, 0.08, BRICK_SUN, 0.56);
  b.addBoxBase(3.14, 0.06, 2.94, 0, 0.42, 0, "sandstone", { color: C.stuccoBase });
  b.addBoxBase(3.02, 0.03, 2.88, 0, 0.48, 0, "earth", { color: C.earthLight });

  for (const u of [-0.77, -0.26, 0.26, 0.77] as const) {
    b.addBoxBase(0.24, 0.2, 0.04, u, 0.16, -1.44, "recess", { color: C.recessInner, variation: 0 });
    if (Math.abs(u) > 0.55) b.addBoxBase(0.24, 0.2, 0.04, u, 0.16, 1.44, "recess", { color: C.recessInner, variation: 0 });
  }
  for (const s of [-1, 1] as const) {
    for (const u of [-0.7, -0.23, 0.23, 0.7] as const) b.addBoxBase(0.04, 0.2, 0.24, s * 1.54, 0.16, u, "recess", { color: C.recessInner, variation: 0 });
    for (const sz of [-1, 1] as const) {
      b.addBoxBase(0.36, 0.28, 0.36, s * 1.24, 0.51, sz * 1.14, "carved", { color: BRICK_BASE });
      addRoofCap(b, 0.42, 0.42, s * 1.24, 0.79, sz * 1.14, C.stuccoLight, C.capBase, 0.05, 0.06);
    }
  }

  // 2. Terrace 2 & Terrace 3 stepped brick platforms + continuous axial stairway (+Z)
  b.addBoxBase(2.26, 0.36, 2.12, 0, 0.51, 0, "carved", { color: BRICK_BASE });
  addPerimeterPilasters(b, 1.12, 1.05, 0.51, 0.36, [-0.56, 0, 0.56], [-0.52, 0, 0.52], 0.1, 0.08, BRICK_SUN, 0.46);
  for (const u of [-0.28, 0.28] as const) {
    b.addBoxBase(0.26, 0.2, 0.04, u, 0.59, -1.07, "recess", { color: C.recessInner, variation: 0 });
    b.addBoxBase(0.04, 0.2, 0.24, -1.14, 0.59, u * 0.93, "recess", { color: C.recessInner, variation: 0 });
    b.addBoxBase(0.04, 0.2, 0.24, 1.14, 0.59, u * 0.93, "recess", { color: C.recessInner, variation: 0 });
  }
  b.addBoxBase(2.36, 0.06, 2.22, 0, 0.87, 0, "sandstone", { color: C.stuccoLight });
  b.addBoxBase(2.24, 0.03, 2.16, 0, 0.93, 0, "earth", { color: C.earthLight });

  b.addBoxBase(1.56, 0.3, 1.48, 0, 0.96, 0, "carved", { color: BRICK_SUN });
  addPerimeterPilasters(b, 0.77, 0.73, 0.96, 0.3, [0], [0], 0.1, 0.07, C.roseLight, 0.36);
  addRoofCap(b, 1.68, 1.6, 0, 1.26, 0, C.stuccoLight, C.capBase, 0.055, 0.04);

  addFrontSteps(b, 0.72, 4, 0.51, 0.0, 1.44, 1.88, C.stuccoLight, BRICK_DEEP, 0.11);
  addFrontSteps(b, 0.64, 4, 0.45, 0.51, 1.07, 1.44, C.stuccoLight, BRICK_DEEP, 0.1);
  addFrontSteps(b, 0.56, 3, 0.395, 0.96, 0.76, 1.07, C.stuccoLight, BRICK_BASE, 0.09);

  // 3. Compact brick summit sanctuary shrine crowning Terrace 3
  b.addBoxBase(0.96, 0.48, 0.94, 0, 1.355, -0.1, "carved", { color: BRICK_BASE });
  addCornerPilasters(b, 0.47, 0.46, 1.355, 0.48, 0.13, C.roseLight, -0.1);
  addFramedRecess(b, "+z", 0, 1.355, 0.37, 0.32, 0.36, 0.06, BRICK_DEEP, C.stuccoLight, 0.05);
  for (const face of ["-x", "+x", "-z"] as const) addWallBox(b, face, 0.24, 0.24, 0.04, face === "-z" ? 0 : -0.1, 1.46, face === "-z" ? -0.58 : (face === "+x" ? 0.49 : -0.49), "recess", C.recessDeep);
  addRoofCap(b, 1.14, 1.12, 0, 1.835, -0.1, C.stuccoLight, C.capDark, 0.065, 0.055);
  b.addBoxBase(0.7, 0.065, 0.68, 0, 1.955, -0.1, "cap", { color: C.capBase });

  return b.build("terraced_temple");
}

/**
 * Gupta quadrangular brick monastery (chatuhshala vihara — Nalanda / Kumrahar / Sarnath):
 * sunlit open courtyard with votive stupa & well, pillared cloister veranda over shadowed
 * walkway, four-sided ring of monk cells, projecting front gateway (+Z) & rear shrine (-Z).
 */
export function buildMonastery(): THREE.Group {
  const b = new MiniatureBuilder();

  // 1. Broad plinth, flush gateway apron, open sunlit courtyard & votive stupa/well
  b.addBoxBase(3.18, 0.14, 3.18, 0, 0.0, 0, "carved", { color: BRICK_DEEP });
  b.addBoxBase(3.06, 0.05, 3.06, 0, 0.14, 0, "sandstone", { color: C.stuccoLight });
  b.addBoxBase(1.34, 0.14, 0.17, 0, 0.0, 1.675, "carved", { color: BRICK_DEEP });
  b.addBoxBase(1.26, 0.05, 0.19, 0, 0.14, 1.625, "sandstone", { color: C.stuccoLight });

  b.addBoxBase(0.56, 0.09, 0.56, 0, 0.19, 0, "carved", { color: BRICK_SUN });
  b.addCylinderBase(0.16, 0.18, 0.12, 16, 0, 0.28, 0, "sandstone", { color: C.stuccoLight, flat: false });
  b.addCylinderBase(0.055, 0.16, 0.12, 16, 0, 0.4, 0, "carved", { color: C.ochreGold, flat: false });
  b.addCylinderBase(0.105, 0.115, 0.095, 12, 0.46, 0.19, 0.44, "carved", { color: BRICK_BASE, flat: false });
  b.addCylinderBase(0.072, 0.072, 0.025, 10, 0.46, 0.268, 0.44, "recess", { color: C.recessDeep, variation: 0 });

  // 2. Four-sided ring of cloistered monk cells & segmented flat roofs
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.46, 0.68, 3.0, sx * 1.27, 0.19, 0, "carved", { color: BRICK_BASE });
    b.addBoxBase(0.42, 0.68, 0.46, sx * 0.83, 0.19, 1.27, "carved", { color: BRICK_BASE });
    b.addBoxBase(0.54, 0.055, 3.08, sx * 1.27, 0.87, 0, "sandstone", { color: C.stuccoBase });
    b.addBoxBase(0.46, 0.045, 3.0, sx * 1.27, 0.925, 0, "cap", { color: C.capBase });
    for (const rz of [-0.48, 0.0, 0.48] as const) b.addBoxBase(0.4, 0.028, 0.045, sx * 1.27, 0.97, rz, "cap", { color: C.capLight });
    b.addBoxBase(0.38, 0.055, 0.54, sx * 0.81, 0.87, 1.27, "sandstone", { color: C.stuccoBase });
    b.addBoxBase(0.42, 0.045, 0.46, sx * 0.83, 0.925, 1.27, "cap", { color: C.capBase });
    b.addBoxBase(0.56, 0.045, 0.46, sx * 0.76, 0.925, -1.27, "cap", { color: C.capBase });
  }
  b.addBoxBase(2.08, 0.68, 0.46, 0, 0.19, -1.27, "carved", { color: BRICK_BASE });
  b.addBoxBase(2.0, 0.055, 0.54, 0, 0.87, -1.27, "sandstone", { color: C.stuccoBase });
  addPerimeterPilasters(b, 1.5, 1.5, 0.19, 0.68, [-0.96, -0.48, 0, 0.48, 0.96], [-0.96, -0.48, 0, 0.48, 0.96], 0.1, 0.075, BRICK_SUN, 0.64);

  // 3. Cloister shadowed veranda walkway, 12 inner pillars, lower eaves & cell doors
  for (const [fw, fd, fx, fz, ew, ed, ex, ez, cw, cd, cx, cz] of [
    [0.24, 2.08, -0.92, 0, 0.28, 2.08, -0.9, 0, 0.26, 2.08, -0.91, 0],
    [0.24, 2.08, 0.92, 0, 0.28, 2.08, 0.9, 0, 0.26, 2.08, 0.91, 0],
    [0.46, 0.24, -0.57, 0.92, 0.42, 0.28, -0.55, 0.9, 0.42, 0.26, -0.55, 0.91],
    [0.46, 0.24, 0.57, 0.92, 0.42, 0.28, 0.55, 0.9, 0.42, 0.26, 0.55, 0.91],
    [1.6, 0.24, 0, -0.92, 1.52, 0.28, 0, -0.9, 1.52, 0.26, 0, -0.91],
  ] as const) {
    b.addBoxBase(fw, 0.02, fd, fx, 0.191, fz, "recess", { color: C.recessInner, variation: 0 });
    b.addBoxBase(ew, 0.05, ed, ex, 0.66, ez, "sandstone", { color: C.sandstoneBase });
    b.addBoxBase(cw, 0.045, cd, cx, 0.71, cz, "cap", { color: C.capDark });
  }

  const pillars: readonly [number, number][] = [
    [-0.81, -0.81], [0.81, -0.81], [-0.81, 0.81], [0.81, 0.81],
    [-0.81, -0.28], [-0.81, 0.28], [0.81, -0.28], [0.81, 0.28],
    [-0.34, -0.81], [0.34, -0.81], [-0.34, 0.81], [0.34, 0.81],
  ];
  for (const [px, pz] of pillars) b.addBoxBase(0.1, 0.47, 0.1, px, 0.19, pz, "sandstone", { color: C.sandstoneLight });

  for (const dz of [-0.62, 0, 0.62] as const) {
    addFramedRecess(b, "+x", dz, 0.19, -1.04, 0.24, 0.39, 0.04, BRICK_DEEP, C.sandstoneWarm, 0.03);
    addFramedRecess(b, "-x", dz, 0.19, 1.04, 0.24, 0.39, 0.04, BRICK_DEEP, C.sandstoneWarm, 0.03);
  }
  for (const dx of [-0.66, 0.66] as const) addFramedRecess(b, "+z", dx, 0.19, -1.04, 0.24, 0.39, 0.04, BRICK_DEEP, C.sandstoneWarm, 0.03);
  addFramedRecess(b, "+z", 0, 0.19, -1.04, 0.34, 0.41, 0.05, BRICK_DEEP, C.stuccoLight, 0.045);
  for (const dx of [-0.82, 0.82] as const) addFramedRecess(b, "-z", dx, 0.19, 1.04, 0.2, 0.38, 0.04, BRICK_DEEP, C.sandstoneWarm, 0.025);

  // 4. Projecting front entrance gateway (+Z) & raised rear central shrine (-Z)
  for (const sx of [-1, 1] as const) b.addBoxBase(0.28, 0.59, 0.66, sx * 0.48, 0.19, 1.37, "carved", { color: BRICK_SUN });
  b.addBoxBase(0.68, 0.03, 0.66, 0, 0.191, 1.37, "recess", { color: C.recessInner, variation: 0 });
  b.addBoxBase(0.68, 0.04, 0.66, 0, 0.74, 1.37, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(1.24, 0.26, 0.66, 0, 0.78, 1.37, "carved", { color: BRICK_BASE });
  addRoofCap(b, 1.4, 0.78, 0, 1.04, 1.37, C.stuccoLight, C.capDark, 0.065, 0.055);
  addFrontSteps(b, 0.86, 2, 0.19, 0.0, 1.68, 2.0, C.stuccoLight, BRICK_DEEP, 0.11);

  b.addBoxBase(0.96, 0.34, 0.6, 0, 0.925, -1.27, "carved", { color: BRICK_SUN });
  addCornerPilasters(b, 0.47, 0.29, 0.925, 0.34, 0.11, C.roseLight, -1.27);
  addFramedRecess(b, "+z", 0, 0.96, -0.97, 0.28, 0.24, 0.045, BRICK_DEEP, C.stuccoLight, 0.04);
  b.addBoxBase(0.24, 0.2, 0.04, 0, 1.0, -1.58, "recess", { color: C.recessDeep, variation: 0 });
  addRoofCap(b, 1.14, 0.76, 0, 1.265, -1.27, C.stuccoLight, C.capDark, 0.07, 0.055);

  return b.build("monastery");
}
