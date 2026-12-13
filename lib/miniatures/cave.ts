import * as THREE from "three";
import { hashSigned, MiniatureBuilder } from "./builder";
import { MINIATURE_COLORS } from "./materials";

const ROCK_STRATA_HEIGHTS = [0.0, 0.24, 0.56, 0.88, 1.06, 1.22, 1.48, 1.7] as const;
const ROCK_STRATA_RADII = [1.34, 1.29, 1.21, 1.15, 1.08, 1.05, 0.82, 0.52] as const;

/**
 * Generates a watertight, outward-facing faceted Vindhyan sandstone hillside
 * shell with stratified horizontal ledges and a deeply recessed vertical cave
 * excavation carved cleanly into the +Z cliff face.
 */
function createHillsideShellGeometry(): THREE.BufferGeometry {
  const segs = 32;
  const ringCount = ROCK_STRATA_HEIGHTS.length;
  const rings: THREE.Vector3[][] = [];

  for (let s = 0; s < ringCount; s++) {
    const baseY = ROCK_STRATA_HEIGHTS[s];
    const baseR = ROCK_STRATA_RADII[s];
    const t = s / (ringCount - 1);
    // Asymmetric geological peak drift toward (-X, -Z) so silhouette never reads like a cone
    const driftX = -0.18 * t * t;
    const driftZ = -0.28 * t;
    // Stratified horizontal bedding step-in modulation
    const strataStep = s % 2 === 1 && s > 0 && s < ringCount - 1 ? 0.955 : 1.0;

    const ring: THREE.Vector3[] = [];
    for (let i = 0; i < segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Broad craggy rock massing + crisp angular strata fracture
      const broadShape =
        1.0 +
        0.1 * Math.cos(theta * 2 - 0.5) +
        0.07 * Math.sin(theta * 3 + 0.8) +
        0.04 * Math.cos(theta * 5 + s * 0.7);
      const jitter = hashSigned(s * 41.3 + i * 13.7) * (s === 0 ? 0.035 : 0.055);
      const r = baseR * strataStep * (broadShape + jitter);

      let x = sinT * r * 1.08 + driftX;
      let z = cosT * r * 0.96 + driftZ;
      let y = baseY;

      // Subtle vertical bedding undulation on side/rear slopes (kept flat on ground s=0)
      if (s > 0 && s !== 4) {
        y += hashSigned(s * 19.1 + i * 29.3) * 0.035 + Math.sin(theta * 2 + 0.4) * 0.025 * t;
      }

      // Identify the front +Z quarried cliff zone vs the excavated cave mouth
      const isCaveMouthSector = i <= 2 || i >= segs - 2; // |theta| <= 22.5 deg
      const isCliffCheekSector = i === 3 || i === segs - 3; // +-33.75 deg

      if (isCaveMouthSector) {
        // Keep vertical cave mouth edges aligned cleanly along X
        const mouthFrac = i <= 2 ? i / 2 : (i - segs) / 2; // -1, -0.5, 0, +0.5, +1
        x = mouthFrac * 0.58;
        if (s <= 4) {
          // Deeply excavated physical cavity recessed inside the living rock
          z = -0.22;
          y = baseY;
        } else if (s === 5) {
          // Overhanging natural cliff brow projecting above the carved entablature
          z = 0.58 + hashSigned(i * 7.3 + 5) * 0.035;
          y = 1.24 + hashSigned(i * 11.7 + 3) * 0.02;
        } else {
          // Sloping terraced escarpment receding above the brow
          z = Math.min(z, 0.46 - (s - 5) * 0.24);
        }
      } else if (isCliffCheekSector && s <= 5) {
        // Quarried vertical sandstone cheeks framing the carved veranda
        const side = i === 3 ? 1 : -1;
        x = side * (0.76 + (s === 0 ? 0.08 : 0.02) + hashSigned(s * 17 + i) * 0.025);
        z = 0.58 + (s === 5 ? 0.05 : 0) + hashSigned(s * 23 + i) * 0.03;
      }

      ring.push(new THREE.Vector3(x, y, z));
    }
    rings.push(ring);
  }

  const positions: number[] = [];
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  // Side strata wall quads (verified outward CCW winding)
  for (let s = 0; s < ringCount - 1; s++) {
    const r0 = rings[s];
    const r1 = rings[s + 1];
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      const v00 = r0[i];
      const v01 = r0[next];
      const v10 = r1[i];
      const v11 = r1[next];
      pushTri(v00, v01, v11);
      pushTri(v00, v11, v10);
    }
  }

  // Asymmetric rocky summit cap (outward +Y winding)
  const topRing = rings[ringCount - 1];
  const topCenter = new THREE.Vector3(-0.18, 1.84, -0.28);
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    pushTri(topRing[i], topRing[next], topCenter);
  }

  // Ground closure cap at y = 0 (outward -Y winding)
  const botRing = rings[0];
  const botCenter = new THREE.Vector3(0, 0, -0.1);
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    pushTri(botRing[i], botCenter, botRing[next]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a faceted sandstone boulder or strata outcrop flattened at y = 0
 * so it sits flush on ground or cliff ledges with zero floating edges.
 */
function createRockOutcropGeometry(
  rx: number,
  ry: number,
  rz: number,
  seed: number,
): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, 1);
  const nonIndexed = base.index ? base.toNonIndexed() : base;
  if (nonIndexed !== base) {
    base.dispose();
  }

  const pos = nonIndexed.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    // Deterministic displacement keyed to quantized direction so shared corners stay welded!
    const qx = Math.round(vx * 100);
    const qy = Math.round(vy * 100);
    const qz = Math.round(vz * 100);
    const n = 1 + hashSigned(seed + qx * 1.13 + qy * 2.71 + qz * 3.89) * 0.16;
    const ny = Math.max(0, (vy + 0.55) / 1.55); // flatten bottom cleanly at y = 0
    pos.setXYZ(i, vx * rx * n, ny * ry * (0.9 + n * 0.1), vz * rz * n);
  }
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/** Stratified Vindhyan sandstone color ramp by vertical elevation. */
function rockStrataColor(y: number, x: number, z: number): number {
  const wave = Math.sin(x * 2.1 + z * 1.7) * 0.05;
  const h = y + wave;
  if (h < 0.28) return MINIATURE_COLORS.rockShadow;
  if (h < 0.58) return MINIATURE_COLORS.rockOchre;
  if (h < 0.88) return MINIATURE_COLORS.rockBuff;
  if (h < 1.08) return MINIATURE_COLORS.rockShadow; // dark horizontal strata seam
  if (h < 1.38) return MINIATURE_COLORS.rockSunlit;
  if (h < 1.58) return MINIATURE_COLORS.rockBuff;
  return MINIATURE_COLORS.rockSunlit;
}

/** Adds a sturdy Gupta rock-cut veranda pillar (Udayagiri / Ajanta proportions). */
function addRockCutPillar(
  b: MiniatureBuilder,
  x: number,
  z: number,
  engaged: boolean,
): void {
  const w = engaged ? 0.14 : 0.16;
  // Rock-cut square base block
  b.addBoxBase(w + 0.025, 0.24, w + 0.025, x, 0.22, z, "carved", {
    color: MINIATURE_COLORS.sandstoneMid,
  });
  // Chamfered octagonal mid-shaft
  b.addCylinderBase(
    engaged ? 0.068 : 0.078,
    engaged ? 0.072 : 0.082,
    0.34,
    8,
    x,
    0.455,
    z,
    "carved",
    {
      color: MINIATURE_COLORS.sandstoneBase,
      flat: true,
      rotY: Math.PI / 8,
    },
  );
  // Square upper neck block + cushion/vase ring
  b.addBoxBase(w, 0.12, w, x, 0.79, z, "carved", {
    color: MINIATURE_COLORS.sandstoneLight,
  });
  // Wide Gupta bracket capital (potika) supporting the rock-cut beam
  b.addBoxBase(engaged ? 0.2 : 0.28, 0.095, w + 0.05, x, 0.905, z, "carved", {
    color: MINIATURE_COLORS.sandstoneWarm,
  });
}

/**
 * Rock-cut Gupta cave sanctuary (Udayagiri / Ajanta / Bagh aesthetic):
 * Asymmetric stratified Vindhyan sandstone hillside modeled from all sides,
 * weathered ledges and restrained hillside earth cap, quarried vertical cliff
 * face with overhanging brow, carved Gupta pillared veranda, and deep dark
 * excavated rock-cut chamber facing +Z.
 */
export function buildCaveMiniature(): THREE.Group {
  const b = new MiniatureBuilder();

  // ---------------------------------------------------------------------------
  // 1. Stratified Rocky Sandstone Hillside Shell (with true 3D front cavity)
  // ---------------------------------------------------------------------------
  const hillGeo = createHillsideShellGeometry();
  b.addGeometry(
    hillGeo,
    "sandstone",
    {
      color: MINIATURE_COLORS.rockBuff,
      flat: true,
      variation: 0.015,
      grain: 0.03,
      heightTint: rockStrataColor,
    },
    true,
  );

  // Overhanging weathered strata cap ledge above the carved cave brow
  const browCap = createRockOutcropGeometry(0.92, 0.28, 0.42, 71.3);
  const browMat = new THREE.Matrix4().makeTranslation(-0.04, 1.18, 0.36);
  b.addGeometry(
    browCap,
    "cap",
    {
      color: MINIATURE_COLORS.capLight,
      flat: true,
      variation: 0.03,
      matrix: browMat,
    },
    true,
  );

  // Flanking craggy rock outcrops & grounded scree boulders around sides/rear
  const outcrops: readonly [number, number, number, number, number, number, number, number][] = [
    // [rx, ry, rz, x, y, z, seed, color]
    [0.42, 0.76, 0.42, -1.08, 0.0, 0.46, 11.2, MINIATURE_COLORS.rockOchre],
    [0.36, 0.68, 0.38, 1.14, 0.0, 0.42, 23.7, MINIATURE_COLORS.rockBuff],
    [0.48, 0.42, 0.36, -1.26, 0.0, 0.08, 31.4, MINIATURE_COLORS.rockShadow],
    [0.42, 0.38, 0.4, 1.24, 0.0, -0.14, 43.9, MINIATURE_COLORS.rockOchre],
    [0.54, 0.46, 0.42, -0.58, 0.0, -1.08, 59.1, MINIATURE_COLORS.rockShadow],
    [0.46, 0.34, 0.38, 0.62, 0.0, -1.04, 67.5, MINIATURE_COLORS.rockOchre],
    [0.32, 0.24, 0.26, -0.98, 0.0, 0.86, 83.2, MINIATURE_COLORS.rockBuff],
    [0.3, 0.22, 0.24, 1.04, 0.0, 0.82, 97.6, MINIATURE_COLORS.rockShadow],
  ];
  for (const [rx, ry, rz, x, y, z, seed, color] of outcrops) {
    const geo = createRockOutcropGeometry(rx, ry, rz, seed);
    const matrix = new THREE.Matrix4().makeTranslation(x, y, z);
    b.addGeometry(geo, "sandstone", { color, flat: true, variation: 0.035, matrix }, true);
  }

  // Restrained hand-painted dry hillside earth / olive-ochre scrub cap on upper slopes
  const earthPatches: readonly [number, number, number, number, number, number, number][] = [
    [0.54, 0.16, 0.48, -0.22, 1.66, -0.34, 109.4],
    [0.44, 0.14, 0.4, 0.34, 1.44, -0.46, 121.8],
    [0.4, 0.13, 0.34, -0.66, 1.28, -0.18, 137.2],
  ];
  for (const [rx, ry, rz, x, y, z, seed] of earthPatches) {
    const geo = createRockOutcropGeometry(rx, ry, rz, seed);
    const matrix = new THREE.Matrix4().makeTranslation(x, y, z);
    b.addGeometry(
      geo,
      "earth",
      {
        color: MINIATURE_COLORS.earthBase,
        flat: true,
        variation: 0.04,
        matrix,
      },
      true,
    );
  }

  // ---------------------------------------------------------------------------
  // 2. Deep Excavated Dark Rock-Cut Sanctuary Chamber & Inner Sanctum Recess
  // ---------------------------------------------------------------------------
  // Outer veranda shadow floor, ceiling, side reveals & rear veranda wall
  b.addBoxBase(1.26, 0.08, 0.72, 0, 0.16, 0.14, "recess", {
    color: MINIATURE_COLORS.recessInner,
    variation: 0,
  });
  b.addBoxBase(1.28, 0.08, 0.72, 0, 1.0, 0.14, "recess", {
    color: MINIATURE_COLORS.recessDeep,
    variation: 0,
  });
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.08, 0.88, 0.72, sx * 0.62, 0.18, 0.14, "recess", {
      color: MINIATURE_COLORS.recessInner,
      variation: 0,
    });
  }
  // Rear shadowed veranda wall framing a deeper central sanctum doorway
  b.addBoxBase(0.36, 0.86, 0.1, -0.44, 0.18, -0.14, "recess", {
    color: MINIATURE_COLORS.recessInner,
    variation: 0,
  });
  b.addBoxBase(0.36, 0.86, 0.1, 0.44, 0.18, -0.14, "recess", {
    color: MINIATURE_COLORS.recessInner,
    variation: 0,
  });
  b.addBoxBase(1.24, 0.2, 0.1, 0, 0.86, -0.14, "recess", {
    color: MINIATURE_COLORS.recessInner,
    variation: 0,
  });
  // Deepest inner sanctum backdrop (ultra-dark recess for strong 3/4 depth)
  b.addBoxBase(0.6, 0.76, 0.08, 0, 0.18, -0.24, "recess", {
    color: MINIATURE_COLORS.recessDeep,
    variation: 0,
    groundAo: 0,
    reliefShade: 0,
  });

  // ---------------------------------------------------------------------------
  // 3. Carved Gupta Rock-Cut Facade: Pillars, Brow Entablature & Votive Niche
  // ---------------------------------------------------------------------------
  // Two freestanding rock-cut veranda pillars + two engaged cheek pilasters
  addRockCutPillar(b, -0.24, 0.46, false);
  addRockCutPillar(b, 0.24, 0.46, false);
  addRockCutPillar(b, -0.62, 0.46, true);
  addRockCutPillar(b, 0.62, 0.46, true);

  // Carved rock-cut architrave beam & overhanging kapota brow cornice
  b.addBoxBase(1.48, 0.1, 0.26, 0, 0.995, 0.46, "carved", {
    color: MINIATURE_COLORS.sandstoneBase,
  });
  b.addBoxBase(1.56, 0.085, 0.34, 0, 1.09, 0.5, "carved", {
    color: MINIATURE_COLORS.sandstoneLight,
  });
  b.addBoxBase(1.52, 0.055, 0.28, 0, 1.17, 0.47, "cap", {
    color: MINIATURE_COLORS.capBase,
  });

  // Three sculpted miniature gavaksha (chaitya horseshoe dormer arch) motifs along the frieze
  for (const gx of [-0.42, 0, 0.42] as const) {
    const archGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.07, 14);
    const archMat = new THREE.Matrix4()
      .makeRotationX(Math.PI / 2)
      .setPosition(gx, 1.135, 0.655);
    b.addGeometry(
      archGeo,
      "carved",
      {
        color: MINIATURE_COLORS.sandstoneLight,
        flat: false,
        matrix: archMat,
      },
      true,
    );
    // Crisp dark dormer arch recess pocket facing +Z
    const pocketGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.04, 12);
    const pocketMat = new THREE.Matrix4()
      .makeRotationX(Math.PI / 2)
      .setPosition(gx, 1.13, 0.682);
    b.addGeometry(
      pocketGeo,
      "recess",
      {
        color: MINIATURE_COLORS.recessDeep,
        flat: false,
        variation: 0,
        matrix: pocketMat,
      },
      true,
    );
  }

  // Secondary carved rock-cut votive niche on the exposed right cliff cheek (Udayagiri motif)
  b.addBoxBase(0.22, 0.34, 0.09, 0.79, 0.36, 0.615, "carved", {
    color: MINIATURE_COLORS.sandstoneBase,
  });
  b.addBoxBase(0.26, 0.05, 0.12, 0.79, 0.69, 0.63, "carved", {
    color: MINIATURE_COLORS.sandstoneLight,
  });
  b.addBoxBase(0.13, 0.22, 0.06, 0.79, 0.41, 0.642, "recess", {
    color: MINIATURE_COLORS.recessDeep,
    variation: 0,
  });

  // ---------------------------------------------------------------------------
  // 4. Quarried Bedrock Forecourt Apron & Cut Entrance Steps (+Z)
  // ---------------------------------------------------------------------------
  // Broad cut sandstone bedrock shelf grounding the front forecourt
  b.addBoxBase(2.14, 0.1, 0.64, 0, 0.0, 0.68, "sandstone", {
    color: MINIATURE_COLORS.rockOchre,
  });
  b.addBoxBase(1.64, 0.085, 0.46, 0, 0.095, 0.56, "sandstone", {
    color: MINIATURE_COLORS.sandstoneMid,
  });
  // Veranda threshold plinth
  b.addBoxBase(1.42, 0.065, 0.34, 0, 0.175, 0.48, "carved", {
    color: MINIATURE_COLORS.sandstoneBase,
  });
  // Two crisp rock-cut entrance steps projecting forward toward +Z
  b.addBoxBase(0.96, 0.095, 0.24, 0, 0.0, 1.02, "carved", {
    color: MINIATURE_COLORS.sandstoneMid,
  });
  b.addBoxBase(0.84, 0.09, 0.18, 0, 0.095, 0.92, "carved", {
    color: MINIATURE_COLORS.sandstoneLight,
  });

  return b.build("cave");
}
