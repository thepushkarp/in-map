import * as THREE from "three";
import { hashSigned, MiniatureBuilder } from "./builder";
import { MINIATURE_COLORS as C } from "./materials";

/** Adds segmented chiseled Brahmi/Gupta script rows with sunlit lower catch-lips (+Z). */
function addChiseledRows(
  b: MiniatureBuilder,
  xCenter: number,
  yTop: number,
  zMid: number,
  maxW: number,
  rows: number,
  pitch: number,
  seed: number,
  tiltX = 0,
): void {
  const half = (rows - 1) * 0.5;
  for (let r = 0; r < rows; r++) {
    const y = yTop - r * pitch;
    // Plane tilted back by tiltX < 0 moves +Z as y decreases (r increases)
    const z = zMid - (r - half) * pitch * Math.sin(tiltX);
    const isLast = r === rows - 1;
    const span = maxW * (isLast ? 0.62 : 0.92 + hashSigned(seed + r * 5.3) * 0.06);
    const segs = isLast ? 2 : r % 2 === 0 ? 3 : 4;
    const gap = 0.032;
    let cursor = xCenter - (isLast ? maxW * 0.44 : span * 0.5);
    const endX = cursor + span;

    for (let s = 0; s < segs; s++) {
      const rem = endX - cursor;
      if (rem < 0.05) break;
      const w =
        s === segs - 1
          ? rem
          : Math.min(rem - gap, (span / segs) * (0.86 + (hashSigned(seed + r * 17 + s * 7) * 0.5 + 0.5) * 0.28));
      const cx = cursor + w * 0.5;
      b.addBoxBase(w, 0.024, 0.022, cx, y, z, "recess", { color: C.recessInner, variation: 0, rotX: tiltX });
      b.addBoxBase(w, 0.013, 0.018, cx, y - 0.014, z - 0.003, "carved", { color: C.stuccoLight, variation: 0.015, rotX: tiltX });
      cursor += w + gap;
    }
  }
}

/** Faceted sandstone boulder seated flat at y = 0, with optional dressed +Z epigraphic facet. */
function createBoulderGeo(rx: number, ry: number, rz: number, seed: number, flatZ?: number): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, 1);
  const geo = base.index ? base.toNonIndexed() : base;
  if (geo !== base) base.dispose();
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const n = 1 + hashSigned(seed + Math.round(vx * 100) * 1.13 + Math.round(vy * 100) * 2.71 + Math.round(vz * 100) * 3.89) * 0.17;
    const y = Math.max(0, (vy + 0.52) / 1.52) * ry * (0.9 + n * 0.1);
    let x = vx * rx * n;
    let z = vz * rz * n;
    if (flatZ !== undefined && z > flatZ) {
      z = flatZ - (y - ry * 0.45) * 0.1;
      x *= 0.96;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Freestanding Gupta inscribed sandstone tablet (prashasti stele):
 * stepped stone plinth, moulded border frame, arched lotus crest, dressed
 * rear relief, and seven engraved rows facing +Z.
 */
export function buildSlab(): THREE.Group {
  const b = new MiniatureBuilder();
  // Stepped socketed sandstone pedestal (pitha)
  b.addBoxBase(1.24, 0.12, 0.64, 0, 0.0, 0, "sandstone", { color: C.sandstoneMid });
  b.addBoxBase(1.04, 0.12, 0.48, 0, 0.12, 0, "sandstone", { color: C.sandstoneBase });
  b.addBoxBase(0.96, 0.055, 0.36, 0, 0.24, 0, "carved", { color: C.roseLight });

  // Upright dressed sandstone stele & rear recessed panel
  b.addBoxBase(0.9, 1.16, 0.18, 0, 0.29, 0, "sandstone", { color: C.sandstoneBase });
  b.addBoxBase(0.74, 0.96, 0.04, 0, 0.39, -0.085, "sandstone", { color: C.sandstoneMid });

  // Pale smoothed front epigraphic field & projecting moulded border fillets
  b.addBoxBase(0.74, 0.94, 0.035, 0, 0.39, 0.082, "sandstone", { color: C.stuccoLight });
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.085, 1.14, 0.075, sx * 0.415, 0.3, 0.088, "carved", { color: C.roseBase });
  }
  b.addBoxBase(0.92, 0.08, 0.08, 0, 0.31, 0.088, "carved", { color: C.roseBase });
  b.addBoxBase(0.96, 0.085, 0.095, 0, 1.35, 0.09, "carved", { color: C.sandstoneLight });

  // Arched crown crest & solar/lotus medallion boss
  b.addBoxBase(0.76, 0.1, 0.17, 0, 1.43, 0, "carved", { color: C.sandstoneBase });
  const crest = new THREE.CylinderGeometry(0.28, 0.28, 0.16, 16);
  b.addGeometry(crest, "carved", { color: C.sandstoneLight, flat: false, matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 1.49, 0) }, true);
  const boss = new THREE.CylinderGeometry(0.11, 0.13, 0.055, 14);
  b.addGeometry(boss, "carved", { color: C.ochreGold, flat: false, matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 1.54, 0.09) }, true);

  // Seven rows of incised Gupta script on the front (+Z) tablet field
  addChiseledRows(b, 0, 1.24, 0.104, 0.62, 7, 0.115, 41.7);
  return b.build("slab");
}

/**
 * Irregular natural boulder rock inscription (Girnar / Susunia aesthetic):
 * stratified sandstone boulder with flanking scree and earthy shoulder cap,
 * hand-dressed tilted +Z cartouche, auspicious emblem, and five chiseled rows.
 */
export function buildRockInscription(): THREE.Group {
  const b = new MiniatureBuilder();
  b.addGeometry(
    createBoulderGeo(1.18, 1.36, 0.9, 19.3, 0.54),
    "sandstone",
    {
      color: C.rockBuff,
      flat: true,
      grain: 0.032,
      heightTint: (y) => (y < 0.34 ? C.rockShadow : y < 0.82 ? C.rockOchre : C.rockBuff),
    },
    true,
  );

  // Grounded flanking scree rocks & subtle earthy shoulder moss
  const scree: readonly [number, number, number, number, number, number, number, number][] = [
    [0.54, 0.42, 0.44, -0.96, 0.0, 0.18, 33.1, C.rockOchre],
    [0.48, 0.34, 0.42, 0.94, 0.0, 0.1, 47.9, C.rockShadow],
    [0.64, 0.5, 0.46, -0.26, 0.0, -0.76, 61.7, C.rockShadow],
    [0.44, 0.24, 0.36, 0.44, 0.0, 0.56, 73.5, C.rockBuff],
  ];
  for (const [rx, ry, rz, x, y, z, seed, color] of scree) {
    b.addGeometry(createBoulderGeo(rx, ry, rz, seed), "sandstone", { color, flat: true, matrix: new THREE.Matrix4().makeTranslation(x, y, z) }, true);
  }
  b.addGeometry(createBoulderGeo(0.56, 0.15, 0.44, 89.2), "earth", { color: C.earthBase, flat: true, matrix: new THREE.Matrix4().makeTranslation(-0.22, 1.18, -0.18) }, true);

  // Hand-dressed tilted epigraphic cartouche chiseled into the +Z rock face
  const tilt = -0.1;
  b.addBoxBase(0.94, 0.72, 0.08, -0.02, 0.36, 0.535, "carved", { color: C.sandstoneWarm, rotX: tilt });
  b.addBoxBase(0.84, 0.62, 0.05, -0.02, 0.41, 0.565, "sandstone", { color: C.sandstoneLight, rotX: tilt });

  // Auspicious carved disc emblem & five uneven hand-chiseled inscription rows
  const emblem = new THREE.CylinderGeometry(0.068, 0.068, 0.03, 12);
  b.addGeometry(emblem, "carved", { color: C.ochreGold, flat: false, matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2 + tilt).setPosition(-0.02, 0.94, 0.568) }, true);
  addChiseledRows(b, -0.02, 0.84, 0.597, 0.72, 5, 0.095, 113.4, tilt);

  return b.build("rock_inscription");
}
