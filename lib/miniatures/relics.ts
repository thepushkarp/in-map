import type * as THREE from "three";
import { MiniatureBuilder, type PartOptions } from "./builder";
import { MINIATURE_COLORS as C, type MaterialSlot } from "./materials";

/** Warm forged wrought-iron and baked terracotta-brick swatches tuned to the Gupta atlas palette. */
const RELIC = {
  ironHi: 0x5d544c, ironMid: 0x48413c, ironWarm: 0x57483d, ironDark: 0x322d29,
  brickLight: 0xcb7e54, brickBase: 0xb96c45, brickMid: 0xa45b39, brickDeep: 0x8a492e,
} as const;

type BoxOpts = Omit<PartOptions, "matrix"> & { rotY?: number; rotX?: number; rotZ?: number };

/** Places a box radially at `(r, angle)` with optional tangential offset along local +X. */
function radialBox(
  b: MiniatureBuilder, r: number, angle: number, w: number, h: number, d: number,
  yBottom: number, slot: MaterialSlot, opts: BoxOpts, tangent = 0,
): void {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  b.addBoxBase(w, h, d, s * r + c * tangent, yBottom, c * r - s * tangent, slot, { ...opts, rotY: angle });
}

/** Builds a multi-station revolved frustum profile so vertex-level heightTint courses stay crisp. */
function coursedFrustum(rBot: number, rTop: number, h: number, steps: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([rBot + (rTop - rBot) * t, h * t]);
  }
  pts.push([Math.max(0.004, rTop - 0.014), h], [0.004, h]);
  return pts;
}

/** Exposed terracotta-brick horizontal course tint with subtle vertical masonry variation. */
function brickTint(y: number, x: number, z: number, freq: number): number {
  const course = Math.floor(y * freq);
  const seam = Math.sin(Math.atan2(x, z) * 6 + course * 1.3);
  if (course % 5 === 0) return RELIC.brickDeep;
  if (course % 3 === 0 || seam > 0.65) return RELIC.brickLight;
  return course % 2 === 0 ? RELIC.brickBase : RELIC.brickMid;
}

/** Mehrauli wrought-iron shaft patina: warm burnished lower-mid sheen to dark forged upper iron. */
function mehrauliTint(y: number): number {
  if (y > 0.42 && y < 1.02) {
    return Math.floor(y * 12) % 3 === 0 ? RELIC.ironHi : RELIC.ironWarm;
  }
  return Math.floor(y * 10) % 4 === 0 ? RELIC.ironDark : RELIC.ironMid;
}

/** Dhamekh lower Chunar sandstone drum: ashlar courses + floral/diamond carved relief grooves. */
function dhamekhDrumTint(y: number, x: number, z: number): number {
  if (y > 0.29 && y < 0.61) {
    const theta = Math.atan2(x, z);
    const d1 = Math.sin(theta * 16 + y * 36);
    const d2 = Math.sin(theta * 16 - y * 36);
    if (Math.min(Math.abs(d1), Math.abs(d2)) < 0.24) return C.sandstoneWeathered;
    return d1 * d2 > 0.35 ? C.ochreGold : C.sandstoneLight;
  }
  const course = Math.floor(y * 11);
  if (course % 4 === 0) return C.sandstoneWeathered;
  return course % 2 === 0 ? C.sandstoneLight : C.sandstoneBase;
}

/**
 * Mehrauli Iron Pillar (ref: public/sites/050.jpg):
 * Tall tapering dark wrought-iron shaft on a low stepped circular sandstone pad
 * (no modern fences), +Z Brahmi inscription lines, fluted lotus bell and stacked
 * ornamental ringed iron capital with a recessed square summit socket.
 */
export function buildMehrauli(): THREE.Group {
  const b = new MiniatureBuilder();

  // Low circular stepped stone pad & iron socket collar (no modern fencing)
  b.addCylinderBase(0.45, 0.48, 0.08, 28, 0, 0.0, 0, "sandstone", { color: C.sandstoneMid, flat: false });
  b.addCylinderBase(0.36, 0.38, 0.065, 28, 0, 0.08, 0, "sandstone", { color: C.sandstoneLight, flat: false });
  b.addCylinderBase(0.175, 0.21, 0.055, 22, 0, 0.14, 0, "cap", { color: RELIC.ironDark, flat: false });

  // Tall smoothly tapering dark wrought-iron shaft (y = 0.185..1.98)
  const shaftPts: [number, number][] = [[0.156, 0.0]];
  for (let i = 1; i <= 14; i++) {
    const t = i / 14;
    const swell = t < 0.12 ? 0.008 * (1 - t / 0.12) : 0;
    shaftPts.push([0.148 - 0.042 * t + swell, 1.795 * t]);
  }
  b.addLatheBase(shaftPts, 24, 0, 0.185, 0, "carved", {
    color: RELIC.ironMid,
    flat: false,
    grain: 0.016,
    heightTint: mehrauliTint,
  });

  // Subtle incised Gupta Brahmi inscription lines on the +Z front face
  for (let i = 0; i < 4; i++) {
    b.addBoxBase(0.088, 0.015, 0.014, 0, 0.74 + i * 0.042, 0.13, "recess", { color: C.recessDeep, variation: 0 });
  }

  // Ornamental ringed iron capital: astragal, fluted lotus bell & stacked cable rings (050.jpg)
  const capitalProfile: readonly [number, number][] = [
    [0.106, 0.0], [0.146, 0.022], [0.142, 0.044], [0.116, 0.06],
    [0.158, 0.105], [0.168, 0.15], [0.152, 0.195], [0.12, 0.218],
    [0.162, 0.242], [0.124, 0.268], [0.156, 0.292], [0.122, 0.318],
    [0.148, 0.34], [0.118, 0.362], [0.132, 0.382],
  ];
  b.addLatheBase(capitalProfile, 24, 0, 1.97, 0, "carved", { color: RELIC.ironHi, flat: false, grain: 0.015 });
  for (let i = 0; i < 12; i++) {
    radialBox(b, 0.156, (i / 12) * Math.PI * 2, 0.024, 0.11, 0.026, 2.045, "cap", {
      color: RELIC.ironDark,
      variation: 0.02,
    });
  }
  for (const gy of [2.181, 2.231, 2.281] as const) {
    b.addCylinderBase(0.13, 0.13, 0.014, 20, 0, gy, 0, "recess", { color: C.recessDeep, flat: false, variation: 0 });
  }

  // Crowning stepped square iron abacus block with hollowed Garuda socket top
  b.addBoxBase(0.24, 0.055, 0.24, 0, 2.345, 0, "carved", { color: RELIC.ironMid });
  b.addBoxBase(0.275, 0.095, 0.275, 0, 2.4, 0, "cap", { color: RELIC.ironDark });
  b.addBoxBase(0.145, 0.022, 0.145, 0, 2.482, 0, "recess", { color: C.recessDeep, variation: 0 });

  return b.build("mehrauli");
}

/**
 * Dhamekh Stupa, Sarnath (ref: public/sites/055.jpg):
 * Colossal cylindrical exposed terracotta-brick tower above a warm Chunar
 * sandstone lower faced drum with eight projecting carved faceted niche bays,
 * dark recessed Buddha-image niches, and floral/diamond relief grooves.
 */
export function buildDhamekh(): THREE.Group {
  const b = new MiniatureBuilder();

  // Stepped circular Chunar sandstone footing & lower stone-faced drum (y = 0.0..1.18)
  b.addCylinderBase(1.0, 1.03, 0.075, 36, 0, 0.0, 0, "sandstone", { color: C.sandstoneMid, flat: false });
  b.addCylinderBase(0.96, 0.975, 0.065, 36, 0, 0.075, 0, "sandstone", { color: C.sandstoneBase, flat: false });
  b.addLatheBase(coursedFrustum(0.945, 0.935, 1.04, 18), 36, 0, 0.14, 0, "sandstone", {
    color: C.sandstoneBase,
    flat: false,
    grain: 0.022,
    heightTint: dhamekhDrumTint,
  });

  // Framing carved stringcourses, recessed frieze grooves & upper stone drum coping
  for (const sy of [0.27, 0.61] as const) {
    b.addCylinderBase(0.955, 0.955, 0.028, 36, 0, sy, 0, "carved", { color: C.sandstoneLight, flat: false });
    b.addCylinderBase(0.942, 0.942, 0.016, 36, 0, sy - 0.014, 0, "recess", { color: C.recessInner, flat: false, variation: 0 });
  }
  b.addCylinderBase(0.95, 0.96, 0.042, 36, 0, 1.14, 0, "cap", { color: C.capLight, flat: false });

  // Eight projecting carved faceted niche bays + intervening diamond relief bosses (360 deg)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    radialBox(b, 0.945, a, 0.35, 0.41, 0.125, 0.15, "carved", { color: C.sandstoneBase });
    radialBox(b, 0.965, a, 0.37, 0.045, 0.14, 0.555, "carved", { color: C.sandstoneLight });
    for (const side of [-1, 1] as const) {
      radialBox(b, 0.96, a, 0.095, 0.26, 0.115, 0.6, "carved", { color: C.sandstoneBase }, side * 0.125);
    }
    radialBox(b, 0.952, a, 0.16, 0.24, 0.07, 0.6, "recess", { color: C.recessDeep, variation: 0 });
    radialBox(b, 0.955, a, 0.34, 0.075, 0.125, 0.855, "carved", { color: C.sandstoneLight });
    radialBox(b, 0.945, a, 0.25, 0.11, 0.105, 0.93, "carved", { color: C.sandstoneBase });
    radialBox(b, 0.935, a, 0.15, 0.11, 0.085, 1.04, "carved", { color: C.sandstoneWarm });

    for (const frac of [0.37, 0.63] as const) {
      radialBox(b, 0.948, a + (frac * Math.PI) / 4, 0.085, 0.085, 0.032, 0.405, "carved", {
        color: C.ochreGold,
        rotZ: Math.PI / 4,
      });
    }
  }

  // Colossal exposed terracotta-brick shoulder, tall cylinder & eroded domed crown (055.jpg)
  const brickProfile: [number, number][] = [
    [0.91, 0.0], [0.87, 0.08], [0.79, 0.16], [0.715, 0.24], [0.685, 0.29],
  ];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    brickProfile.push([0.685 - 0.065 * t, 0.29 + 0.94 * t]);
  }
  brickProfile.push([0.585, 1.31], [0.505, 1.39], [0.39, 1.46], [0.24, 1.515], [0.095, 1.545], [0.004, 1.56]);
  b.addLatheBase(brickProfile, 36, 0, 1.17, 0, "sandstone", {
    color: RELIC.brickBase,
    flat: false,
    grain: 0.028,
    heightTint: (y, x, z) => brickTint(y, x, z, 13),
  });
  b.addCylinderBase(0.06, 0.145, 0.045, 18, 0, 2.7, 0, "cap", { color: C.capBase, flat: false });

  return b.build("dhamekh");
}

/**
 * Freestanding Gupta Inscription Pillar (Eran / Bhitari / Kahaum synthesis):
 * Stepped square sandstone pedestal with +Z step, inscribed square lower shaft,
 * chamfered octagonal column, and angular decorated stone capital.
 */
export function buildPillar(): THREE.Group {
  const b = new MiniatureBuilder();
  const octRot = Math.PI / 8;

  // Stepped square sandstone pedestal & front +Z threshold steps
  b.addBoxBase(1.04, 0.11, 1.04, 0, 0.0, 0, "sandstone", { color: C.sandstoneMid });
  b.addBoxBase(0.84, 0.1, 0.84, 0, 0.11, 0, "sandstone", { color: C.sandstoneBase });
  b.addBoxBase(0.66, 0.09, 0.66, 0, 0.21, 0, "sandstone", { color: C.sandstoneLight });
  b.addBoxBase(0.42, 0.105, 0.18, 0, 0.0, 0.58, "sandstone", { color: C.sandstoneLight });
  b.addBoxBase(0.34, 0.095, 0.12, 0, 0.105, 0.48, "sandstone", { color: C.sandstoneBase });

  // Square lower shaft block with recessed +Z Gupta inscription tablet & side panels
  b.addBoxBase(0.44, 0.055, 0.44, 0, 0.3, 0, "carved", { color: C.sandstoneBase });
  b.addBoxBase(0.38, 0.52, 0.38, 0, 0.35, 0, "carved", { color: C.roseBase });
  b.addBoxBase(0.42, 0.05, 0.42, 0, 0.82, 0, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.28, 0.34, 0.04, 0, 0.42, 0.194, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.21, 0.27, 0.03, 0, 0.455, 0.205, "recess", { color: C.recessInner, variation: 0 });
  for (let i = 0; i < 4; i++) {
    b.addBoxBase(0.175, 0.02, 0.015, 0, 0.495 + i * 0.056, 0.218, "carved", { color: C.sandstoneBase });
  }
  for (const a of [Math.PI * 0.5, Math.PI, Math.PI * 1.5] as const) {
    radialBox(b, 0.192, a, 0.22, 0.28, 0.026, 0.45, "carved", { color: C.roseLight });
  }

  // Chamfered transition, faceted octagonal shaft & garland collar (y = 0.87..1.77)
  b.addCylinderBase(0.165, 0.21, 0.09, 8, 0, 0.87, 0, "carved", { color: C.roseLight, flat: true, rotY: octRot });
  b.addCylinderBase(0.142, 0.165, 0.82, 8, 0, 0.96, 0, "carved", { color: C.roseBase, flat: true, rotY: octRot });
  b.addCylinderBase(0.175, 0.175, 0.055, 8, 0, 1.67, 0, "carved", { color: C.sandstoneLight, flat: true, rotY: octRot });

  // Angular decorated stone capital: faceted bell, stepped square abacus & cruciform crown
  const bellPts: readonly [number, number][] = [
    [0.145, 0.0], [0.185, 0.04], [0.225, 0.11], [0.212, 0.175], [0.165, 0.21],
  ];
  b.addLatheBase(bellPts, 8, 0, 1.76, 0, "carved", { color: C.roseLight, flat: true, rotY: octRot });
  b.addCylinderBase(0.17, 0.17, 0.032, 8, 0, 1.96, 0, "recess", { color: C.recessInner, flat: true, rotY: octRot, variation: 0 });
  b.addBoxBase(0.4, 0.048, 0.4, 0, 1.985, 0, "carved", { color: C.sandstoneWarm });
  b.addBoxBase(0.54, 0.07, 0.54, 0, 2.03, 0, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.32, 0.2, 0.32, 0, 2.1, 0, "carved", { color: C.sandstoneBase });
  b.addBoxBase(0.58, 0.135, 0.16, 0, 2.135, 0, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.16, 0.135, 0.58, 0, 2.135, 0, "carved", { color: C.sandstoneLight });
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      b.addBoxBase(0.135, 0.175, 0.135, sx * 0.175, 2.105, sz * 0.175, "carved", { color: C.roseLight });
    }
  }
  b.addBoxBase(0.38, 0.035, 0.38, 0, 2.095, 0, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(0.45, 0.055, 0.45, 0, 2.295, 0, "cap", { color: C.capLight });
  b.addBoxBase(0.25, 0.055, 0.25, 0, 2.35, 0, "carved", { color: C.ochreGold });

  return b.build("pillar");
}

/**
 * Terraced Brick Stupa (Ahichchhatra / Kesariya / Gangetic brick stupa type):
 * Three receding concentric exposed-brick terrace courses with radial pilasters,
 * cardinal shrine-buttresses, and a +Z ceremonial stairway under a brick drum.
 */
export function buildTerracedStupa(): THREE.Group {
  const b = new MiniatureBuilder();

  // Three receding concentric brick terrace tiers (y = 0.0..0.96)
  const tiers: readonly [number, number, number, number, number][] = [
    [1.18, 1.15, 0.0, 0.34, 16],
    [0.95, 0.92, 0.34, 0.32, 12],
    [0.73, 0.7, 0.66, 0.3, 12],
  ];
  for (const [rBot, rTop, y0, h, pilasters] of tiers) {
    b.addLatheBase(coursedFrustum(rBot, rTop, h, 6), 32, 0, y0, 0, "sandstone", {
      color: RELIC.brickBase,
      flat: false,
      grain: 0.026,
      heightTint: (y, x, z) => brickTint(y, x, z, 15),
    });
    b.addCylinderBase(rTop + 0.032, rTop + 0.026, 0.045, 32, 0, y0 + h - 0.04, 0, "carved", {
      color: RELIC.brickLight,
      flat: false,
    });
    b.addCylinderBase(rTop + 0.012, rTop + 0.012, 0.02, 32, 0, y0 + h - 0.06, 0, "cap", {
      color: RELIC.brickDeep,
      flat: false,
    });
    for (let i = 0; i < pilasters; i++) {
      const a = (i / pilasters) * Math.PI * 2;
      if (a < 0.34 || a > Math.PI * 2 - 0.34) continue;
      radialBox(b, rTop + 0.01, a, 0.075, h - 0.05, 0.055, y0, "carved", {
        color: i % 2 === 0 ? RELIC.brickBase : RELIC.brickMid,
      });
    }
  }

  // Cardinal projecting brick shrine-buttresses on -Z, +X, -X (visible from sides/back)
  for (const a of [Math.PI * 0.5, Math.PI, Math.PI * 1.5] as const) {
    radialBox(b, 1.18, a, 0.36, 0.34, 0.14, 0.0, "carved", { color: RELIC.brickBase });
    radialBox(b, 1.19, a, 0.4, 0.048, 0.16, 0.31, "carved", { color: RELIC.brickLight });
    radialBox(b, 1.235, a, 0.15, 0.2, 0.05, 0.07, "recess", { color: C.recessDeep, variation: 0 });
  }

  // Projecting ceremonial brick stairway (+Z) & stepped cheek parapets
  const stairH = 0.94 / 9;
  for (let i = 0; i < 9; i++) {
    const depth = 1.42 - (i / 9) * 0.68 - 0.64;
    b.addBoxBase(0.38, stairH + 0.008, depth, 0, i * stairH, 0.64 + depth * 0.5, "sandstone", {
      color: i % 2 === 0 ? RELIC.brickLight : RELIC.brickBase,
    });
  }
  const cheeks: readonly [number, number, number][] = [[0.36, 0.28, 1.28], [0.68, 0.26, 1.04], [0.98, 0.24, 0.81]];
  for (const sx of [-1, 1] as const) {
    for (const [ch, cd, cz] of cheeks) {
      b.addBoxBase(0.085, ch, cd, sx * 0.23, 0.0, cz, "carved", { color: RELIC.brickMid });
      b.addBoxBase(0.105, 0.042, cd + 0.02, sx * 0.23, ch - 0.01, cz, "carved", { color: RELIC.brickLight });
    }
  }

  // Concentric cylindrical brick drum, cardinal relic-niches & stepped crown (y = 0.96..1.805)
  b.addCylinderBase(0.56, 0.59, 0.095, 28, 0, 0.96, 0, "carved", { color: RELIC.brickMid, flat: false });
  b.addLatheBase(coursedFrustum(0.5, 0.455, 0.47, 8), 32, 0, 1.055, 0, "sandstone", {
    color: RELIC.brickBase,
    flat: false,
    grain: 0.026,
    heightTint: (y, x, z) => brickTint(y, x, z, 16),
  });
  b.addCylinderBase(0.485, 0.475, 0.045, 32, 0, 1.49, 0, "carved", { color: RELIC.brickLight, flat: false });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    radialBox(b, 0.48, a, 0.21, 0.27, 0.075, 1.14, "carved", { color: RELIC.brickBase });
    radialBox(b, 0.49, a, 0.24, 0.045, 0.09, 1.39, "carved", { color: RELIC.brickLight });
    radialBox(b, 0.505, a, 0.115, 0.18, 0.045, 1.18, "recess", { color: C.recessDeep, variation: 0 });
  }
  const crownRings: readonly [number, number, number, number][] = [
    [0.41, 0.39, 1.535, 0.075], [0.32, 0.295, 1.61, 0.075], [0.215, 0.19, 1.685, 0.065],
  ];
  for (let i = 0; i < crownRings.length; i++) {
    const [rBot, rTop, y0, h] = crownRings[i];
    b.addCylinderBase(rTop, rBot, h, 24, 0, y0, 0, "sandstone", {
      color: i % 2 === 0 ? RELIC.brickBase : RELIC.brickLight,
      flat: false,
    });
  }
  b.addCylinderBase(0.08, 0.14, 0.055, 18, 0, 1.75, 0, "cap", { color: C.capBase, flat: false });

  return b.build("terraced_stupa");
}
