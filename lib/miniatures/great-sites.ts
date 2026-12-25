import * as THREE from "three";
import { hashSigned, MiniatureBuilder } from "./builder";
import { MINIATURE_COLORS as C, type MaterialSlot } from "./materials";

type Axis = "x" | "z";
type Sign = 1 | -1;
type Wall = readonly [axis: Axis, face: number, sign: Sign];

const BASALT = {
  dark: 0x4b433d,
  mid: 0x5c5249,
  warm: 0x6f6154,
  ochreBand: 0x997a58,
  carvedLight: 0x9f8567,
  carvedMid: 0x826c55,
  carvedDark: 0x655547,
} as const;

const TERRACOTTA = {
  sun: 0xcf754f,
  light: 0xc26745,
  base: 0xb15839,
  mid: 0x9b482e,
  deep: 0x803925,
  eroded: 0x6c3829,
} as const;

const FOLIAGE = {
  sun: 0x667f48,
  mid: 0x526b3b,
  deep: 0x41562f,
  bark: 0x6c4f38,
} as const;

const GOLD = {
  bright: 0xdcb056,
  warm: 0xc89947,
} as const;

const CHUNAR = {
  polishLight: 0xdfc8a2,
  polishBase: 0xd3b78d,
  polishMid: 0xc3a378,
  inscribed: 0xb08f64,
} as const;

const AMALAKA_PROFILE: readonly [number, number][] = [
  [0.14, 0],
  [0.25, 0.025],
  [0.3, 0.072],
  [0.29, 0.112],
  [0.22, 0.15],
  [0.12, 0.172],
];

const KALASHA_PROFILE: readonly [number, number][] = [
  [0.1, 0],
  [0.125, 0.042],
  [0.105, 0.09],
  [0.052, 0.13],
  [0.074, 0.155],
  [0.038, 0.195],
  [0.005, 0.245],
];

const STUPA_DOME_PROFILE: readonly [number, number][] = [
  [0.24, 0.0],
  [0.245, 0.08],
  [0.236, 0.16],
  [0.212, 0.23],
  [0.17, 0.29],
  [0.11, 0.335],
  [0.04, 0.36],
  [0.004, 0.368],
];

/** Places a box aligned to a cardinal wall (`x` faces ±Z, `z` faces ±X), protruding outward. */
function wallBox(
  b: MiniatureBuilder,
  [axis, face, sign]: Wall,
  lat: number,
  y: number,
  protrude: number,
  span: number,
  h: number,
  thick: number,
  slot: MaterialSlot,
  color: number,
  variation?: number,
): void {
  const c = face + sign * (protrude - thick * 0.5);
  const opts = variation === undefined ? { color } : { color, variation };
  if (axis === "x") b.addBoxBase(span, h, thick, lat, y, c, slot, opts);
  else b.addBoxBase(thick, h, span, c, y, lat, slot, opts);
}

/** Places a horizontal cylinder oriented along a cardinal wall normal (for arches / kudus). */
function wallCyl(
  b: MiniatureBuilder,
  [axis, face, sign]: Wall,
  lat: number,
  yCenter: number,
  protrude: number,
  radius: number,
  depth: number,
  segs: number,
  slot: MaterialSlot,
  color: number,
  variation?: number,
): void {
  const c = face + sign * (protrude - depth * 0.5);
  const geo = new THREE.CylinderGeometry(radius, radius, depth, segs);
  const matrix = new THREE.Matrix4();
  if (axis === "x") matrix.makeRotationX(Math.PI / 2).setPosition(lat, yCenter, c);
  else matrix.makeRotationZ(Math.PI / 2).setPosition(c, yCenter, lat);
  b.addGeometry(geo, slot, { color, variation, flat: false, matrix }, true);
}

/** Places a box rotated by `rotY` around a local pivot `(px, pz)` offset by `(lx, lz)`. */
function addLocalBox(
  b: MiniatureBuilder,
  px: number,
  pz: number,
  rotY: number,
  lx: number,
  yBottom: number,
  lz: number,
  w: number,
  h: number,
  d: number,
  slot: MaterialSlot,
  color: number,
  variation?: number,
): void {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const wx = px + lx * cos + lz * sin;
  const wz = pz - lx * sin + lz * cos;
  b.addBoxBase(w, h, d, wx, yBottom, wz, slot, {
    color,
    variation,
    rotY,
  });
}

/** Adds a stepped front (+Z) stairway with flanking two-tier balustrade cheeks. */
function addSteps(
  b: MiniatureBuilder,
  xCenter: number,
  w: number,
  steps: number,
  totalH: number,
  yBase: number,
  zBack: number,
  zFront: number,
  treadColor: number,
  altTreadColor: number,
  cheekColor: number,
  cheekW = 0.09,
): void {
  const run = zFront - zBack;
  const stepH = totalH / steps;
  const treadD = run / steps;
  for (let i = 0; i < steps; i++) {
    const d = zFront - i * treadD - (zBack - 0.03);
    b.addBoxBase(w, stepH + 0.008, d, xCenter, yBase + i * stepH, zBack - 0.03 + d * 0.5, "sandstone", {
      color: i % 2 === 0 ? treadColor : altTreadColor,
    });
  }
  const midZ = zBack + run * 0.5;
  const rearD = midZ - (zBack - 0.02);
  const frontD = zFront + 0.02 - midZ;
  for (const sx of [-1, 1] as const) {
    const cx = xCenter + sx * (w * 0.5 + cheekW * 0.5);
    b.addBoxBase(cheekW, totalH + 0.05, rearD, cx, yBase, zBack - 0.02 + rearD * 0.5, "carved", {
      color: cheekColor,
    });
    b.addBoxBase(cheekW, totalH * 0.54 + 0.035, frontD, cx, yBase, midZ + frontD * 0.5, "carved", {
      color: cheekColor,
    });
  }
}

/** Creates a grounded faceted boulder/outcrop with welded vertices and flat base at y = 0. */
function createFacetedRock(
  rx: number,
  ry: number,
  rz: number,
  seed: number,
  flattenBottom = true,
): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, 1);
  const geo = base.index ? base.toNonIndexed() : base;
  if (geo !== base) base.dispose();
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const qx = Math.round(vx * 100);
    const qy = Math.round(vy * 100);
    const qz = Math.round(vz * 100);
    const n = 1 + hashSigned(seed + qx * 1.13 + qy * 2.71 + qz * 3.89) * 0.16;
    const ny = flattenBottom ? Math.max(0, (vy + 0.52) / 1.52) : (vy + 1) * 0.5;
    pos.setXYZ(i, vx * rx * n, ny * ry * (0.9 + n * 0.1), vz * rz * n);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Stratified Deccan basalt + ochre seam color ramp for Ajanta cliff ravine. */
function basaltStrataColor(y: number, x: number, z: number): number {
  const wave = Math.sin(x * 1.8 + z * 1.5) * 0.05;
  const h = y + wave;
  if (h < 0.25) return BASALT.dark;
  if (h < 0.52) return BASALT.mid;
  if (h < 0.66) return BASALT.ochreBand;
  if (h < 0.98) return BASALT.warm;
  if (h < 1.14) return BASALT.dark;
  return BASALT.mid;
}

/** Stratified Vindhyan sandstone color ramp for Udayagiri escarpment. */
function vindhyanStrataColor(y: number, x: number, z: number): number {
  const wave = Math.sin(x * 2.3 + z * 1.4) * 0.04;
  const h = y + wave;
  if (h < 0.24) return C.rockShadow;
  if (h < 0.54) return C.rockOchre;
  if (h < 0.84) return C.rockBuff;
  if (h < 1.02) return C.rockShadow;
  if (h < 1.28) return C.rockSunlit;
  return C.rockBuff;
}

/**
 * 1. Ajanta Caves (Waghora Gorge, Maharashtra, 5th c. Vakataka-Gupta):
 * Curved crescent Deccan basalt cliff ravine (horseshoe arc opening toward +Z)
 * with Cave 19's sculpted chaitya horseshoe window and arched doorway at center,
 * flanked by colonnaded vihara cave verandas (Caves 16 & 26), stratified dark
 * basalt / warm ochre rock ledges, and a stepped valley approach path.
 */
export function buildAjanta(): THREE.Group {
  const b = new MiniatureBuilder();

  // Valley arc pivot shifted forward so the concave cliff wraps around +Z
  const arcCenterZ = 0.78;
  const cliffR = 1.32;

  // 1. Curved Horseshoe Basalt Cliff Massing (11 overlapping faceted strata segments)
  const segCount = 11;
  for (let i = 0; i < segCount; i++) {
    const frac = i / (segCount - 1) - 0.5; // -0.5 .. +0.5
    const angle = frac * 2.42; // ~-70 deg .. +70 deg
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const rCenter = cliffR + 0.34;
    const cx = sinA * rCenter;
    const cz = arcCenterZ - cosA * rCenter;
    // Slight natural height undulation along the basalt canyon rim
    const hBase = 1.46 - Math.abs(frac) * 0.24 + hashSigned(i * 11.7 + 3.1) * 0.08;

    // Lower basalt cliff wall
    b.addBoxBase(0.56, hBase, 0.72, cx, 0.0, cz, "sandstone", {
      color: BASALT.mid,
      rotY: -angle,
      heightTint: basaltStrataColor,
      grain: 0.032,
    });

    // Stepped upper basalt ledge receding toward the gorge rim
    const rTop = cliffR + 0.56;
    b.addBoxBase(0.52, 0.42 + hashSigned(i * 7.3) * 0.06, 0.54, sinA * rTop, hBase - 0.14, arcCenterZ - cosA * rTop, "cap", {
      color: i % 2 === 0 ? BASALT.dark : BASALT.warm,
      rotY: -angle,
    });

    // Stratified overhanging ochre-basalt cliff brow ledge above cave mouths
    const rBrow = cliffR + 0.04;
    b.addBoxBase(0.46, 0.12, 0.24, sinA * rBrow, 1.12 + hashSigned(i * 5.1) * 0.03, arcCenterZ - cosA * rBrow, "cap", {
      color: i % 2 === 0 ? BASALT.ochreBand : BASALT.warm,
      rotY: -angle,
    });

    // Restrained hillside earth scrub patches along the plateau crest
    if (i % 2 === 0) {
      const patch = createFacetedRock(0.28, 0.12, 0.24, 31.4 + i * 9.3);
      const m = new THREE.Matrix4().makeTranslation(sinA * (rTop + 0.06), hBase + 0.2, arcCenterZ - cosA * (rTop + 0.06));
      b.addGeometry(patch, "earth", { color: C.earthBase, flat: true, variation: 0.04, matrix: m }, true);
    }
  }

  // Craggy basalt outcrops anchoring the gorge wings & rear escarpment
  const cliffRocks: readonly [number, number, number, number, number, number, number][] = [
    [0.36, 0.58, 0.34, -1.62, 0.0, 0.34, 17.2],
    [0.36, 0.54, 0.32, 1.62, 0.0, 0.34, 29.5],
    [0.44, 0.42, 0.38, -1.48, 0.0, -0.58, 41.8],
    [0.44, 0.44, 0.38, 1.48, 0.0, -0.58, 53.1],
    [0.54, 0.48, 0.4, 0.0, 0.0, -1.16, 67.4],
  ];
  for (const [rx, ry, rz, x, y, z, seed] of cliffRocks) {
    const rock = createFacetedRock(rx, ry, rz, seed);
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    b.addGeometry(rock, "sandstone", { color: BASALT.mid, flat: true, heightTint: basaltStrataColor, matrix: m }, true);
  }

  // 2. Centerpiece: Cave 19 Chaitya Facade (at center of horseshoe, facing +Z)
  const c19z = arcCenterZ - cliffR + 0.06; // ~ -0.48
  // Carved recessed facade surround
  b.addBoxBase(0.86, 1.06, 0.26, 0, 0.08, c19z - 0.04, "carved", { color: BASALT.carvedMid });
  // Deep dark arched rock-cut doorway cavity + projecting pillared portico porch
  b.addBoxBase(0.26, 0.34, 0.2, 0, 0.14, c19z + 0.02, "recess", { color: C.recessDeep, variation: 0 });
  wallCyl(b, ["x", c19z + 0.12, 1], 0, 0.46, 0, 0.125, 0.18, 14, "recess", C.recessDeep, 0);
  // Twin ornate entrance porch pillars & projecting flat porch canopy
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.085, 0.38, 0.085, sx * 0.2, 0.14, c19z + 0.18, "carved", { color: BASALT.carvedLight });
    b.addBoxBase(0.11, 0.055, 0.11, sx * 0.2, 0.52, c19z + 0.18, "carved", { color: C.sandstoneWarm });
    // Flanking standing Buddha relief niches beside Cave 19 doorway
    b.addBoxBase(0.14, 0.36, 0.06, sx * 0.34, 0.18, c19z + 0.09, "carved", { color: BASALT.carvedLight });
    b.addBoxBase(0.08, 0.24, 0.04, sx * 0.34, 0.22, c19z + 0.11, "recess", { color: C.recessInner, variation: 0 });
  }
  b.addBoxBase(0.56, 0.065, 0.26, 0, 0.56, c19z + 0.14, "carved", { color: C.sandstoneWarm });

  // Iconic Cave 19 Sculpted Horseshoe Chaitya Arch Window (Kudu / Gavaksha) above porch!
  wallCyl(b, ["x", c19z + 0.14, 1], 0, 0.81, 0.02, 0.225, 0.11, 18, "carved", C.sandstoneWarm);
  wallCyl(b, ["x", c19z + 0.155, 1], 0, 0.805, 0.02, 0.175, 0.08, 16, "carved", BASALT.carvedLight);
  wallCyl(b, ["x", c19z + 0.165, 1], 0, 0.79, 0.02, 0.132, 0.08, 16, "recess", C.recessDeep, 0);
  // Chaitya arch crest finial (kirtimukha apex) & wooden-ribbed lattice screen inside window
  b.addBoxBase(0.08, 0.09, 0.09, 0, 1.0, c19z + 0.13, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.24, 0.032, 0.035, 0, 0.76, c19z + 0.165, "carved", { color: BASALT.carvedLight });
  b.addBoxBase(0.028, 0.14, 0.035, 0, 0.79, c19z + 0.165, "carved", { color: BASALT.carvedLight });
  // Lower sculpted cornice band across Cave 19 upper frieze
  b.addBoxBase(0.88, 0.055, 0.16, 0, 0.625, c19z + 0.06, "carved", { color: BASALT.carvedLight });

  // 3. Flanking Colonnaded Vihara Cave Verandas (Caves 16 & 26 along curving cliff)
  const viharaAngles = [-0.58, 0.58] as const;
  for (const ang of viharaAngles) {
    const px = Math.sin(ang) * (cliffR - 0.04);
    const pz = arcCenterZ - Math.cos(ang) * (cliffR - 0.04);
    const rotY = -ang; // faces inward toward valley center (+Z)

    // Deep dark rock-cut veranda shadow gallery
    addLocalBox(b, px, pz, rotY, 0, 0.14, -0.02, 0.72, 0.64, 0.24, "recess", C.recessDeep, 0);
    // Carved rock-cut veranda plinth & entablature cornice
    addLocalBox(b, px, pz, rotY, 0, 0.06, 0.09, 0.82, 0.09, 0.28, "carved", BASALT.carvedMid);
    addLocalBox(b, px, pz, rotY, 0, 0.77, 0.08, 0.84, 0.09, 0.26, "carved", BASALT.carvedLight);
    addLocalBox(b, px, pz, rotY, 0, 0.86, 0.09, 0.88, 0.06, 0.3, "carved", C.sandstoneWarm);

    // Four carved rock-cut veranda columns with bracket capitals
    for (const lx of [-0.31, -0.105, 0.105, 0.31] as const) {
      addLocalBox(b, px, pz, rotY, lx, 0.15, 0.12, 0.075, 0.54, 0.075, "carved", BASALT.carvedLight);
      addLocalBox(b, px, pz, rotY, lx, 0.69, 0.12, 0.125, 0.08, 0.095, "carved", C.sandstoneWarm);
    }

    // Miniature carved kudu dormer accents along the vihara frieze
    for (const lx of [-0.24, 0, 0.24] as const) {
      addLocalBox(b, px, pz, rotY, lx, 0.89, 0.23, 0.08, 0.075, 0.045, "carved", C.sandstoneLight);
    }
  }

  // Secondary outer monastic cave openings on the extreme curved wings
  for (const ang of [-1.04, 1.04] as const) {
    const px = Math.sin(ang) * (cliffR - 0.02);
    const pz = arcCenterZ - Math.cos(ang) * (cliffR - 0.02);
    const rotY = -ang;
    addLocalBox(b, px, pz, rotY, 0, 0.14, 0.0, 0.42, 0.5, 0.18, "recess", C.recessDeep, 0);
    addLocalBox(b, px, pz, rotY, 0, 0.06, 0.06, 0.5, 0.08, 0.22, "carved", BASALT.carvedDark);
    addLocalBox(b, px, pz, rotY, 0, 0.64, 0.06, 0.52, 0.08, 0.22, "carved", BASALT.carvedMid);
    for (const lx of [-0.15, 0.15] as const) {
      addLocalBox(b, px, pz, rotY, lx, 0.14, 0.09, 0.065, 0.5, 0.065, "carved", BASALT.carvedLight);
    }
  }

  // 4. Grounded Ravine Floor Terrace & Stepped Valley Approach Path (+Z)
  b.addCylinderBase(1.24, 1.32, 0.065, 24, 0, 0.0, 0.12, "earth", { color: C.rockShadow, flat: true });
  b.addBoxBase(1.66, 0.075, 0.56, 0, 0.0, -0.22, "sandstone", { color: BASALT.carvedDark });
  b.addBoxBase(0.96, 0.075, 0.44, 0, 0.065, -0.32, "sandstone", { color: BASALT.carvedMid });
  // Stepped valley approach path descending from Cave 19 court out toward +Z
  addSteps(b, 0, 0.54, 4, 0.14, 0.0, -0.06, 0.72, C.sandstoneBase, C.rockOchre, BASALT.carvedMid, 0.08);
  // Subtle dry-riverbank boulder edge flanking the valley entry
  for (const [rx, ry, rz, x, z, seed] of [
    [0.22, 0.14, 0.18, -0.84, 0.72, 79.1],
    [0.24, 0.15, 0.18, 0.86, 0.68, 88.4],
  ] as const) {
    const rock = createFacetedRock(rx, ry, rz, seed);
    const m = new THREE.Matrix4().makeTranslation(x, 0, z);
    b.addGeometry(rock, "cap", { color: BASALT.warm, flat: true, matrix: m }, true);
  }

  return b.build("ajanta");
}

/**
 * 2. Mahabodhi Temple, Bodh Gaya (Bihar, Gupta-era core):
 * Moulded brick-and-stucco terrace, soaring straight-edged pyramidal brick shikhara
 * with rhythmic recessed niches and chaitya-arch moldings, 4 distinct corner miniature
 * karna-kuta towers, projecting eastern arched vestibule & stairs (+Z), crowning
 * amalaka & golden kalasha, and the sacred Bodhi tree enclosure behind (-Z).
 */
export function buildMahabodhi(): THREE.Group {
  const b = new MiniatureBuilder();
  const mainZ = 0.2;

  // 1. Broad Moulded Brick-and-Stucco Terrace Platform (extended -Z for Bodhi enclosure)
  b.addBoxBase(2.26, 0.14, 2.74, 0, 0.0, -0.04, "carved", { color: TERRACOTTA.deep });
  b.addBoxBase(2.14, 0.06, 2.62, 0, 0.14, -0.04, "sandstone", { color: C.stuccoBase });
  b.addBoxBase(2.1, 0.14, 2.58, 0, 0.2, -0.04, "carved", { color: TERRACOTTA.base });
  b.addBoxBase(2.18, 0.06, 2.66, 0, 0.34, -0.04, "sandstone", { color: C.stuccoLight });

  // Rhythmic terrace side niches
  for (const sx of [-1, 1] as const) {
    for (const dz of [-0.92, -0.46, 0.0, 0.46, 0.92] as const) {
      b.addBoxBase(0.04, 0.14, 0.2, sx * 1.06, 0.2, dz - 0.04, "recess", { color: C.recessInner, variation: 0 });
    }
  }

  // 2. Main Brick-and-Stucco Lower Sanctum Hall (y = 0.40..1.28)
  b.addBoxBase(1.66, 0.88, 1.66, 0, 0.4, mainZ, "carved", { color: TERRACOTTA.base });
  b.addBoxBase(1.74, 0.065, 1.74, 0, 0.82, mainZ, "sandstone", { color: C.stuccoBase });
  b.addBoxBase(1.78, 0.075, 1.78, 0, 1.24, mainZ, "sandstone", { color: C.stuccoLight });

  // Arched recessed Buddha niches on -X, +X, and -Z sanctum faces
  const lowerWalls: readonly Wall[] = [
    ["z", 0.83, 1],
    ["z", -0.83, -1],
    ["x", mainZ - 0.83, -1],
  ];
  for (const wall of lowerWalls) {
    const centerLat = wall[0] === "z" ? mainZ : 0;
    for (const off of [-0.46, 0, 0.46] as const) {
      const lat = centerLat + off;
      wallBox(b, wall, lat, 0.46, 0.055, 0.26, 0.32, 0.06, "carved", TERRACOTTA.sun);
      wallBox(b, wall, lat, 0.49, 0.06, 0.14, 0.24, 0.035, "recess", C.recessDeep, 0);
      wallCyl(b, wall, lat, 0.74, 0.06, 0.09, 0.05, 10, "sandstone", C.stuccoLight);
      wallBox(b, wall, lat, 0.9, 0.055, 0.22, 0.28, 0.055, "carved", TERRACOTTA.light);
      wallBox(b, wall, lat, 0.93, 0.06, 0.12, 0.2, 0.032, "recess", C.recessDeep, 0);
    }
  }

  // 3. Projecting Eastern Arched Vestibule & Axial Stairs (+Z)
  b.addBoxBase(0.96, 0.9, 0.44, 0, 0.4, mainZ + 0.98, "carved", { color: TERRACOTTA.sun });
  b.addBoxBase(1.04, 0.07, 0.48, 0, 1.26, mainZ + 0.99, "sandstone", { color: C.stuccoLight });
  // Deep arched vestibule entrance recess & carved archivolts
  b.addBoxBase(0.38, 0.56, 0.22, 0, 0.4, mainZ + 1.12, "recess", { color: C.recessDeep, variation: 0 });
  wallCyl(b, ["x", mainZ + 1.22, 1], 0, 0.94, 0, 0.19, 0.2, 14, "recess", C.recessDeep, 0);
  wallCyl(b, ["x", mainZ + 1.24, 1], 0, 0.95, 0, 0.25, 0.08, 14, "sandstone", C.stuccoLight);
  // Stepped vestibule gable pediment crowned by chaitya arch
  b.addBoxBase(0.76, 0.24, 0.36, 0, 1.33, mainZ + 0.92, "carved", { color: TERRACOTTA.base });
  b.addBoxBase(0.52, 0.18, 0.3, 0, 1.57, mainZ + 0.88, "carved", { color: TERRACOTTA.sun });
  wallCyl(b, ["x", mainZ + 1.07, 1], 0, 1.48, 0, 0.13, 0.06, 12, "recess", C.recessDeep, 0);
  // Front eastern stairs descending cleanly from vestibule to y = 0
  addSteps(b, 0, 0.72, 4, 0.4, 0.0, mainZ + 1.18, mainZ + 1.66, C.stuccoLight, C.stuccoBase, TERRACOTTA.deep, 0.1);

  // 4. Four Distinct Corner Miniature Karna-Kuta Towers (panchayatana skyline)
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const tx = sx * 0.64;
      const tz = mainZ + sz * 0.64;
      for (let t = 0; t < 4; t++) {
        const w = 0.36 - t * 0.062;
        const y0 = 1.31 + t * 0.175;
        b.addBoxBase(w, 0.135, w, tx, y0, tz, "carved", { color: t % 2 === 0 ? TERRACOTTA.sun : TERRACOTTA.base });
        b.addBoxBase(w + 0.03, 0.04, w + 0.03, tx, y0 + 0.135, tz, "sandstone", { color: C.stuccoLight });
      }
      b.addCylinderBase(0.075, 0.085, 0.055, 12, tx, 2.01, tz, "sandstone", { color: C.stuccoLight, flat: false });
      b.addCylinderBase(0.012, 0.042, 0.11, 10, tx, 2.065, tz, "carved", { color: GOLD.bright, flat: false });
    }
  }

  // 5. Soaring Straight-Edged Pyramidal Brick Shikhara (8 rhythmic tiers, y = 1.31..3.23)
  const spireTiers = 8;
  for (let i = 0; i < spireTiers; i++) {
    const t = i / (spireTiers - 1);
    const w = 1.18 - t * 0.8;
    const h = 0.24;
    const y0 = 1.31 + i * h;
    // Recessed horizontal shadow groove + main straight-edged brick course + stucco molding
    b.addBoxBase(w - 0.045, 0.035, w - 0.045, 0, y0, mainZ, "cap", { color: TERRACOTTA.eroded });
    b.addBoxBase(w, 0.155, w, 0, y0 + 0.035, mainZ, "carved", {
      color: i % 2 === 0 ? TERRACOTTA.base : TERRACOTTA.sun,
    });
    b.addBoxBase(w + 0.045, 0.05, w + 0.045, 0, y0 + 0.19, mainZ, "sandstone", { color: C.stuccoLight });

    // Rhythmic recessed niches + chaitya-arch moldings on all 4 spire faces
    const halfW = w * 0.5;
    const nicheSpan = Math.max(0.09, w * 0.19);
    const walls: readonly Wall[] = [
      ["x", mainZ + halfW, 1],
      ["x", mainZ - halfW, -1],
      ["z", halfW, 1],
      ["z", -halfW, -1],
    ];
    for (const wall of walls) {
      if (i === 0 && wall[0] === "x" && wall[2] === 1) continue;
      const lat0 = wall[0] === "z" ? mainZ : 0;
      const offsets = i < 4 ? [-w * 0.26, 0, w * 0.26] : [0];
      for (const off of offsets) {
        wallBox(b, wall, lat0 + off, y0 + 0.05, 0.025, nicheSpan, 0.11, 0.035, "recess", C.recessDeep, 0);
        wallCyl(b, wall, lat0 + off, y0 + 0.165, 0.032, nicheSpan * 0.56, 0.035, 6, "sandstone", C.stuccoBase);
      }
    }
  }

  // Crowning neck, ribbed amalaka & gleaming golden kalasha spire
  b.addCylinderBase(0.17, 0.2, 0.09, 16, 0, 3.23, mainZ, "cap", { color: C.capLight, flat: false });
  b.addLatheBase(AMALAKA_PROFILE, 18, 0, 3.315, mainZ, "sandstone", { color: C.stuccoLight });
  b.addCylinderBase(0.14, 0.15, 0.06, 14, 0, 3.485, mainZ, "sandstone", { color: C.sandstoneLight, flat: false });
  b.addLatheBase(KALASHA_PROFILE, 14, 0, 3.54, mainZ, "carved", { color: GOLD.bright });

  // 6. Sacred Bodhi Tree Enclosure & Carved Vedika Railing Behind (-Z)
  const bodhiZ = -0.98;
  // Vajrasana diamond throne slab at the foot of the Bodhi tree
  b.addBoxBase(0.42, 0.1, 0.24, 0, 0.4, bodhiZ + 0.24, "carved", { color: C.sandstoneLight });
  // Carved sandstone vedika railing posts & crossbars surrounding the Bodhi tree
  const railPosts: readonly [number, number][] = [
    [-0.56, bodhiZ - 0.34],
    [-0.2, bodhiZ - 0.34],
    [0.2, bodhiZ - 0.34],
    [0.56, bodhiZ - 0.34],
    [-0.56, bodhiZ + 0.02],
    [0.56, bodhiZ + 0.02],
  ];
  for (const [rx, rz] of railPosts) {
    b.addBoxBase(0.065, 0.26, 0.065, rx, 0.4, rz, "sandstone", { color: C.sandstoneLight });
  }
  b.addBoxBase(1.18, 0.055, 0.06, 0, 0.62, bodhiZ - 0.34, "carved", { color: C.sandstoneWarm });
  b.addBoxBase(1.14, 0.04, 0.045, 0, 0.51, bodhiZ - 0.34, "carved", { color: C.sandstoneBase });
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.06, 0.055, 0.44, sx * 0.56, 0.62, bodhiZ - 0.14, "carved", { color: C.sandstoneWarm });
  }
  // Sculpted Sacred Bodhi Tree (gnarled trunk + clustered low-poly canopy puffs)
  b.addCylinderBase(0.075, 0.115, 0.44, 10, 0, 0.4, bodhiZ - 0.04, "cap", { color: FOLIAGE.bark, flat: true });
  b.addBoxBase(0.07, 0.24, 0.07, -0.1, 0.72, bodhiZ - 0.08, "cap", { color: FOLIAGE.bark, rotZ: 0.45 });
  b.addBoxBase(0.065, 0.24, 0.065, 0.11, 0.74, bodhiZ - 0.02, "cap", { color: FOLIAGE.bark, rotZ: -0.42 });

  const puffs: readonly [number, number, number, number, number, number, number, number][] = [
    [0.36, 0.26, 0.34, 0.0, 0.88, bodhiZ - 0.06, 12.1, FOLIAGE.mid],
    [0.28, 0.22, 0.26, -0.24, 0.82, bodhiZ - 0.12, 23.4, FOLIAGE.deep],
    [0.27, 0.22, 0.26, 0.25, 0.84, bodhiZ - 0.02, 34.7, FOLIAGE.sun],
    [0.24, 0.2, 0.24, -0.06, 1.04, bodhiZ - 0.1, 45.2, FOLIAGE.sun],
    [0.22, 0.18, 0.22, 0.12, 1.0, bodhiZ - 0.16, 56.8, FOLIAGE.mid],
  ];
  for (const [rx, ry, rz, x, y, z, seed, color] of puffs) {
    const puff = createFacetedRock(rx, ry, rz, seed, false);
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    b.addGeometry(puff, "earth", { color, flat: true, variation: 0.035, matrix: m }, true);
  }

  return b.build("mahabodhi");
}

/**
 * 3. Udayagiri Caves (Vidisha, MP, c. 401–412 CE, Chandragupta II):
 * Stratified Vindhyan sandstone ridge featuring Cave 5's deep open carved sanctuary
 * recess with a bold sculpted Varaha boar relief silhouette lifting Bhudevi,
 * flanked by the pillared rock-cut entrances of Cave 6 and Cave 1 and quarried
 * rock-cut steps (+Z).
 */
export function buildUdayagiri(): THREE.Group {
  const b = new MiniatureBuilder();

  // 1. Stratified Vindhyan Sandstone Ridge Escarpment (wide, horizontal layered massif)
  // Left wing (behind Cave 6), central massif (behind Cave 5 recess), right wing (behind Cave 1)
  b.addBoxBase(2.96, 0.36, 1.12, 0, 0.0, -0.28, "sandstone", {
    color: C.rockOchre,
    heightTint: vindhyanStrataColor,
    grain: 0.03,
  });
  b.addBoxBase(2.84, 0.92, 0.86, 0, 0.36, -0.4, "sandstone", {
    color: C.rockBuff,
    heightTint: vindhyanStrataColor,
    grain: 0.03,
  });
  // Flanking cliff piers framing the deep central Cave 5 alcove
  b.addBoxBase(0.92, 0.92, 0.44, -0.96, 0.36, 0.18, "sandstone", {
    color: C.rockBuff,
    heightTint: vindhyanStrataColor,
  });
  b.addBoxBase(0.92, 0.92, 0.44, 0.96, 0.36, 0.18, "sandstone", {
    color: C.rockBuff,
    heightTint: vindhyanStrataColor,
  });
  // Overhanging stratified cliff brow slab spanning across all three caves
  b.addBoxBase(2.98, 0.22, 1.24, 0, 1.22, -0.14, "sandstone", {
    color: C.rockSunlit,
    heightTint: vindhyanStrataColor,
  });
  b.addBoxBase(2.74, 0.14, 0.98, -0.06, 1.44, -0.28, "cap", { color: C.capLight });

  // Natural weathered boulders, ridge benches & dry hillside scrub on top
  const ridgeRocks: readonly [number, number, number, number, number, number, number, MaterialSlot, number][] = [
    [0.52, 0.32, 0.44, -1.48, 0.0, 0.04, 13.1, "sandstone", C.rockOchre],
    [0.48, 0.3, 0.42, 1.48, 0.0, 0.02, 24.6, "sandstone", C.rockBuff],
    [0.64, 0.24, 0.48, -0.74, 1.46, -0.34, 35.8, "earth", C.earthBase],
    [0.58, 0.22, 0.44, 0.68, 1.42, -0.38, 46.2, "earth", C.earthLight],
    [0.66, 0.38, 0.42, 0.0, 0.0, -0.84, 57.9, "sandstone", C.rockShadow],
  ];
  for (const [rx, ry, rz, x, y, z, seed, slot, color] of ridgeRocks) {
    const rock = createFacetedRock(rx, ry, rz, seed);
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    b.addGeometry(rock, slot, { color, flat: true, variation: 0.035, matrix: m }, true);
  }

  // 2. Centerpiece: Cave 5 Deep Open Carved Sanctuary Recess & Varaha Relief (+Z)
  // Deep shadow alcove floor, ceiling, back wall & side walls
  b.addBoxBase(1.0, 0.9, 0.08, 0, 0.32, 0.02, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(1.0, 0.06, 0.42, 0, 1.18, 0.21, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(1.0, 0.06, 0.42, 0, 0.3, 0.21, "recess", { color: C.recessInner, variation: 0 });
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.06, 0.9, 0.42, sx * 0.49, 0.32, 0.21, "recess", { color: C.recessInner, variation: 0 });
  }
  // Carved stepped frame & overhanging brow molding around Cave 5
  b.addBoxBase(1.12, 0.08, 0.16, 0, 1.18, 0.42, "carved", { color: C.sandstoneLight });
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.08, 0.88, 0.12, sx * 0.52, 0.32, 0.4, "carved", { color: C.sandstoneWarm });
  }

  // Bold Sculpted Varaha Boar Relief Silhouette Lifting Bhudevi (carved ochre sandstone inside dark recess)
  const vz = 0.13;
  // Cosmic ocean wave & Adishesha plinth at base
  b.addBoxBase(0.84, 0.08, 0.16, 0, 0.34, vz + 0.02, "carved", { color: C.sandstoneMid });
  b.addBoxBase(0.24, 0.14, 0.14, -0.18, 0.42, vz + 0.03, "carved", { color: C.sandstoneWarm });
  // Powerful lunging Varaha legs (left knee bent high on pedestal, right leg braced straight)
  b.addBoxBase(0.11, 0.26, 0.12, -0.16, 0.52, vz + 0.05, "carved", { color: C.ochreGold, rotZ: -0.26 });
  b.addBoxBase(0.11, 0.34, 0.12, 0.14, 0.42, vz + 0.04, "carved", { color: C.ochreGold, rotZ: 0.18 });
  // Heroic muscular torso, broad shoulders & sweeping vanamala garland
  b.addBoxBase(0.32, 0.3, 0.15, -0.01, 0.68, vz + 0.06, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.38, 0.06, 0.13, -0.02, 0.64, vz + 0.08, "carved", { color: C.roseLight, rotZ: -0.22 });
  // Braced right arm on hip + raised left shoulder/arm supporting Bhudevi
  b.addBoxBase(0.09, 0.22, 0.1, 0.19, 0.72, vz + 0.06, "carved", { color: C.sandstoneWarm, rotZ: -0.35 });
  b.addBoxBase(0.1, 0.24, 0.1, -0.2, 0.76, vz + 0.07, "carved", { color: C.sandstoneLight, rotZ: 0.42 });
  // Unmistakable sculpted boar head & upward-tilted snout facing left-front toward Bhudevi
  b.addBoxBase(0.17, 0.16, 0.15, -0.03, 0.96, vz + 0.07, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.18, 0.095, 0.12, -0.16, 0.99, vz + 0.1, "carved", { color: C.ochreGold, rotZ: 0.24 });
  // Tiny sculpted Bhudevi figure perched delicately on Varaha's raised tusk/shoulder
  b.addBoxBase(0.07, 0.15, 0.07, -0.28, 0.96, vz + 0.1, "carved", { color: C.stuccoLight, rotZ: -0.12 });
  b.addCylinderBase(0.034, 0.034, 0.055, 8, -0.27, 1.1, vz + 0.1, "carved", { color: C.stuccoLight, flat: false });
  // Miniature horizontal registers of worshipping rishis & devas on the flanking back walls
  for (const sx of [-1, 1] as const) {
    for (const ry of [0.54, 0.74, 0.94] as const) {
      b.addBoxBase(0.14, 0.09, 0.06, sx * 0.37, ry, vz - 0.02, "carved", { color: C.sandstoneMid });
    }
  }

  // 3. Flanking Cave 6 Entrance (left, x = -0.96) with Dvarapala Guardians & Niche
  b.addBoxBase(0.36, 0.56, 0.22, -0.96, 0.34, 0.3, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(0.56, 0.07, 0.14, -0.96, 0.9, 0.4, "carved", { color: C.sandstoneLight });
  for (const sx of [-1, 1] as const) {
    // Guardian dvarapala relief pilasters flanking Cave 6 doorway
    b.addBoxBase(0.11, 0.56, 0.12, -0.96 + sx * 0.23, 0.34, 0.4, "carved", { color: C.roseLight });
    b.addBoxBase(0.14, 0.26, 0.08, -0.96 + sx * 0.37, 0.46, 0.42, "carved", { color: C.sandstoneWarm });
    b.addBoxBase(0.08, 0.18, 0.05, -0.96 + sx * 0.37, 0.5, 0.44, "recess", { color: C.recessInner, variation: 0 });
  }

  // 4. Flanking Cave 1 Pillared Portico Entrance (right, x = +0.96)
  b.addBoxBase(0.64, 0.58, 0.24, 0.96, 0.34, 0.28, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(0.78, 0.085, 0.24, 0.96, 0.92, 0.42, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.74, 0.055, 0.2, 0.96, 1.005, 0.41, "cap", { color: C.capBase });
  for (const dx of [-0.3, -0.1, 0.1, 0.3] as const) {
    b.addBoxBase(0.085, 0.22, 0.085, 0.96 + dx, 0.34, 0.46, "carved", { color: C.sandstoneMid });
    b.addCylinderBase(0.038, 0.042, 0.26, 8, 0.96 + dx, 0.56, 0.46, "carved", {
      color: C.sandstoneBase,
      flat: true,
      rotY: Math.PI / 8,
    });
    b.addBoxBase(0.12, 0.095, 0.1, 0.96 + dx, 0.82, 0.46, "carved", { color: C.sandstoneWarm });
  }

  // 5. Quarried Bedrock Forecourt Terrace & Rock-Cut Steps (+Z)
  b.addBoxBase(2.96, 0.14, 0.54, 0, 0.0, 0.54, "sandstone", { color: C.rockOchre });
  b.addBoxBase(2.68, 0.18, 0.38, 0, 0.14, 0.44, "sandstone", { color: C.sandstoneMid });
  // Main quarried steps ascending to Cave 5 Varaha sanctuary + flanking steps for Caves 6 & 1
  addSteps(b, 0, 0.92, 3, 0.32, 0.0, 0.62, 1.02, C.sandstoneLight, C.sandstoneBase, C.rockShadow, 0.1);
  addSteps(b, -0.96, 0.48, 3, 0.32, 0.0, 0.62, 0.92, C.sandstoneBase, C.rockOchre, C.rockShadow, 0.07);
  addSteps(b, 0.96, 0.54, 3, 0.32, 0.0, 0.62, 0.94, C.sandstoneBase, C.rockOchre, C.rockShadow, 0.07);

  return b.build("udayagiri");
}

/**
 * 4. Nalanda Temple 3 (Sariputta Stupa, Bihar, 5th–7th c. CE):
 * Monumental 3-tier stepped red-brick terraced stupa-temple with grand projecting
 * axial stairway (+Z), 4 prominent stuccoed domed corner stupa towers, recessed
 * stucco niche bands, summit shrine, and 3 tiny votive brick stupas in the forecourt.
 */
export function buildNalanda(): THREE.Group {
  const b = new MiniatureBuilder();

  // 1. Grounded Brick Forecourt Paving Apron (y = 0..0.06)
  b.addBoxBase(3.14, 0.06, 3.24, 0, 0.0, 0.22, "earth", { color: C.earthBase });

  // 2. Three-Tier Stepped Red-Brick Terraced Stupa-Temple (y = 0.06..1.28)
  const tiers: readonly [number, number, number, number, number][] = [
    // [w, d, y0, h, nichesPerSide]
    [2.56, 2.48, 0.06, 0.44, 4],
    [1.92, 1.86, 0.5, 0.4, 3],
    [1.36, 1.32, 0.9, 0.36, 2],
  ];

  tiers.forEach(([w, d, y0, h, count], tIdx) => {
    const bodyColor = tIdx === 0 ? TERRACOTTA.deep : tIdx === 1 ? TERRACOTTA.base : TERRACOTTA.sun;
    b.addBoxBase(w, h - 0.055, d, 0, y0, 0, "carved", { color: bodyColor });
    b.addBoxBase(w + 0.07, 0.055, d + 0.07, 0, y0 + h - 0.055, 0, "sandstone", { color: C.stuccoLight });
    // Stucco stringcourse band halfway up each brick tier
    b.addBoxBase(w + 0.035, 0.03, d + 0.035, 0, y0 + 0.09, 0, "sandstone", { color: C.stuccoBase });

    // Recessed stuccoed Buddha-niche bands on -Z, -X, +X (and flanking +Z)
    const hw = w * 0.5;
    const hd = d * 0.5;
    const stepX = (w - 0.56) / Math.max(1, count);
    const stepZ = (d - 0.56) / Math.max(1, count);
    for (let i = 0; i < count; i++) {
      const ux = -((count - 1) * 0.5) * stepX + i * stepX;
      const uz = -((count - 1) * 0.5) * stepZ + i * stepZ;
      // Rear (-Z) niches
      b.addBoxBase(0.22, 0.21, 0.045, ux, y0 + 0.13, -hd - 0.01, "sandstone", { color: C.stuccoBase });
      b.addBoxBase(0.13, 0.16, 0.035, ux, y0 + 0.15, -hd - 0.025, "recess", { color: C.recessDeep, variation: 0 });
      // Side (-X, +X) niches
      for (const sx of [-1, 1] as const) {
        b.addBoxBase(0.045, 0.21, 0.22, sx * (hw + 0.01), y0 + 0.13, uz, "sandstone", { color: C.stuccoBase });
        b.addBoxBase(0.035, 0.16, 0.13, sx * (hw + 0.025), y0 + 0.15, uz, "recess", { color: C.recessDeep, variation: 0 });
      }
      // Front (+Z) niches clear of the grand axial staircase
      if (Math.abs(ux) > 0.44) {
        b.addBoxBase(0.2, 0.2, 0.045, ux, y0 + 0.13, hd + 0.01, "sandstone", { color: C.stuccoBase });
        b.addBoxBase(0.12, 0.15, 0.035, ux, y0 + 0.15, hd + 0.025, "recess", { color: C.recessDeep, variation: 0 });
      }
    }
  });

  // 3. Four Prominent Stuccoed Domed Corner Stupa Towers (Nalanda Temple 3 signature!)
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const cx = sx * 1.12;
      const cz = sz * 1.08;
      // Tall square red-brick & stuccoed corner tower base rising directly from ground
      b.addBoxBase(0.58, 0.46, 0.58, cx, 0.06, cz, "carved", { color: TERRACOTTA.mid });
      b.addBoxBase(0.62, 0.055, 0.62, cx, 0.52, cz, "sandstone", { color: C.stuccoLight });
      b.addBoxBase(0.52, 0.34, 0.52, cx, 0.575, cz, "sandstone", { color: C.stuccoBase });
      b.addBoxBase(0.56, 0.05, 0.56, cx, 0.915, cz, "sandstone", { color: C.stuccoLight });

      // Recessed stucco Buddha niches on the two outer faces of each corner stupa tower
      b.addBoxBase(0.2, 0.22, 0.04, cx, 0.62, cz + sz * 0.27, "recess", { color: C.recessDeep, variation: 0 });
      b.addBoxBase(0.04, 0.22, 0.2, cx + sx * 0.27, 0.62, cz, "recess", { color: C.recessDeep, variation: 0 });

      // Smoothly revolved lime-stuccoed hemispherical stupa dome + harmika + finial
      b.addLatheBase(STUPA_DOME_PROFILE, 20, cx, 0.96, cz, "sandstone", {
        color: C.stuccoLight,
        flat: false,
      });
      b.addBoxBase(0.12, 0.065, 0.12, cx, 1.32, cz, "carved", { color: TERRACOTTA.sun });
      b.addCylinderBase(0.012, 0.042, 0.095, 10, cx, 1.385, cz, "carved", { color: C.ochreGold, flat: false });
    }
  }

  // 4. Grand Projecting Axial Brick Stairway (+Z) ascending all 3 tiers
  addSteps(b, 0, 0.64, 5, 0.44, 0.06, 1.24, 1.82, C.stuccoLight, TERRACOTTA.sun, TERRACOTTA.deep, 0.11);
  addSteps(b, 0, 0.58, 4, 0.4, 0.5, 0.93, 1.28, C.stuccoLight, TERRACOTTA.sun, TERRACOTTA.mid, 0.1);
  addSteps(b, 0, 0.52, 4, 0.36, 0.9, 0.66, 0.96, C.stuccoLight, TERRACOTTA.light, TERRACOTTA.base, 0.09);

  // 5. Summit Sanctuary Shrine crowning Terrace 3 (y = 1.26..1.98)
  b.addBoxBase(0.9, 0.54, 0.88, 0, 1.26, -0.06, "carved", { color: TERRACOTTA.base });
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      b.addBoxBase(0.13, 0.54, 0.13, sx * 0.44, 1.26, -0.06 + sz * 0.43, "carved", { color: TERRACOTTA.sun });
    }
  }
  b.addBoxBase(0.32, 0.38, 0.06, 0, 1.28, 0.39, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(0.46, 0.06, 0.1, 0, 1.66, 0.41, "sandstone", { color: C.stuccoLight });
  b.addBoxBase(1.02, 0.065, 1.0, 0, 1.8, -0.06, "sandstone", { color: C.stuccoLight });
  b.addBoxBase(0.76, 0.09, 0.74, 0, 1.865, -0.06, "cap", { color: TERRACOTTA.eroded });

  // 6. Three Tiny Votive Brick Stupas Arranged in the Forecourt (+Z)
  const votives: readonly [number, number, number][] = [
    [-0.92, 1.54, 1.0],
    [0.9, 1.52, 0.92],
    [-1.24, 1.36, 0.76],
  ];
  for (const [vx, vz, sc] of votives) {
    b.addBoxBase(0.28 * sc, 0.1 * sc, 0.28 * sc, vx, 0.06, vz, "carved", { color: TERRACOTTA.base });
    b.addCylinderBase(0.1 * sc, 0.11 * sc, 0.1 * sc, 14, vx, 0.06 + 0.1 * sc, vz, "sandstone", {
      color: C.stuccoBase,
      flat: false,
    });
    b.addCylinderBase(0.025 * sc, 0.1 * sc, 0.11 * sc, 14, vx, 0.06 + 0.2 * sc, vz, "sandstone", {
      color: C.stuccoLight,
      flat: false,
    });
    b.addBoxBase(0.055 * sc, 0.04 * sc, 0.055 * sc, vx, 0.06 + 0.31 * sc, vz, "carved", { color: TERRACOTTA.sun });
  }

  return b.build("nalanda");
}

/**
 * 5. Nachna Parvati Temple (Panna, MP, late 5th c. CE):
 * Iconic early Gupta two-storey flat-roofed sandstone shrine on a broad moulded
 * plinth (adhishthana) with front steps (+Z), enclosed square lower hall with
 * carved jali lattice windows on sides/rear, projecting T-lintel doorway,
 * protruding roof waterspouts, and distinct recessed upper flat-roofed sanctuary
 * pavilion (upari-garbha).
 */
export function buildNachna(): THREE.Group {
  const b = new MiniatureBuilder();

  // 1. Broad Moulded Sandstone Plinth (Adhishthana with Nachna carved rock-frieze blocks)
  b.addBoxBase(2.68, 0.13, 2.62, 0, 0.0, 0, "sandstone", { color: C.sandstoneWeathered });
  b.addBoxBase(2.48, 0.18, 2.42, 0, 0.13, 0, "sandstone", { color: C.sandstoneMid });
  // Rustic carved rock-grotto ashlar frieze bosses around the plinth perimeter
  for (let i = -3; i <= 3; i++) {
    const u = i * 0.32;
    b.addBoxBase(0.24, 0.12, 0.07, u, 0.16, -1.23, "carved", { color: i % 2 === 0 ? C.sandstoneBase : C.sandstoneWarm });
    if (Math.abs(i) >= 2) {
      b.addBoxBase(0.24, 0.12, 0.07, u, 0.16, 1.23, "carved", { color: i % 2 === 0 ? C.sandstoneBase : C.sandstoneWarm });
    }
    b.addBoxBase(0.07, 0.12, 0.24, -1.26, 0.16, u * 0.96, "carved", { color: i % 2 === 0 ? C.sandstoneWarm : C.sandstoneBase });
    b.addBoxBase(0.07, 0.12, 0.24, 1.26, 0.16, u * 0.96, "carved", { color: i % 2 === 0 ? C.sandstoneWarm : C.sandstoneBase });
  }
  b.addBoxBase(2.62, 0.11, 2.56, 0, 0.31, 0, "sandstone", { color: C.sandstoneLight });
  // Broad front axial steps (+Z)
  addSteps(b, 0, 0.94, 4, 0.42, 0.0, 1.28, 1.76, C.sandstoneLight, C.sandstoneBase, C.roseBase, 0.12);

  // 2. Enclosed Square Lower Circumambulatory Hall (y = 0.42..1.52)
  b.addBoxBase(1.94, 1.1, 1.94, 0, 0.42, 0, "sandstone", { color: C.sandstoneBase });
  // Corner and flanking pilasters
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      b.addBoxBase(0.18, 1.1, 0.18, sx * 0.94, 0.42, sz * 0.94, "carved", { color: C.roseLight });
    }
  }
  // Carved Jali (pierced stone lattice) Windows on -X, +X, and -Z walls
  const jaliWalls: readonly Wall[] = [
    ["z", 0.97, 1],
    ["z", -0.97, -1],
    ["x", -0.97, -1],
  ];
  for (const wall of jaliWalls) {
    // Stepped carved frame & overhanging kapota drip-hood
    wallBox(b, wall, 0, 0.64, 0.08, 0.66, 0.055, 0.1, "carved", C.roseBase);
    wallBox(b, wall, 0, 1.2, 0.1, 0.72, 0.07, 0.13, "carved", C.sandstoneLight);
    for (const s of [-1, 1] as const) {
      wallBox(b, wall, s * 0.285, 0.695, 0.075, 0.09, 0.505, 0.095, "carved", C.roseLight);
    }
    // Deep recessed dark window cavity behind the stone lattice
    wallBox(b, wall, 0, 0.695, 0.025, 0.48, 0.505, 0.04, "recess", C.recessDeep, 0);
    // Fine 3x3 pierced sandstone jali lattice grid mullions
    for (const mu of [-0.11, 0.11] as const) {
      wallBox(b, wall, mu, 0.695, 0.055, 0.042, 0.505, 0.04, "carved", C.sandstoneLight);
    }
    for (const my of [0.85, 1.03] as const) {
      wallBox(b, wall, 0, my, 0.055, 0.48, 0.042, 0.04, "carved", C.sandstoneLight);
    }
  }

  // Projecting T-Lintel Gupta Doorway & Threshold Porch (+Z)
  b.addBoxBase(1.18, 1.06, 0.2, 0, 0.42, 1.04, "sandstone", { color: C.sandstoneWarm });
  // Deep dark recessed doorway & moonstone step
  b.addBoxBase(0.46, 0.74, 0.16, 0, 0.44, 1.09, "recess", { color: C.recessDeep, variation: 0 });
  b.addCylinderBase(0.28, 0.3, 0.045, 16, 0, 0.42, 1.18, "carved", { color: C.sandstoneLight, flat: false });
  // Multi-band carved jambs (sakhas) + Ganga-Yamuna guardian base pedestals
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.09, 0.76, 0.12, sx * 0.275, 0.42, 1.15, "carved", { color: C.roseBase });
    b.addBoxBase(0.08, 0.76, 0.09, sx * 0.355, 0.42, 1.14, "carved", { color: C.roseLight });
    b.addBoxBase(0.13, 0.24, 0.1, sx * 0.34, 0.42, 1.18, "carved", { color: C.sandstoneLight });
  }
  // Iconic wide overhanging T-shaped lintel & central lalatabimba boss
  b.addBoxBase(1.06, 0.1, 0.14, 0, 1.18, 1.16, "carved", { color: C.roseLight });
  b.addBoxBase(1.14, 0.06, 0.17, 0, 1.28, 1.175, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.14, 0.11, 0.16, 0, 1.175, 1.18, "carved", { color: C.ochreGold });
  // Porch roof hood slab
  b.addBoxBase(1.36, 0.08, 0.32, 0, 1.38, 1.12, "sandstone", { color: C.sandstoneLight });
  b.addBoxBase(1.26, 0.05, 0.26, 0, 1.46, 1.11, "cap", { color: C.capBase });

  // 3. Flat Sandstone Roof Slab Cornice & Prominent Protruding Roof Waterspouts (Pranala)
  b.addBoxBase(2.02, 0.06, 2.02, 0, 1.52, 0, "sandstone", { color: C.sandstoneWeathered });
  b.addBoxBase(2.26, 0.095, 2.26, 0, 1.58, 0, "sandstone", { color: C.sandstoneLight });
  b.addBoxBase(2.14, 0.06, 2.14, 0, 1.675, 0, "cap", { color: C.capBase });

  // Six bold protruding stone waterspouts along sides (-X, +X) & rear (-Z)
  for (const side of [-1, 1] as const) {
    for (const wz of [-0.62, 0.0, 0.62] as const) {
      b.addBoxBase(0.32, 0.08, 0.12, side * 1.2, 1.59, wz, "carved", { color: C.sandstoneMid });
      b.addBoxBase(0.33, 0.035, 0.065, side * 1.205, 1.65, wz, "recess", { color: C.recessInner, variation: 0 });
    }
  }
  for (const wx of [-0.52, 0.52] as const) {
    b.addBoxBase(0.12, 0.08, 0.3, wx, 1.59, -1.19, "carved", { color: C.sandstoneMid });
    b.addBoxBase(0.065, 0.035, 0.31, wx, 1.65, -1.195, "recess", { color: C.recessInner, variation: 0 });
  }

  // 4. Distinct Recessed Upper Flat-Roofed Sanctuary Pavilion (Upari-Garbha, y = 1.735..2.42)
  b.addBoxBase(1.28, 0.075, 1.28, 0, 1.735, 0, "sandstone", { color: C.sandstoneMid });
  b.addBoxBase(1.16, 0.5, 1.16, 0, 1.81, 0, "sandstone", { color: C.sandstoneBase });
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      b.addBoxBase(0.15, 0.5, 0.15, sx * 0.56, 1.81, sz * 0.56, "carved", { color: C.roseLight });
    }
  }
  // Upper front doorway (+Z) with miniature T-lintel & dark opening
  b.addBoxBase(0.32, 0.34, 0.06, 0, 1.83, 0.59, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(0.54, 0.06, 0.1, 0, 2.17, 0.61, "carved", { color: C.sandstoneLight });
  // Side & rear miniature upper niches
  for (const wall of [
    ["z", 0.58, 1],
    ["z", -0.58, -1],
    ["x", -0.58, -1],
  ] as const) {
    wallBox(b, wall, 0, 1.9, 0.04, 0.24, 0.22, 0.05, "recess", C.recessDeep, 0);
    wallBox(b, wall, 0, 2.12, 0.055, 0.32, 0.05, 0.08, "carved", C.sandstoneLight);
  }
  // Flat upper pavilion slab roof & weathered stone coping
  b.addBoxBase(1.42, 0.08, 1.42, 0, 2.31, 0, "sandstone", { color: C.sandstoneLight });
  b.addBoxBase(1.3, 0.06, 1.3, 0, 2.39, 0, "cap", { color: C.capDark });

  return b.build("nachna");
}

/**
 * 6. Eran Gupta Precinct (Sagar, MP, c. 484–510 CE):
 * Tall monolithic Chunar-sandstone Garudadhvaja pillar of Buddhagupta (stepped
 * square base, square-to-octagonal shaft, lotus-bell capital, double-sided
 * crowning abacus) standing beside the monolithic sculpted Varaha boar shrine
 * on a raised stone platform and pillared Vishnu mandapa ruins.
 */
export function buildEran(): THREE.Group {
  const b = new MiniatureBuilder();
  const octRot = Math.PI / 8;

  // 1. Grounded Sandstone Precinct Terrace unifying the 3 Eran monuments at y = 0
  b.addBoxBase(2.86, 0.075, 1.96, 0, 0.0, 0, "earth", { color: C.earthBase });
  b.addBoxBase(2.72, 0.04, 1.82, 0, 0.075, 0, "sandstone", { color: C.sandstoneWeathered });

  // 2. Left: Monolithic Garudadhvaja Pillar of Buddhagupta (x = -0.94, z = 0.22, y = 0.115..2.72)
  const px = -0.94;
  const pz = 0.22;
  b.addBoxBase(0.68, 0.1, 0.68, px, 0.115, pz, "sandstone", { color: C.sandstoneMid });
  b.addBoxBase(0.54, 0.09, 0.54, px, 0.215, pz, "sandstone", { color: C.sandstoneBase });
  b.addBoxBase(0.42, 0.08, 0.42, px, 0.305, pz, "sandstone", { color: C.sandstoneLight });
  // Square lower shaft with Buddhagupta Brahmi inscription tablet facing +Z
  b.addBoxBase(0.28, 0.72, 0.28, px, 0.385, pz, "carved", { color: CHUNAR.polishBase });
  b.addBoxBase(0.18, 0.34, 0.03, px, 0.54, pz + 0.145, "recess", { color: C.recessInner, variation: 0 });
  for (let i = 0; i < 4; i++) {
    b.addBoxBase(0.14, 0.018, 0.015, px, 0.58 + i * 0.065, pz + 0.158, "carved", { color: CHUNAR.polishLight });
  }
  // Chamfered transition to octagonal Chunar-sandstone upper shaft
  b.addCylinderBase(0.125, 0.155, 0.1, 8, px, 1.105, pz, "carved", {
    color: CHUNAR.polishLight,
    flat: true,
    rotY: octRot,
  });
  b.addCylinderBase(0.105, 0.125, 0.78, 8, px, 1.205, pz, "carved", {
    color: CHUNAR.polishBase,
    flat: true,
    rotY: octRot,
  });
  // Inverted fluted lotus-bell capital
  const bellProfile: readonly [number, number][] = [
    [0.105, 0.0],
    [0.145, 0.04],
    [0.185, 0.12],
    [0.17, 0.185],
    [0.13, 0.22],
  ];
  b.addLatheBase(bellProfile, 14, px, 1.98, pz, "carved", { color: CHUNAR.polishLight, flat: false });
  // Stepped square lion-abacus & iconic double-sided crowning Garuda-chakra finial
  b.addBoxBase(0.36, 0.06, 0.36, px, 2.2, pz, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.42, 0.08, 0.42, px, 2.26, pz, "carved", { color: C.sandstoneWarm });
  // Double-sided crowning Garuda-chakra sculptural slab & radiant solar wheel
  b.addBoxBase(0.24, 0.24, 0.1, px, 2.34, pz, "carved", { color: CHUNAR.polishLight });
  b.addBoxBase(0.18, 0.2, 0.16, px, 2.35, pz, "carved", { color: C.roseLight });
  const chakraGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.055, 16);
  const chakraMat = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(px, 2.57, pz);
  b.addGeometry(chakraGeo, "carved", { color: C.ochreGold, flat: false, matrix: chakraMat }, true);

  // 3. Center: Monolithic Sculpted Varaha Boar Shrine on Raised Stone Platform (x = 0.02, z = 0.14)
  const vx = 0.02;
  const vz = 0.14;
  b.addBoxBase(1.02, 0.14, 1.18, vx, 0.115, vz, "sandstone", { color: C.sandstoneMid });
  b.addBoxBase(0.94, 0.14, 1.1, vx, 0.255, vz, "sandstone", { color: C.sandstoneLight });
  addSteps(b, vx, 0.46, 3, 0.28, 0.115, vz + 0.56, vz + 0.84, C.sandstoneLight, C.sandstoneBase, C.roseBase, 0.07);
  // Broken corner shrine pillar stubs framing the monolithic Varaha platform
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      b.addBoxBase(0.11, sz > 0 ? 0.28 : 0.42, 0.11, vx + sx * 0.41, 0.395, vz + sz * 0.48, "carved", {
        color: C.sandstoneWarm,
      });
    }
  }
  // Colossal Monolithic Zoomorphic Varaha Boar (facing +Z, grounded on platform y = 0.395)
  const by = 0.395;
  // Four sturdy planted columnar legs + carved central support block
  for (const lx of [-0.14, 0.14] as const) {
    for (const lz of [-0.22, 0.18] as const) {
      b.addBoxBase(0.11, 0.26, 0.12, vx + lx, by, vz + lz, "carved", { color: C.roseBase });
    }
  }
  b.addBoxBase(0.16, 0.2, 0.28, vx, by, vz - 0.02, "sandstone", { color: C.sandstoneMid });
  // Massive barrel boar torso with carved rishi-register horizontal bands
  b.addBoxBase(0.42, 0.38, 0.66, vx, by + 0.24, vz - 0.02, "carved", { color: C.roseLight });
  b.addBoxBase(0.45, 0.045, 0.64, vx, by + 0.34, vz - 0.02, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.45, 0.045, 0.64, vx, by + 0.46, vz - 0.02, "carved", { color: C.sandstoneLight });
  // Broad bristled dorsal ridge & massive shoulders
  b.addBoxBase(0.28, 0.12, 0.52, vx, by + 0.61, vz + 0.02, "carved", { color: C.sandstoneWarm });
  // Heavy thick boar neck, sculpted head & long upward-tilted snout facing +Z
  b.addBoxBase(0.32, 0.3, 0.22, vx, by + 0.34, vz + 0.34, "carved", { color: C.roseLight });
  b.addBoxBase(0.22, 0.2, 0.28, vx, by + 0.38, vz + 0.51, "carved", { color: C.sandstoneLight, rotX: -0.14 });
  b.addBoxBase(0.15, 0.12, 0.16, vx, by + 0.41, vz + 0.66, "carved", { color: C.ochreGold, rotX: -0.22 });
  // Sculpted boar ears, curved tusks & tiny Bhudevi figure clinging to the right tusk
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.06, 0.11, 0.06, vx + sx * 0.13, by + 0.58, vz + 0.38, "carved", { color: C.roseBase });
    b.addBoxBase(0.032, 0.09, 0.035, vx + sx * 0.09, by + 0.46, vz + 0.68, "carved", {
      color: C.stuccoLight,
      rotX: -0.45,
    });
  }
  b.addBoxBase(0.065, 0.14, 0.06, vx + 0.11, by + 0.44, vz + 0.66, "carved", { color: C.stuccoLight });

  // 4. Right: Pillared Vishnu Mandapa Ruins (x = 0.96, z = -0.14)
  const mx = 0.96;
  const mz = -0.14;
  b.addBoxBase(0.84, 0.26, 1.12, mx, 0.115, mz, "sandstone", { color: C.sandstoneMid });
  b.addBoxBase(0.88, 0.06, 1.16, mx, 0.375, mz, "sandstone", { color: C.sandstoneLight });
  addSteps(b, mx, 0.42, 3, 0.32, 0.115, mz + 0.56, mz + 0.82, C.sandstoneLight, C.sandstoneBase, C.sandstoneMid, 0.06);
  // Ruined rear sanctuary cella walls with dark doorway & weathered broken top
  b.addBoxBase(0.72, 0.78, 0.46, mx, 0.435, mz - 0.26, "sandstone", { color: C.roseBase });
  b.addBoxBase(0.28, 0.52, 0.08, mx, 0.435, mz - 0.02, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(0.46, 0.07, 0.1, mx, 0.955, mz - 0.01, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.44, 0.14, 0.38, mx - 0.12, 1.215, mz - 0.28, "cap", { color: C.capBase });
  b.addBoxBase(0.28, 0.1, 0.32, mx + 0.18, 1.215, mz - 0.24, "cap", { color: C.capLight });
  // Four standing fluted Gupta mandapa columns + surviving front stone architrave lintel
  for (const sx of [-1, 1] as const) {
    for (const dz of [0.16, 0.44] as const) {
      b.addBoxBase(0.11, 0.2, 0.11, mx + sx * 0.28, 0.435, mz + dz, "carved", { color: C.sandstoneMid });
      b.addCylinderBase(0.048, 0.054, 0.46, 8, mx + sx * 0.28, 0.635, mz + dz, "carved", {
        color: C.sandstoneLight,
        flat: true,
        rotY: octRot,
      });
      b.addBoxBase(0.15, 0.09, 0.14, mx + sx * 0.28, 1.095, mz + dz, "carved", { color: C.sandstoneWarm });
    }
    // Longitudinal beam connecting front and rear columns
    b.addBoxBase(0.12, 0.09, 0.66, mx + sx * 0.28, 1.185, mz + 0.22, "carved", { color: C.sandstoneBase });
  }
  b.addBoxBase(0.74, 0.095, 0.16, mx, 1.185, mz + 0.44, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.76, 0.06, 0.56, mx, 1.275, mz + 0.24, "cap", { color: C.capLight });

  return b.build("eran");
}

/**
 * 7. Allahabad Pillar (Prayaga Prashasti of Samudragupta):
 * Tall slender smoothly tapering polished buff Chunar sandstone Ashokan-Gupta column
 * resting on a stepped square sandstone fort bastion plinth (+Z approach steps),
 * subtle incised Gupta Brahmi epigraphic bands on the mid-shaft, flared fluted
 * inverted-lotus bell capital, circular rope-moulded abacus, and low weathered
 * stone coping wall behind.
 */
export function buildAllahabadPillar(): THREE.Group {
  const b = new MiniatureBuilder();
  const colZ = 0.12;

  // 1. Stepped Square Sandstone Fort Bastion Plinth & Approach Steps (+Z)
  b.addBoxBase(1.52, 0.18, 1.48, 0, 0.0, colZ, "sandstone", { color: C.sandstoneWeathered });
  b.addBoxBase(1.58, 0.055, 1.54, 0, 0.18, colZ, "sandstone", { color: C.sandstoneBase });
  b.addBoxBase(1.24, 0.16, 1.22, 0, 0.235, colZ, "sandstone", { color: C.sandstoneLight });
  b.addBoxBase(1.3, 0.05, 1.28, 0, 0.395, colZ, "sandstone", { color: CHUNAR.polishBase });
  // Circular / octagonal sandstone column collar pad
  b.addCylinderBase(0.32, 0.36, 0.075, 24, 0, 0.445, colZ, "carved", { color: CHUNAR.polishLight, flat: false });
  // Front bastion approach steps (+Z)
  addSteps(b, 0, 0.62, 4, 0.44, 0.0, colZ + 0.72, colZ + 1.12, C.sandstoneLight, C.sandstoneBase, C.sandstoneMid, 0.1);

  // 2. Low Weathered Stone Fort Coping Wall Behind (-Z)
  const wallZ = -0.82;
  b.addBoxBase(1.88, 0.48, 0.28, 0, 0.0, wallZ, "sandstone", { color: C.sandstoneMid });
  b.addBoxBase(1.94, 0.075, 0.34, 0, 0.48, wallZ, "cap", { color: C.capBase });
  // Flanking low bastion wing returns & weathered ashlar blocks
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.28, 0.56, 0.56, sx * 0.86, 0.0, wallZ + 0.18, "sandstone", { color: C.sandstoneWeathered });
    b.addBoxBase(0.32, 0.075, 0.6, sx * 0.86, 0.56, wallZ + 0.18, "cap", { color: C.capDark });
  }
  b.addBoxBase(0.56, 0.11, 0.24, -0.34, 0.555, wallZ, "cap", { color: C.capLight });
  b.addBoxBase(0.48, 0.09, 0.24, 0.36, 0.555, wallZ, "cap", { color: C.capBase });

  // 3. Tall Slender Smoothly Tapering Polished Buff Chunar Sandstone Column (y = 0.52..2.94)
  const shaftPts: [number, number][] = [[0.156, 0.0]];
  for (let i = 1; i <= 18; i++) {
    const t = i / 18;
    const r = 0.152 - 0.054 * t;
    shaftPts.push([r, 2.42 * t]);
  }
  b.addLatheBase(shaftPts, 28, 0, 0.52, colZ, "carved", {
    color: CHUNAR.polishLight,
    flat: false,
    grain: 0.012,
    heightTint: (y) => {
      // Subtle Prayaga Prashasti & Ashokan epigraphic bands on mid-shaft
      if ((y > 1.02 && y < 1.46) || (y > 1.56 && y < 1.88)) {
        return Math.floor(y * 28) % 2 === 0 ? CHUNAR.inscribed : CHUNAR.polishMid;
      }
      return y < 1.02 ? CHUNAR.polishBase : CHUNAR.polishLight;
    },
  });

  // Subtle incised Gupta Brahmi epigraphic register lines on the +Z front face
  for (let i = 0; i < 6; i++) {
    const ly = 1.06 + i * 0.068;
    const t = (ly - 0.52) / 2.42;
    const rAtY = 0.152 - 0.054 * t;
    b.addBoxBase(0.11, 0.014, 0.014, 0, ly, colZ + rAtY - 0.002, "recess", {
      color: C.recessInner,
      variation: 0,
    });
  }

  // 4. Flared Fluted Inverted-Lotus Bell Capital & Circular Rope-Moulded Abacus (y = 2.94..3.42)
  // Astragal twisted-rope collar
  b.addCylinderBase(0.122, 0.118, 0.042, 24, 0, 2.935, colZ, "carved", { color: CHUNAR.polishMid, flat: false });
  // Smoothly flared Ashokan-Gupta inverted-lotus bell
  const lotusBell: readonly [number, number][] = [
    [0.104, 0.0],
    [0.135, 0.045],
    [0.172, 0.12],
    [0.198, 0.2],
    [0.184, 0.255],
    [0.148, 0.285],
  ];
  b.addLatheBase(lotusBell, 24, 0, 2.97, colZ, "carved", { color: CHUNAR.polishLight, flat: false });
  // 16 radial fluted lotus-petal ribs circling the bell
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rx = Math.sin(a) * 0.175;
    const rz = colZ + Math.cos(a) * 0.175;
    b.addBoxBase(0.022, 0.155, 0.026, rx, 3.045, rz, "carved", {
      color: i % 2 === 0 ? CHUNAR.polishMid : C.sandstoneWarm,
      rotY: a,
    });
  }
  // Circular rope-moulded necking & carved circular drum abacus
  b.addCylinderBase(0.166, 0.162, 0.036, 24, 0, 3.25, colZ, "carved", { color: C.sandstoneWarm, flat: false });
  b.addCylinderBase(0.205, 0.2, 0.11, 24, 0, 3.285, colZ, "carved", { color: CHUNAR.polishLight, flat: false });
  b.addCylinderBase(0.214, 0.214, 0.025, 24, 0, 3.385, colZ, "sandstone", { color: C.sandstoneBase, flat: false });
  // Weathered flat stone cap socket
  b.addCylinderBase(0.11, 0.13, 0.024, 16, 0, 3.405, colZ, "cap", { color: C.capLight, flat: false });

  return b.build("allahabad_pillar");
}
