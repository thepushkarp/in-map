import * as THREE from "three";
import { hashSigned, MiniatureBuilder } from "./builder";
import { MINIATURE_COLORS as C, type MaterialSlot } from "./materials";

type Axis = "x" | "z";
type Sign = 1 | -1;
type Wall = readonly [axis: Axis, face: number, sign: Sign];

/** Warm baked red-brick & ochre terracotta palette for Bhitargaon (ref: 004.jpg). */
const BRICK = {
  light: 0xd1744d,
  base: 0xba5e3c,
  mid: 0xa34d31,
  deep: 0x893e28,
  eroded: 0x6e3a2b,
  panelLight: 0xdca573,
  panelBase: 0xc98958,
} as const;

const DEOGARH_ASHLAR = [C.sandstoneLight, C.sandstoneBase, C.sandstoneMid, C.sandstoneWarm] as const;
const DEOGARH_STUMP = [C.roseDeep, C.sandstoneWeathered, C.capLight, C.capBase] as const;
const CARDINALS: readonly [Axis, Sign][] = [["x", 1], ["x", -1], ["z", 1], ["z", -1]];
const OUTER_SIDES: readonly [Axis, Sign][] = [["z", -1], ["z", 1], ["x", -1]];

/** Places a box on a cardinal wall (`x` faces ±Z, `z` faces ±X) protruding outward by `protrude`. */
function wallBox(
  b: MiniatureBuilder,
  [axis, face, sign]: Wall,
  lat: number, y: number, protrude: number, span: number, h: number, thick: number,
  slot: MaterialSlot, color: number, variation?: number,
): void {
  const c = face + sign * (protrude - thick * 0.5);
  const opts = variation === undefined ? { color } : { color, variation };
  if (axis === "x") b.addBoxBase(span, h, thick, lat, y, c, slot, opts);
  else b.addBoxBase(thick, h, span, c, y, lat, slot, opts);
}

/** Places a horizontal cylindrical arch element along a cardinal wall normal. */
function wallCyl(
  b: MiniatureBuilder,
  [axis, face, sign]: Wall,
  lat: number, yCenter: number, protrude: number, radius: number, depth: number, segs: number,
  slot: MaterialSlot, color: number, variation?: number,
): void {
  const c = face + sign * (protrude - depth * 0.5);
  const geo = new THREE.CylinderGeometry(radius, radius, depth, segs);
  const matrix = new THREE.Matrix4();
  if (axis === "x") matrix.makeRotationX(Math.PI / 2).setPosition(lat, yCenter, c);
  else matrix.makeRotationZ(Math.PI / 2).setPosition(c, yCenter, lat);
  b.addGeometry(geo, slot, { color, variation, flat: false, matrix }, true);
}

/** Adds a stepped triratha (centrally projected) square masonry tier. */
function addTrirathaTier(
  b: MiniatureBuilder,
  y: number, h: number, coreW: number, proj: number, span: number,
  slot: MaterialSlot, color: number, includeFront = true,
): void {
  b.addBoxBase(coreW, h, coreW, 0, y, 0, slot, { color, variation: 0.03 });
  const ph = Math.max(0.01, h - 0.002);
  const py = y + 0.001;
  b.addBoxBase(coreW + proj * 2, ph, span, 0, py, 0, slot, { color, variation: 0.035 });
  if (includeFront) {
    b.addBoxBase(span, ph, coreW + proj * 2, 0, py, 0, slot, { color, variation: 0.035 });
  } else {
    const rearD = proj + 0.08;
    b.addBoxBase(span, ph, rearD, 0, py, -(coreW * 0.5 + proj - rearD * 0.5), slot, { color, variation: 0.035 });
  }
}

/** Framed terracotta decorative inset panel with shadow recess & sculpted ochre plaque. */
function addTerracottaPanel(
  b: MiniatureBuilder, wall: Wall, lat: number, y: number, w: number, h: number, arched = false,
): void {
  wallBox(b, wall, lat, y, 0.048, w + 0.06, 0.032, 0.06, "carved", BRICK.light);
  wallBox(b, wall, lat, y + h - 0.025, 0.056, w + 0.08, 0.038, 0.07, "carved", BRICK.light);
  for (const s of [-1, 1] as const) {
    wallBox(b, wall, lat + s * (w * 0.5 + 0.012), y + 0.02, 0.044, 0.038, h - 0.035, 0.055, "carved", BRICK.panelBase);
  }
  if (arched) wallCyl(b, wall, lat, y + h + 0.01, 0.052, w * 0.36, 0.05, 10, "carved", BRICK.light);
  wallBox(b, wall, lat, y + 0.03, 0.02, w - 0.015, h - 0.055, 0.032, "recess", C.recessInner, 0);
  wallBox(b, wall, lat, y + 0.048, 0.036, w - 0.055, h - 0.095, 0.028, "carved", BRICK.panelLight, 0.035);
  wallBox(b, wall, lat, y + h * 0.28, 0.046, w * 0.38, h * 0.42, 0.024, "carved", BRICK.panelBase, 0.04);
}

/** Miniature chaitya-arch (gavaksha) brick niche lining Bhitargaon's tapering shikhara tiers. */
function addGavakshaNiche(b: MiniatureBuilder, wall: Wall, lat: number, y: number, r: number): void {
  wallBox(b, wall, lat, y, 0.034, r * 2.1, r * 1.15, 0.045, "carved", BRICK.light);
  wallCyl(b, wall, lat, y + r * 1.05, 0.038, r, 0.046, 10, "carved", BRICK.panelBase);
  wallCyl(b, wall, lat, y + r * 0.92, 0.043, r * 0.52, 0.025, 8, "recess", C.recessDeep, 0);
}

/**
 * Bhitargaon Brick Temple (5th-early 6th c. CE, ref: public/sites/004.jpg):
 * Tall tapering red-brick triratha sanctuary with moulded plinth, projecting
 * flanked entrance vestibule and semi-circular arched doorway (+Z), framed
 * ochre terracotta inset panels on all faces, stepped shikhara tiers with
 * chaitya-arch niches, and weathered truncated missing top.
 */
export function buildBhitargaon(): THREE.Group {
  const b = new MiniatureBuilder();

  // 1. Stepped Moulded Brick Plinth (y = 0.00..0.34)
  addTrirathaTier(b, 0.0, 0.12, 1.82, 0.11, 0.86, "sandstone", BRICK.deep);
  addTrirathaTier(b, 0.12, 0.1, 1.72, 0.1, 0.8, "sandstone", BRICK.mid);
  addTrirathaTier(b, 0.22, 0.12, 1.8, 0.11, 0.84, "sandstone", BRICK.base);

  // 2. Lower Wall & Upper Frieze Stories (y = 0.34..1.50) + Terracotta Inset Panels
  addTrirathaTier(b, 0.34, 0.35, 1.54, 0.13, 0.72, "sandstone", BRICK.base, false);
  addTrirathaTier(b, 0.69, 0.35, 1.54, 0.13, 0.72, "sandstone", BRICK.mid, false);
  addTrirathaTier(b, 1.04, 0.05, 1.5, 0.12, 0.7, "sandstone", BRICK.deep, false);
  addTrirathaTier(b, 1.09, 0.09, 1.66, 0.14, 0.78, "sandstone", BRICK.light, false);
  addTrirathaTier(b, 1.18, 0.26, 1.44, 0.11, 0.66, "sandstone", BRICK.base, false);
  addTrirathaTier(b, 1.44, 0.06, 1.52, 0.12, 0.7, "sandstone", BRICK.light, false);

  const stories: readonly [
    coreHalf: number, bhadraHalf: number, y: number, frontLat: number, frontW: number, frontH: number,
    sideLat: number, sideW: number, sideH: number, centerW: number, centerH: number, sideArched: boolean,
  ][] = [
    [0.77, 0.9, 0.44, 0.61, 0.18, 0.42, 0.56, 0.18, 0.38, 0.28, 0.44, false],
    [0.72, 0.83, 1.2, 0.55, 0.16, 0.2, 0.52, 0.15, 0.19, 0.24, 0.2, true],
  ];
  for (const [ch, bh, y, fLat, fw, fh, sLat, sw, sh, cw, chH, sArch] of stories) {
    for (const sx of [-1, 1] as const) addTerracottaPanel(b, ["x", ch, 1], sx * fLat, y, fw, fh, sArch);
    for (const [axis, sign] of OUTER_SIDES) {
      addTerracottaPanel(b, [axis, sign * bh, sign], 0, y, cw, chH, true);
      for (const s of [-1, 1] as const) {
        addTerracottaPanel(b, [axis, sign * ch, sign], s * sLat, y + (sArch ? 0 : 0.02), sw, sh, sArch);
      }
    }
  }

  // 3. Projecting Front Entrance Vestibule, Steps & Semi-Circular Arched Entry (+Z)
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.28, 0.34, 0.52, sx * 0.36, 0.0, 0.98, "sandstone", { color: BRICK.deep });
    b.addBoxBase(0.24, 0.44, 0.48, sx * 0.35, 0.34, 0.96, "sandstone", { color: BRICK.base });
    b.addBoxBase(0.22, 0.46, 0.44, sx * 0.34, 0.78, 0.94, "sandstone", { color: BRICK.light });
    b.addBoxBase(0.24, 0.05, 0.46, sx * 0.34, 1.24, 0.94, "cap", { color: BRICK.eroded });
    b.addBoxBase(0.095, 0.62, 0.24, sx * 0.188, 0.34, 0.84, "sandstone", { color: BRICK.base });
    // Spandrel corner fill sitting cleanly outside the r=0.14 arch opening behind voussoirs
    b.addBoxBase(0.07, 0.055, 0.08, sx * 0.145, 0.845, 0.9, "sandstone", { color: BRICK.mid });
  }
  for (let i = 0; i < 4; i++) {
    const d = 0.35 - i * 0.08;
    b.addBoxBase(0.46, 0.089, d, 0, i * 0.085, 0.92 + d * 0.5, "sandstone", {
      color: i % 2 === 0 ? BRICK.mid : BRICK.base,
    });
  }
  b.addBoxBase(0.47, 0.36, 0.24, 0, 0.89, 0.84, "sandstone", { color: BRICK.mid });
  // Deep dark arched doorway cavity (slight Z stagger avoids coplanar flicker)
  b.addBoxBase(0.28, 0.41, 0.26, 0, 0.34, 0.798, "recess", { color: C.recessDeep, variation: 0 });
  wallCyl(b, ["x", 0.932, 1], 0, 0.745, 0, 0.14, 0.26, 14, "recess", C.recessDeep, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI;
    b.addBoxBase(0.082, 0.056, 0.08, Math.cos(a) * 0.168, 0.717 + Math.sin(a) * 0.168, 0.945, "carved", {
      color: i % 2 === 0 ? BRICK.light : BRICK.panelBase,
      rotZ: a - Math.PI * 0.5,
    });
  }
  addTerracottaPanel(b, ["x", 0.96, 1], 0, 0.95, 0.26, 0.22);
  b.addBoxBase(0.46, 0.08, 0.38, 0, 1.24, 0.9, "cap", { color: BRICK.eroded });

  // 4. Tapering Stepped Brick Shikhara (6 diminishing triratha tiers, y = 1.50..2.38)
  const tiers: readonly [number, number, number, number, number, number][] = [
    [1.5, 0.16, 1.3, 0.1, 0.58, 0.064], [1.66, 0.16, 1.16, 0.09, 0.52, 0.058],
    [1.82, 0.16, 1.02, 0.08, 0.46, 0.052], [1.98, 0.15, 0.88, 0.07, 0.4, 0.046],
    [2.13, 0.14, 0.75, 0.06, 0.35, 0.04], [2.27, 0.11, 0.64, 0.05, 0.3, 0.034],
  ];
  tiers.forEach(([y, h, coreW, proj, span, archR], idx) => {
    addTrirathaTier(b, y, h - 0.025, coreW, proj, span, "sandstone", idx % 2 === 0 ? BRICK.base : BRICK.mid);
    addTrirathaTier(b, y + h - 0.025, 0.025, coreW + 0.04, proj, span + 0.03, "sandstone", BRICK.light);
    const halfCore = coreW * 0.5;
    const shoulder = (halfCore + span * 0.5) * 0.5;
    for (const [axis, sign] of CARDINALS) {
      const shoulderWall: Wall = [axis, sign * halfCore, sign];
      for (const s of [-1, 1] as const) addGavakshaNiche(b, shoulderWall, s * shoulder, y + 0.015, archR);
      if (!(axis === "x" && sign === 1)) {
        addGavakshaNiche(b, [axis, sign * (halfCore + proj), sign], 0, y + 0.018, archR * 1.12);
      } else if (idx < 4) {
        b.addBoxBase(span * 0.72, h * 0.68, 0.05, 0, y + 0.02, halfCore + proj - 0.01, "cap", {
          color: BRICK.eroded,
          variation: 0.04,
        });
      }
    }
  });

  // 5. Missing / Truncated Eroded Top (no hypothetical completed spire)
  b.addBoxBase(0.58, 0.05, 0.58, 0, 2.38, 0, "cap", { color: BRICK.eroded });
  const topRubble: readonly [number, number, number, number, number, number][] = [
    [0.24, 0.09, 0.2, -0.16, 2.41, -0.15], [0.22, 0.07, 0.22, 0.17, 2.41, -0.14],
    [0.2, 0.08, 0.18, -0.18, 2.41, 0.14], [0.24, 0.06, 0.18, 0.15, 2.41, 0.16],
    [0.26, 0.05, 0.24, 0.0, 2.42, -0.02],
  ];
  topRubble.forEach(([w, h, d, x, y, z], i) =>
    b.addBoxBase(w, h, d, x, y, z, i % 2 === 0 ? "cap" : "sandstone", {
      color: i % 2 === 0 ? BRICK.eroded : BRICK.deep,
      variation: 0.045,
    }),
  );

  return b.build("bhitargaon");
}

/** Framed sculptural sandstone relief panel (rathika niche) for Deogarh's 3 outer walls. */
function addRathikaPanel(b: MiniatureBuilder, axis: Axis, sign: Sign, motif: "shesha" | "nara" | "gajendra"): void {
  const wall: Wall = [axis, sign * 0.61, sign];
  wallBox(b, wall, 0, 0.61, 0.085, 0.72, 0.065, 0.11, "carved", C.roseBase);
  for (const s of [-1, 1] as const) {
    wallBox(b, wall, s * 0.3, 0.67, 0.078, 0.1, 0.52, 0.1, "carved", C.roseLight);
    wallBox(b, wall, s * 0.3, 1.15, 0.09, 0.13, 0.055, 0.12, "carved", C.sandstoneLight);
  }
  wallBox(b, wall, 0, 1.2, 0.095, 0.76, 0.075, 0.13, "carved", C.roseLight);
  for (const dx of [-0.22, 0, 0.22] as const) wallBox(b, wall, dx, 1.27, 0.08, 0.11, 0.045, 0.09, "carved", C.sandstoneWarm);
  wallBox(b, wall, 0, 0.675, 0.028, 0.5, 0.52, 0.05, "recess", C.recessDeep, 0);

  const reliefs: Record<typeof motif, readonly [number, number, number, number, number, number, number][]> = {
    shesha: [
      [-0.02, 0.72, 0.062, 0.4, 0.13, 0.048, C.sandstoneWarm], [-0.14, 0.85, 0.068, 0.14, 0.15, 0.05, C.sandstoneLight],
      [-0.14, 1.01, 0.058, 0.095, 0.13, 0.042, C.roseLight], [0.02, 1.01, 0.058, 0.095, 0.13, 0.042, C.roseLight],
      [0.16, 1.01, 0.058, 0.095, 0.13, 0.042, C.roseLight],
    ],
    nara: [
      [-0.13, 0.71, 0.065, 0.16, 0.24, 0.05, C.sandstoneLight], [0.13, 0.71, 0.065, 0.16, 0.24, 0.05, C.sandstoneLight],
      [-0.13, 0.95, 0.06, 0.1, 0.11, 0.044, C.roseLight], [0.13, 0.95, 0.06, 0.1, 0.11, 0.044, C.roseLight],
      [0, 1.06, 0.058, 0.28, 0.085, 0.044, C.sandstoneWarm],
    ],
    gajendra: [
      [-0.08, 0.71, 0.062, 0.22, 0.17, 0.048, C.sandstoneWarm], [0.06, 0.84, 0.07, 0.2, 0.3, 0.052, C.sandstoneLight],
      [-0.12, 0.94, 0.058, 0.12, 0.17, 0.044, C.roseLight],
    ],
  };
  for (const [lat, y, p, w, h, t, color] of reliefs[motif]) wallBox(b, wall, lat, y, p, w, h, t, "carved", color);
}

/**
 * Deogarh Dashavatara Temple (c. 500 CE, ref: public/sites/005.jpg):
 * Raised ashlar square platform (jagati) with four cardinal flights of steps
 * and worn corner shrine footings, square sandstone sanctuary with deep
 * recessed Gupta doorway (+Z) and three framed sculptural rathika panels
 * (+X, -X, -Z), crowned by the broken weathered stone stump of its tower
 * (no hypothetical completed spire).
 */
export function buildDeogarh(): THREE.Group {
  const b = new MiniatureBuilder();

  // 1. Raised Square Ashlar Platform (Jagati, y = 0.00..0.44) & Four Cardinal Stair Flights
  b.addBoxBase(2.24, 0.1, 2.24, 0, 0.0, 0, "sandstone", { color: C.sandstoneWeathered });
  b.addBoxBase(2.14, 0.26, 2.14, 0, 0.1, 0, "sandstone", { color: C.sandstoneMid });
  CARDINALS.forEach(([axis, sign], wIdx) => {
    const platWall: Wall = [axis, sign * 1.07, sign];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 5; col++) {
        const seed = wIdx * 31 + row * 13 + col * 5.7;
        const p = 0.025 + (hashSigned(seed) * 0.5 + 0.5) * 0.015;
        const colHex = DEOGARH_ASHLAR[Math.abs(Math.floor(seed)) % DEOGARH_ASHLAR.length];
        wallBox(b, platWall, -1.08 + (col + 0.5) * 0.432, 0.1 + row * 0.125, p, 0.414, 0.115, 0.06, "sandstone", colHex, 0.04);
      }
    }
    const stairWall: Wall = [axis, sign * 1.08, sign];
    for (let i = 0; i < 3; i++) {
      const p = 0.24 - i * 0.075;
      wallBox(b, stairWall, 0, i * 0.135, p, 0.46, 0.14, p + 0.06, "sandstone", i % 2 === 0 ? C.sandstoneLight : C.sandstoneBase);
    }
    for (const s of [-1, 1] as const) {
      wallBox(b, stairWall, s * 0.27, 0.0, 0.25, 0.08, 0.24, 0.27, "sandstone", C.sandstoneMid);
      wallBox(b, stairWall, s * 0.27, 0.24, 0.13, 0.08, 0.18, 0.16, "sandstone", C.sandstoneBase);
    }
  });
  b.addBoxBase(2.22, 0.09, 2.22, 0, 0.35, 0, "sandstone", { color: C.sandstoneLight, variation: 0.03 });
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      b.addBoxBase(0.28, 0.055, 0.28, sx * 0.84, 0.44, sz * 0.84, "sandstone", { color: C.sandstoneMid });
      b.addBoxBase(0.2, 0.04, 0.2, sx * 0.84, 0.495, sz * 0.84, "cap", { color: C.capLight });
    }
  }

  // 2. Central Square Stone Sanctuary (y = 0.44..1.51), Recessed Doorway & 3 Sculptural Panels
  b.addBoxBase(1.34, 0.075, 1.34, 0, 0.44, 0, "sandstone", { color: C.sandstoneMid });
  b.addBoxBase(1.28, 0.065, 1.28, 0, 0.515, 0, "sandstone", { color: C.roseBase });
  b.addBoxBase(1.22, 0.8, 0.78, 0, 0.58, -0.22, "sandstone", { color: C.roseBase });
  b.addBoxBase(1.22, 0.22, 0.44, 0, 1.16, 0.39, "sandstone", { color: C.roseBase });
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.41, 0.8, 0.44, sx * 0.405, 0.58, 0.39, "sandstone", { color: C.roseBase });
    b.addBoxBase(0.05, 0.58, 0.44, sx * 0.2, 0.58, 0.39, "recess", { color: C.recessInner, variation: 0 });
    for (const sz of [-1, 1] as const) {
      b.addBoxBase(0.14, 0.8, 0.14, sx * 0.57, 0.58, sz * 0.57, "sandstone", { color: C.sandstoneWarm });
    }
  }
  b.addBoxBase(0.4, 0.58, 0.06, 0, 0.58, 0.18, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(0.42, 0.05, 0.44, 0, 1.13, 0.39, "recess", { color: C.recessDeep, variation: 0 });
  b.addBoxBase(0.42, 0.05, 0.44, 0, 0.56, 0.39, "recess", { color: C.recessInner, variation: 0 });

  // Ornate stepped Gupta doorway surround (+Z) with overhanging T-lintel & guardian jamb reliefs
  b.addBoxBase(0.7, 0.065, 0.18, 0, 0.515, 0.67, "carved", { color: C.sandstoneBase });
  for (const [xo, w, h, zc] of [[0.36, 0.09, 0.64, 0.635], [0.275, 0.075, 0.61, 0.62], [0.21, 0.055, 0.58, 0.605]] as const) {
    for (const sx of [-1, 1] as const) {
      b.addBoxBase(w, h, 0.09, sx * xo, 0.58, zc, "carved", { color: xo > 0.3 ? C.roseLight : C.sandstoneWarm });
    }
  }
  b.addBoxBase(0.92, 0.095, 0.12, 0, 1.175, 0.645, "carved", { color: C.roseLight });
  b.addBoxBase(0.98, 0.055, 0.15, 0, 1.27, 0.66, "carved", { color: C.sandstoneLight });
  b.addBoxBase(0.13, 0.11, 0.14, 0, 1.17, 0.66, "carved", { color: C.sandstoneLight });
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.11, 0.22, 0.08, sx * 0.3, 0.58, 0.655, "carved", { color: C.sandstoneLight });
  }

  // Three large sculptural rathika relief panels on +X, -X, and -Z stone walls
  addRathikaPanel(b, "z", 1, "shesha");
  addRathikaPanel(b, "z", -1, "nara");
  addRathikaPanel(b, "x", -1, "gajendra");

  // Entablature frieze with dentils & overhanging cornice slab
  b.addBoxBase(1.24, 0.06, 1.24, 0, 1.38, 0, "sandstone", { color: C.roseDeep });
  for (const [axis, sign] of CARDINALS) {
    const wall: Wall = [axis, sign * 0.62, sign];
    for (const lat of [-0.42, -0.14, 0.14, 0.42] as const) {
      wallBox(b, wall, lat, 1.385, 0.045, 0.075, 0.05, 0.06, "carved", C.sandstoneWarm);
    }
  }
  b.addBoxBase(1.36, 0.075, 1.36, 0, 1.435, 0, "sandstone", { color: C.sandstoneBase });

  // 3. Broken Stump of Tower — Weathered Irregular Stonework (y = 1.51..2.35, no completed spire)
  addTrirathaTier(b, 1.51, 0.2, 1.1, 0.06, 0.54, "sandstone", C.roseDeep);
  b.addBoxBase(1.16, 0.045, 1.16, 0, 1.705, 0, "cap", { color: C.capLight });
  for (const [axis, sign] of CARDINALS) {
    const wall: Wall = [axis, sign * 0.61, sign];
    wallBox(b, wall, 0, 1.53, 0.045, 0.24, 0.14, 0.06, "carved", C.roseBase);
    wallBox(b, wall, 0, 1.55, 0.052, 0.11, 0.08, 0.025, "recess", C.recessInner, 0);
  }
  b.addBoxBase(0.92, 0.16, 0.92, 0, 1.74, 0, "sandstone", { color: C.sandstoneWeathered });
  b.addBoxBase(0.78, 0.14, 0.78, 0, 1.9, 0, "cap", { color: C.capBase });

  const stumpBlocks: readonly [number, number, number, number, number, number, number][] = [
    [0.44, 0.15, 0.36, -0.32, 1.74, 0.3, 0], [0.38, 0.14, 0.38, 0.31, 1.75, 0.28, 1],
    [0.42, 0.155, 0.34, -0.28, 1.74, -0.32, 2], [0.4, 0.15, 0.36, 0.3, 1.74, -0.3, 0],
    [0.34, 0.13, 0.28, 0.02, 1.76, 0.39, 1], [0.32, 0.14, 0.28, -0.04, 1.75, -0.38, 3],
    [0.36, 0.145, 0.34, -0.28, 1.89, 0.24, 2], [0.34, 0.14, 0.32, 0.27, 1.89, 0.22, 0],
    [0.38, 0.145, 0.32, -0.26, 1.9, -0.25, 1], [0.36, 0.155, 0.34, 0.28, 1.89, -0.24, 3],
    // Asymmetric twin-peaked jagged ruined crest & eroded central saddle (005.jpg)
    [0.36, 0.14, 0.38, -0.24, 2.04, 0.04, 0], [0.28, 0.12, 0.3, -0.26, 2.18, 0.06, 2],
    [0.19, 0.06, 0.2, -0.27, 2.29, 0.05, 3], [0.34, 0.13, 0.36, 0.25, 2.04, -0.05, 1],
    [0.25, 0.1, 0.28, 0.27, 2.16, -0.06, 3], [0.32, 0.07, 0.34, 0.0, 2.02, -0.02, 3],
  ];
  for (const [w, h, d, x, y, z, cIdx] of stumpBlocks) {
    b.addBoxBase(w, h, d, x, y, z, cIdx >= 2 ? "cap" : "sandstone", { color: DEOGARH_STUMP[cIdx], variation: 0.05 });
  }

  return b.build("deogarh");
}
