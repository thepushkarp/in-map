import * as THREE from "three";
import { hashSigned, MiniatureBuilder } from "./builder";
import { MINIATURE_COLORS as C, type MaterialSlot } from "./materials";

const BRICKS = [C.roseBase, C.roseDeep, C.roseLight, C.sandstoneWarm] as const;

interface SculptOpts {
  detail?: number;
  amp?: number;
  flatFloor?: number;
  skewZ?: number;
  rotZ?: number;
  grain?: number;
  heightTint?: (y: number, x: number, z: number) => number;
}

type BoxExtra = { rotY?: number; rotZ?: number; variation?: number; groundAo?: number; reliefShade?: number };

const box = (
  b: MiniatureBuilder, w: number, h: number, d: number,
  x: number, y: number, z: number, slot: MaterialSlot, color: number, extra?: BoxExtra,
): void => b.addBoxBase(w, h, d, x, y, z, slot, { color, ...extra });

function addHorizCyl(
  b: MiniatureBuilder, r: number, len: number, segs: number,
  x: number, y: number, z: number, slot: MaterialSlot, color: number, variation?: number,
): void {
  const geo = new THREE.CylinderGeometry(r, r, len, segs);
  const matrix = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, z);
  b.addGeometry(geo, slot, { color, flat: false, variation, matrix }, true);
}

/** Adds a watertight faceted organic rock or earthen mass flattened cleanly at y = 0. */
function addMass(
  b: MiniatureBuilder, rx: number, ry: number, rz: number,
  x: number, y: number, z: number, slot: MaterialSlot, color: number, seed: number, opts: SculptOpts = {},
): void {
  const { detail = 1, amp = 0.14, flatFloor = 0.52, skewZ = 0, rotZ, grain, heightTint } = opts;
  const base = new THREE.IcosahedronGeometry(1, detail);
  const geo = base.index ? base.toNonIndexed() : base;
  if (geo !== base) {
    base.dispose();
  }
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const s = seed + Math.round(vx * 100) * 1.13 + Math.round(vy * 100) * 2.71 + Math.round(vz * 100) * 3.89;
    const n = 1 + hashSigned(s) * amp;
    const ny = Math.max(0, (vy + flatFloor) / (1 + flatFloor));
    pos.setXYZ(i, vx * rx * n, ny * ry * (0.92 + n * 0.08), vz * rz * n + ny * ny * skewZ);
  }
  geo.computeVertexNormals();
  const matrix = new THREE.Matrix4();
  if (rotZ) matrix.makeRotationZ(rotZ);
  matrix.setPosition(x, y, z);
  b.addGeometry(geo, slot, { color, flat: true, variation: 0.035, grain, heightTint, matrix }, true);
}

/** Coursed fired-brick wall run; `taperEnd` (-1|1) steps upper courses back for a ruined break. */
function addBrickRun(
  b: MiniatureBuilder, axis: "x" | "z", cx: number, cz: number, length: number,
  thickness: number, yBase: number, height: number, courses: number, seed: number, taperEnd: -1 | 0 | 1 = 0,
): void {
  const ch = height / courses;
  for (let row = 0; row < courses; row++) {
    const t = courses > 1 ? row / (courses - 1) : 0;
    const shrink = taperEnd === 0 ? 0 : length * 0.42 * t * t;
    const len = Math.max(0.16, length - shrink);
    const shift = -taperEnd * shrink * 0.5;
    const thk = thickness + (row % 2 === 0 ? 0.008 : -0.006);
    const col = BRICKS[Math.abs(Math.floor((hashSigned(seed + row * 11.7) * 0.5 + 0.5) * BRICKS.length)) % BRICKS.length];
    box(
      b, axis === "x" ? len : thk, ch - 0.006, axis === "z" ? len : thk,
      cx + (axis === "x" ? shift : 0), yBase + row * ch, cz + (axis === "z" ? shift : 0),
      "carved", col, { variation: 0.04 },
    );
  }
}

const moundEarthTint = (y: number, x: number, z: number): number =>
  y + Math.sin(x * 2.4 - z * 1.9) * 0.06 > 0.46 ? C.earthLight : C.earthBase;

function shelterStrataTint(y: number, x: number, z: number): number {
  const h = y + x * 0.06 + Math.sin(z * 2.1) * 0.04;
  if (h < 0.28) return C.rockShadow;
  if (h < 0.56) return C.rockOchre;
  if (h < 0.78) return C.roseDeep;
  return h < 1.04 ? C.rockBuff : C.rockSunlit;
}

/** Earthen olive grassy mound with an excavated front-right cutaway exposing Gupta brick corner walls. */
export function buildMound(): THREE.Group {
  const b = new MiniatureBuilder();
  // Rolling olive-ochre earthen mound massing (left/rear heavy; open cutaway at +X,+Z)
  addMass(b, 1.04, 0.98, 0.94, -0.2, 0, -0.16, "earth", C.earthBase, 17.3, { detail: 2, amp: 0.11, heightTint: moundEarthTint });
  addMass(b, 0.58, 0.54, 0.54, -0.62, 0, 0.36, "earth", C.earthBase, 31.7, { amp: 0.12, heightTint: moundEarthTint });
  addMass(b, 0.62, 0.64, 0.56, 0.4, 0, -0.48, "earth", C.earthBase, 47.1, { amp: 0.12, heightTint: moundEarthTint });
  addMass(b, 0.54, 0.42, 0.48, -0.58, 0, -0.58, "earth", C.earthBase, 61.9);

  // Excavated trench sandstone footing & dark corner cut shadow
  box(b, 0.96, 0.08, 0.86, 0.54, 0, 0.5, "sandstone", C.sandstoneWeathered);
  box(b, 0.84, 0.035, 0.74, 0.58, 0.075, 0.54, "recess", C.recessInner, { variation: 0 });
  box(b, 0.38, 0.24, 0.34, 0.58, 0.08, 0.56, "recess", C.recessDeep, { variation: 0 });

  // Exposed L-shaped Gupta fired-brick corner stepping down from the earthen cut + rear-left stub
  addBrickRun(b, "x", 0.46, 0.74, 0.78, 0.18, 0.08, 0.54, 5, 103, 1);
  addBrickRun(b, "z", 0.82, 0.34, 0.86, 0.18, 0.08, 0.56, 5, 137, 1);
  box(b, 0.22, 0.34, 0.22, 0.82, 0.08, 0.74, "carved", C.roseLight);
  box(b, 0.28, 0.38, 0.14, 0.38, 0.08, 0.44, "carved", C.roseDeep);
  addBrickRun(b, "z", -0.86, -0.26, 0.46, 0.14, 0, 0.3, 3, 179, -1);

  // Tumbled brick rubble & summit weathered stone fragments
  for (const [w, h, d, x, z, rotY] of [
    [0.16, 0.09, 0.12, 0.96, 0.86, 0.35],
    [0.13, 0.08, 0.11, 0.62, 0.9, -0.4],
    [0.14, 0.08, 0.12, 1.0, 0.52, 0.2],
  ] as const) {
    box(b, w, h, d, x, 0.08, z, "carved", C.roseBase, { rotY });
  }
  box(b, 0.32, 0.1, 0.22, -0.2, 0.9, -0.16, "cap", C.capLight, { rotY: 0.28 });
  box(b, 0.24, 0.055, 0.2, 0.82, 0.42, 0.74, "cap", C.capBase);

  return b.build("mound");
}

/** Rectilinear excavated Gupta brick floor plan with sanctum, side cells, pillar bases & +Z steps. */
export function buildFoundations(): THREE.Group {
  const b = new MiniatureBuilder();
  // Excavated earth site pad & subtle perimeter spoil berms
  box(b, 2.38, 0.07, 2.24, 0, 0, 0.02, "earth", C.earthBase);
  addMass(b, 0.72, 0.16, 0.32, -0.46, 0, -1.04, "earth", C.earthLight, 23.4);
  addMass(b, 0.34, 0.15, 0.68, -1.12, 0, -0.22, "earth", C.earthBase, 39.8);
  addMass(b, 0.58, 0.13, 0.28, 0.56, 0, -1.02, "earth", C.earthBase, 53.2);

  // Paved central courtyard, 4 stone pillar plinths & projecting +Z threshold steps
  box(b, 0.84, 0.04, 0.78, 0, 0.07, 0.36, "sandstone", C.sandstoneMid);
  for (const sx of [-1, 1] as const) {
    for (const sz of [0.16, 0.56] as const) {
      box(b, 0.14, 0.14, 0.14, sx * 0.25, 0.11, sz, "sandstone", C.sandstoneLight);
    }
  }
  box(b, 0.76, 0.09, 0.24, 0, 0, 1.04, "sandstone", C.sandstoneBase);
  box(b, 0.66, 0.08, 0.18, 0, 0.08, 0.9, "sandstone", C.sandstoneLight);

  // Dark shadowed excavated chamber interiors for crisp aerial plan contrast
  box(b, 0.7, 0.035, 0.72, 0, 0.07, -0.45, "recess", C.recessDeep, { variation: 0 });
  for (const sx of [-1, 1] as const) {
    box(b, 0.4, 0.032, 0.7, sx * 0.69, 0.07, -0.45, "recess", C.recessInner, { variation: 0 });
    box(b, 0.4, 0.032, 0.68, sx * 0.69, 0.07, 0.37, "recess", C.recessInner, { variation: 0 });
  }

  // Rectilinear brick perimeter, sanctum core & transverse cell partition walls
  addBrickRun(b, "x", 0, -0.88, 2.06, 0.16, 0.07, 0.46, 4, 211);
  addBrickRun(b, "z", -0.96, -0.05, 1.82, 0.16, 0.07, 0.42, 4, 223);
  addBrickRun(b, "z", 0.96, -0.05, 1.82, 0.16, 0.07, 0.38, 4, 239, 1);
  addBrickRun(b, "x", -0.66, 0.78, 0.74, 0.16, 0.07, 0.34, 3, 251);
  addBrickRun(b, "x", 0.66, 0.78, 0.74, 0.16, 0.07, 0.32, 3, 263, 1);
  addBrickRun(b, "z", -0.42, -0.45, 0.88, 0.15, 0.07, 0.52, 4, 277);
  addBrickRun(b, "z", 0.42, -0.45, 0.88, 0.15, 0.07, 0.5, 4, 289);
  for (const sx of [-1, 1] as const) {
    addBrickRun(b, "x", sx * 0.31, -0.03, 0.24, 0.14, 0.07, 0.44, 3, 307 + sx * 5);
    addBrickRun(b, "x", sx * 0.69, -0.03, 0.54, 0.14, 0.07, 0.35, 3, 319 + sx * 7);
    box(b, 0.18, 0.38, 0.2, sx * 0.34, 0.07, 0.84, "carved", C.roseLight);
  }
  box(b, 0.22, 0.045, 0.22, -0.42, 0.585, -0.88, "cap", C.capLight);
  box(b, 0.22, 0.045, 0.22, 0.42, 0.565, -0.88, "cap", C.capBase);
  box(b, 0.56, 0.04, 0.16, 0, 0.15, 0.82, "cap", C.capLight);

  return b.build("foundations");
}

function addFortBastion(b: MiniatureBuilder, x: number, z: number, h: number, intact: boolean): void {
  b.addCylinderBase(0.28, 0.34, h * 0.58, 12, x, 0.12, z, "sandstone", { color: C.sandstoneBase, flat: true });
  b.addCylinderBase(0.26, 0.28, h * 0.42, 12, x, 0.12 + h * 0.58, z, "sandstone", { color: C.sandstoneLight, flat: true });
  b.addCylinderBase(0.295, 0.295, 0.055, 12, x, 0.12 + h * 0.55, z, "carved", { color: C.roseBase, flat: true });
  b.addCylinderBase(0.21, 0.21, 0.04, 12, x, 0.1 + h, z, "recess", { color: C.recessInner, flat: true, variation: 0 });
  for (let i = 0; i < (intact ? 5 : 2); i++) {
    const a = (i / 5) * Math.PI * 2 + 0.35;
    const mx = x + Math.sin(a) * 0.21;
    const mz = z + Math.cos(a) * 0.21;
    box(b, 0.11, 0.12, 0.08, mx, 0.12 + h, mz, "sandstone", C.sandstoneLight, { rotY: a });
    box(b, 0.12, 0.032, 0.09, mx, 0.24 + h, mz, "cap", C.capBase, { rotY: a });
  }
}

/** Fort / citadel: battered earthen glacis, four drum bastions, fortified +Z gate, and broken +X rampart. */
export function buildFort(): THREE.Group {
  const b = new MiniatureBuilder();
  box(b, 2.36, 0.13, 2.06, 0, 0, 0, "earth", C.earthBase);
  box(b, 2.16, 0.1, 1.88, 0, 0.13, 0, "earth", C.earthLight);
  box(b, 1.74, 0.08, 1.48, 0, 0.2, 0, "sandstone", C.sandstoneWeathered);
  box(b, 0.58, 0.26, 0.16, -0.24, 0.28, -0.2, "sandstone", C.sandstoneMid);

  // Four corner drum bastions (rear-left tallest keep; rear-right partially ruined)
  addFortBastion(b, -0.88, 0.72, 0.84, true);
  addFortBastion(b, 0.88, 0.72, 0.78, true);
  addFortBastion(b, -0.88, -0.74, 0.94, true);
  addFortBastion(b, 0.88, -0.74, 0.56, false);

  // Intact left (-X) and rear (-Z) curtain ramparts with terracotta belt & battlements
  box(b, 0.26, 0.7, 1.38, -0.88, 0.16, -0.01, "sandstone", C.sandstoneBase);
  box(b, 0.29, 0.055, 1.38, -0.88, 0.56, -0.01, "carved", C.roseBase);
  box(b, 1.54, 0.72, 0.26, 0, 0.16, -0.74, "sandstone", C.sandstoneMid);
  box(b, 1.54, 0.055, 0.29, 0, 0.57, -0.74, "carved", C.roseBase);
  for (const mz of [-0.36, -0.12, 0.12, 0.36] as const) {
    box(b, 0.1, 0.12, 0.13, -0.96, 0.86, mz, "sandstone", C.sandstoneLight);
    box(b, 0.11, 0.032, 0.14, -0.96, 0.98, mz, "cap", C.capBase);
  }
  for (const mx of [-0.46, -0.2, 0.06, 0.32] as const) {
    box(b, 0.14, 0.12, 0.1, mx, 0.88, -0.82, "sandstone", C.sandstoneLight);
    box(b, 0.15, 0.032, 0.11, mx, 1.0, -0.82, "cap", C.capLight);
  }

  // Front (+Z) curtain split around a projecting fortified gatehouse & recessed portal
  for (const sx of [-1, 1] as const) {
    box(b, 0.42, 0.72, 0.26, sx * 0.5, 0.16, 0.72, "sandstone", C.sandstoneBase);
    box(b, 0.42, 0.055, 0.29, sx * 0.5, 0.56, 0.72, "carved", C.roseBase);
    box(b, 0.14, 0.11, 0.1, sx * 0.52, 0.88, 0.8, "sandstone", C.sandstoneLight);
    box(b, 0.22, 0.86, 0.36, sx * 0.26, 0.16, 0.78, "carved", C.roseLight);
    box(b, 0.25, 0.05, 0.39, sx * 0.26, 1.02, 0.78, "cap", C.capLight);
  }
  box(b, 0.56, 0.26, 0.32, 0, 0.72, 0.76, "sandstone", C.sandstoneLight);
  box(b, 0.58, 0.045, 0.34, 0, 0.98, 0.76, "cap", C.capBase);
  box(b, 0.32, 0.56, 0.4, 0, 0.16, 0.76, "recess", C.recessDeep, { variation: 0 });
  box(b, 0.46, 0.16, 0.28, 0, 0, 1.0, "sandstone", C.sandstoneMid);

  // Breached right (+X) rampart stepping down into a jagged gap + tumbled rubble
  addBrickRun(b, "z", 0.88, 0.34, 0.56, 0.24, 0.16, 0.58, 4, 401, -1);
  addBrickRun(b, "z", 0.88, -0.38, 0.52, 0.24, 0.16, 0.46, 4, 419, 1);
  box(b, 0.24, 0.16, 0.34, 0.88, 0.16, -0.02, "sandstone", C.sandstoneWeathered);
  for (const [x, y, z, s, rotY] of [
    [1.04, 0.12, 0.04, 0.16, 0.4],
    [1.12, 0, -0.1, 0.18, -0.35],
    [0.98, 0.12, -0.16, 0.14, 0.7],
    [1.14, 0, 0.16, 0.15, 0.15],
  ] as const) {
    box(b, s, s * 0.65, s * 0.85, x, y, z, "sandstone", C.sandstoneMid, { rotY });
  }

  return b.build("fort");
}

/** Early Gupta sandstone ornate torana / doorway with shakha jambs, pierced double lintels & chaitya crest. */
export function buildGateway(): THREE.Group {
  const b = new MiniatureBuilder();
  box(b, 1.84, 0.12, 0.94, 0, 0, 0, "sandstone", C.sandstoneMid);
  box(b, 1.62, 0.1, 0.78, 0, 0.12, 0, "sandstone", C.sandstoneBase);
  box(b, 0.96, 0.11, 0.26, 0, 0, 0.52, "sandstone", C.sandstoneLight);
  box(b, 0.84, 0.1, 0.18, 0, 0, -0.48, "sandstone", C.sandstoneMid);
  b.addCylinderBase(0.28, 0.3, 0.04, 14, 0, 0.22, 0.34, "sandstone", { color: C.sandstoneLight, flat: false });

  // Twin sculpted jamb piers (double-sided front/back relief) & diagonal torana struts
  for (const sx of [-1, 1] as const) {
    const px = sx * 0.5;
    box(b, 0.36, 0.16, 0.38, px, 0.22, 0, "sandstone", C.sandstoneBase);
    box(b, 0.32, 0.08, 0.34, px, 0.38, 0, "carved", C.roseLight);
    box(b, 0.26, 0.84, 0.28, px, 0.46, 0, "sandstone", C.sandstoneBase);
    box(b, 0.08, 0.92, 0.24, px - sx * 0.13, 0.46, 0, "carved", C.roseBase);
    box(b, 0.18, 0.82, 0.33, px, 0.46, 0, "carved", C.roseLight);
    for (const sz of [-1, 1] as const) {
      box(b, 0.12, 0.26, 0.05, px, 0.48, sz * 0.16, "recess", C.recessDeep, { variation: 0 });
    }
    b.addCylinderBase(0.17, 0.13, 0.13, 12, px, 1.24, 0, "carved", { color: C.roseLight, flat: true });
    box(b, 0.42, 0.08, 0.36, px, 1.36, 0, "carved", C.sandstoneLight);
    box(b, 0.1, 0.34, 0.14, px + sx * 0.22, 1.15, 0, "carved", C.ochreGold, { rotZ: -sx * 0.56 });
  }

  // Underside soffit shadow, primary Gupta T-lintel, pierced frieze & scrolled upper architrave
  box(b, 1.56, 0.04, 0.26, 0, 1.42, 0, "recess", C.recessDeep, { variation: 0 });
  box(b, 1.74, 0.15, 0.38, 0, 1.45, 0, "carved", C.roseLight);
  box(b, 1.82, 0.06, 0.42, 0, 1.6, 0, "sandstone", C.sandstoneLight);
  box(b, 0.24, 0.18, 0.44, 0, 1.45, 0, "carved", C.ochreGold);
  for (const sx of [-0.52, 0, 0.52] as const) {
    box(b, 0.16, 0.15, 0.22, sx, 1.66, 0, "carved", C.roseBase);
  }
  box(b, 1.88, 0.13, 0.3, 0, 1.8, 0, "carved", C.sandstoneLight);
  box(b, 1.72, 0.05, 0.28, 0, 1.93, 0, "cap", C.capBase);
  for (const sx of [-1, 1] as const) {
    addHorizCyl(b, 0.095, 0.28, 12, sx * 0.94, 1.875, 0, "carved", C.ochreGold);
  }
  addHorizCyl(b, 0.18, 0.24, 14, 0, 2.02, 0, "carved", C.roseLight);
  addHorizCyl(b, 0.095, 0.27, 12, 0, 2.01, 0, "recess", C.recessDeep, 0);
  b.addCylinderBase(0.02, 0.06, 0.13, 10, 0, 2.18, 0, "carved", { color: C.ochreGold, flat: false });

  return b.build("gateway");
}

/** Natural Vindhyan sandstone rock shelter: cantilevered stratified overhang over a deep +Z hollow. */
export function buildShelter(): THREE.Group {
  const b = new MiniatureBuilder();
  // Bedrock apron, worn floor terrace, curving rear cliff spine & flanking rock cheeks
  box(b, 2.08, 0.1, 1.18, 0, 0, 0.22, "sandstone", C.rockOchre);
  box(b, 1.44, 0.06, 0.72, 0, 0.095, 0.26, "sandstone", C.sandstoneMid);
  addMass(b, 1.06, 1.38, 0.44, -0.04, 0, -0.56, "sandstone", C.rockBuff, 13.7, {
    detail: 2,
    skewZ: 0.32,
    grain: 0.03,
    heightTint: shelterStrataTint,
  });
  addMass(b, 0.46, 1.02, 0.54, -0.92, 0, 0.04, "sandstone", C.rockOchre, 29.3, { skewZ: 0.16, heightTint: shelterStrataTint });
  addMass(b, 0.42, 0.86, 0.48, 0.9, 0, -0.02, "sandstone", C.rockBuff, 41.9, { skewZ: 0.14, heightTint: shelterStrataTint });

  // Dramatic cantilevered natural sandstone overhang hood & weathered cap ledge
  addMass(b, 1.18, 0.46, 0.76, -0.04, 0.88, 0.16, "sandstone", C.rockSunlit, 73.1, {
    detail: 2,
    amp: 0.12,
    flatFloor: 0.78,
    rotZ: -0.07,
    grain: 0.03,
    heightTint: shelterStrataTint,
  });
  addMass(b, 0.88, 0.24, 0.48, 0.04, 1.2, 0.32, "cap", C.capLight, 89.5, { amp: 0.12, flatFloor: 0.7, rotZ: -0.06 });

  // Deep shadowed hollow tucked cleanly beneath the cantilevered sandstone overhang
  box(b, 1.32, 0.72, 0.16, 0, 0.14, 0.02, "recess", C.recessDeep, { variation: 0, groundAo: 0, reliefShade: 0 });
  box(b, 1.42, 0.1, 0.54, -0.02, 0.78, 0.28, "recess", C.recessDeep, { variation: 0, rotZ: -0.06 });
  box(b, 1.24, 0.055, 0.54, 0, 0.13, 0.24, "recess", C.recessInner, { variation: 0 });
  for (const sx of [-1, 1] as const) {
    box(b, 0.1, 0.66, 0.5, sx * 0.64, 0.14, 0.2, "recess", C.recessInner, { variation: 0 });
  }

  // Rear/side scree outcrops, foreground talus boulders & sloping upper hillside turf
  for (const [rx, ry, rz, x, y, z, seed, col] of [
    [0.54, 0.48, 0.44, -0.62, 0, -0.82, 101.2, C.rockShadow],
    [0.5, 0.42, 0.42, 0.58, 0, -0.8, 113.6, C.rockOchre],
    [0.36, 0.28, 0.3, -0.88, 0.04, 0.66, 127.4, C.rockShadow],
    [0.34, 0.24, 0.28, 0.86, 0.04, 0.6, 139.8, C.rockBuff],
  ] as const) {
    addMass(b, rx, ry, rz, x, y, z, "sandstone", col, seed);
  }
  addMass(b, 0.54, 0.15, 0.44, -0.32, 1.26, -0.34, "earth", C.earthBase, 151.3);
  addMass(b, 0.42, 0.13, 0.36, 0.34, 1.14, -0.44, "earth", C.earthLight, 163.7);

  return b.build("shelter");
}
