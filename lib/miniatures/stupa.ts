import type * as THREE from "three";
import { MiniatureBuilder } from "./builder";
import { MINIATURE_COLORS } from "./materials";

/**
 * Adds a segmented circular Indian stone balustrade (vedika) with upright
 * posts (thaba), double horizontal rails (suchi), and coping (ushnisha),
 * leaving clean cardinal openings where specified.
 */
function addCircularVedika(
  b: MiniatureBuilder,
  radius: number,
  yBase: number,
  height: number,
  segments: number,
  openings: readonly { center: number; halfWidth: number }[],
  postSize: number,
  railColor: number,
  copingColor: number,
): void {
  const isOpen = (angle: number): boolean => {
    for (const gap of openings) {
      let diff = Math.abs(angle - gap.center) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < gap.halfWidth) return true;
    }
    return false;
  };

  const step = (Math.PI * 2) / segments;
  const present: boolean[] = [];
  const xs: number[] = [];
  const zs: number[] = [];

  for (let i = 0; i < segments; i++) {
    const theta = i * step;
    const open = isOpen(theta);
    present.push(!open);
    const x = Math.sin(theta) * radius;
    const z = Math.cos(theta) * radius;
    xs.push(x);
    zs.push(z);

    if (!open) {
      b.addBoxBase(postSize, height, postSize * 0.85, x, yBase, z, "carved", {
        color: railColor,
        rotY: theta,
        variation: 0.03,
      });
    }
  }

  // Span double cross-rails and coping stones cleanly between adjacent posts
  const copingH = height * 0.22;
  const railH = height * 0.16;
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    if (!present[i] || !present[next]) continue;

    const dx = xs[next] - xs[i];
    const dz = zs[next] - zs[i];
    const chord = Math.hypot(dx, dz) + postSize * 0.35;
    const mx = (xs[i] + xs[next]) * 0.5;
    const mz = (zs[i] + zs[next]) * 0.5;
    // Local +X maps to (cos(rotY), 0, -sin(rotY)), aligning with (dx, dz)
    const rotY = Math.atan2(-dz, dx);

    // Lower cross-rail (suchi)
    b.addBoxBase(chord, railH, postSize * 0.52, mx, yBase + height * 0.2, mz, "carved", {
      color: railColor,
      rotY,
      variation: 0.025,
    });
    // Upper cross-rail (suchi)
    b.addBoxBase(chord, railH, postSize * 0.52, mx, yBase + height * 0.52, mz, "carved", {
      color: railColor,
      rotY,
      variation: 0.025,
    });
    // Continuous crowning coping stone (ushnisha)
    b.addBoxBase(
      chord + postSize * 0.2,
      copingH,
      postSize * 1.15,
      mx,
      yBase + height - copingH * 0.55,
      mz,
      "carved",
      {
        color: copingColor,
        rotY,
        variation: 0.025,
      },
    );
  }
}

/** Builds a smooth sculptural profile for the hemispherical stupa dome (anda). */
function createAndaProfile(): [number, number][] {
  const pts: [number, number][] = [];
  const baseR = 0.88;
  const shoulderH = 0.08;
  const domeH = 0.84;

  // Vertical basal shoulder springing cleanly from the medhi terrace
  pts.push([baseR, 0.0]);
  pts.push([baseR, shoulderH]);

  // Smooth hemispherical arc terminating in a broad flattened crown platform for the harmika
  const steps = 16;
  const maxPhi = Math.PI * 0.38; // r ≈ 0.324 at crown so square harmika corners seat cleanly
  for (let i = 1; i <= steps; i++) {
    const phi = (i / steps) * maxPhi;
    const r = baseR * Math.cos(phi);
    const y = shoulderH + domeH * Math.sin(phi);
    pts.push([r, y]);
  }

  // Subtle horizontal stone crown rim under the harmika
  const crownY = shoulderH + domeH * Math.sin(maxPhi);
  const crownR = baseR * Math.cos(maxPhi);
  pts.push([crownR * 0.95, crownY + 0.025]);
  pts.push([0.004, crownY + 0.025]);
  return pts;
}

/** Builds a smooth domed circular stone umbrella disc (chattra) profile. */
function createChattraProfile(radius: number, thickness: number): [number, number][] {
  return [
    [0.025, 0.0],
    [radius * 0.88, 0.008],
    [radius, thickness * 0.34],
    [radius * 0.96, thickness * 0.58],
    [radius * 0.58, thickness * 0.86],
    [0.025, thickness],
  ];
}

/** Subtle horizontal masonry-course shimmer across the plastered anda dome. */
function andaDomeColor(y: number): number {
  const course = Math.floor((y - 0.55) * 11);
  if (y > 1.32) return MINIATURE_COLORS.stuccoLight;
  return course % 3 === 0 ? MINIATURE_COLORS.stuccoLight : MINIATURE_COLORS.stuccoBase;
}

/**
 * Classical Indian / Gupta Stupa (Sanchi Stupa 1 & Gupta synthesis):
 * Broad circular processional plinth, outer terracotta-sandstone vedika ring
 * with cardinal openings, projecting front ceremonial stairway (+Z) with
 * flanking entrance pillars, elevated medhi drum and upper balustrade,
 * luminous hemispherical anda dome, square railed harmika with dark shadow
 * core, and bold triple-umbrella chattravali finial.
 */
export function buildStupaMiniature(): THREE.Group {
  const b = new MiniatureBuilder();

  // ---------------------------------------------------------------------------
  // 1. Broad Circular Processional Plinth (Pradakshinapatha)
  // ---------------------------------------------------------------------------
  b.addCylinderBase(1.36, 1.39, 0.085, 40, 0, 0.0, 0, "sandstone", {
    color: MINIATURE_COLORS.sandstoneMid,
    flat: false,
  });
  b.addCylinderBase(1.3, 1.31, 0.06, 40, 0, 0.085, 0, "sandstone", {
    color: MINIATURE_COLORS.sandstoneLight,
    flat: false,
  });

  // Outer carved stone balustrade (vedika) with wider +Z stair opening & 3 cardinal entries
  addCircularVedika(
    b,
    1.24,
    0.145,
    0.34,
    36,
    [
      { center: 0, halfWidth: 0.36 }, // +Z front ceremonial stair approach
      { center: Math.PI * 0.5, halfWidth: 0.13 },
      { center: Math.PI, halfWidth: 0.13 },
      { center: Math.PI * 1.5, halfWidth: 0.13 },
    ],
    0.068,
    MINIATURE_COLORS.roseBase,
    MINIATURE_COLORS.roseLight,
  );

  // Subtle square cardinal portal posts flanking the -Z, +X, -X vedika openings
  for (const angle of [Math.PI * 0.5, Math.PI, Math.PI * 1.5] as const) {
    for (const offset of [-0.145, 0.145] as const) {
      const a = angle + offset;
      const px = Math.sin(a) * 1.24;
      const pz = Math.cos(a) * 1.24;
      b.addBoxBase(0.088, 0.42, 0.088, px, 0.145, pz, "carved", {
        color: MINIATURE_COLORS.roseLight,
        rotY: a,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Elevated Circular Medhi Drum & Upper Circumambulatory Balustrade
  // ---------------------------------------------------------------------------
  const medhiProfile: [number, number][] = [
    [1.06, 0.0],
    [1.06, 0.05],
    [1.02, 0.095],
    [1.0, 0.115],
    [1.0, 0.36],
    [1.045, 0.385],
    [1.055, 0.43],
    [0.86, 0.43],
  ];
  b.addLatheBase(medhiProfile, 40, 0, 0.14, 0, "sandstone", {
    color: MINIATURE_COLORS.sandstoneBase,
    flat: false,
  });

  // Upper miniature balustrade crowning the medhi terrace rim (open at +Z stair arrival)
  addCircularVedika(
    b,
    1.01,
    0.57,
    0.165,
    32,
    [{ center: 0, halfWidth: 0.34 }],
    0.048,
    MINIATURE_COLORS.roseBase,
    MINIATURE_COLORS.sandstoneLight,
  );

  // ---------------------------------------------------------------------------
  // 3. Projecting Front Ceremonial Stairway (Sopana, facing +Z)
  // ---------------------------------------------------------------------------
  // Six stepped stone risers ascending cleanly from ground forecourt to medhi terrace
  const stepCount = 6;
  const stairWidth = 0.58;
  const stairStartZ = 1.48;
  const stairEndZ = 0.94;
  const stepH = 0.565 / stepCount;

  for (let i = 0; i < stepCount; i++) {
    const zFront = stairStartZ - (i / stepCount) * (stairStartZ - stairEndZ);
    const depth = zFront - 0.86;
    const zCenter = 0.86 + depth * 0.5;
    b.addBoxBase(
      stairWidth,
      stepH + 0.008,
      depth,
      0,
      i * stepH,
      zCenter,
      "sandstone",
      {
        color: i % 2 === 0 ? MINIATURE_COLORS.sandstoneLight : MINIATURE_COLORS.sandstoneBase,
      },
    );
  }

  // Flanking stepped balustrade cheeks framing the ceremonial stairway
  for (const sx of [-1, 1] as const) {
    // Lower forward cheek section
    b.addBoxBase(0.1, 0.36, 0.36, sx * 0.34, 0.0, 1.32, "carved", {
      color: MINIATURE_COLORS.roseBase,
    });
    // Upper rear cheek section connecting seamlessly into the medhi balustrade
    b.addBoxBase(0.1, 0.68, 0.34, sx * 0.34, 0.0, 1.06, "carved", {
      color: MINIATURE_COLORS.roseBase,
    });
    // Coping caps on the stair cheeks
    b.addBoxBase(0.125, 0.055, 0.38, sx * 0.34, 0.355, 1.32, "carved", {
      color: MINIATURE_COLORS.sandstoneLight,
    });
    b.addBoxBase(0.125, 0.055, 0.36, sx * 0.34, 0.675, 1.06, "carved", {
      color: MINIATURE_COLORS.sandstoneLight,
    });

    // Twin front threshold entrance pillars marking the ceremonial +Z axis
    b.addBoxBase(0.13, 0.52, 0.13, sx * 0.42, 0.0, 1.46, "carved", {
      color: MINIATURE_COLORS.roseLight,
    });
    b.addBoxBase(0.175, 0.06, 0.175, sx * 0.42, 0.52, 1.46, "carved", {
      color: MINIATURE_COLORS.sandstoneLight,
    });
    b.addCylinderBase(0.04, 0.065, 0.08, 10, sx * 0.42, 0.58, 1.46, "carved", {
      color: MINIATURE_COLORS.ochreGold,
      flat: false,
    });
  }

  // ---------------------------------------------------------------------------
  // 4. Monumental Hemispherical Dome (Anda)
  // ---------------------------------------------------------------------------
  b.addLatheBase(createAndaProfile(), 40, 0, 0.55, 0, "sandstone", {
    color: MINIATURE_COLORS.stuccoBase,
    flat: false,
    grain: 0.02,
    heightTint: andaDomeColor,
  });

  // ---------------------------------------------------------------------------
  // 5. Square Crown Pavilion (Harmika) with Shadow Core & Stone Railing
  // ---------------------------------------------------------------------------
  // Stepped square harmika base seated firmly into the flattened dome summit
  b.addBoxBase(0.52, 0.075, 0.52, 0, 1.385, 0, "sandstone", {
    color: MINIATURE_COLORS.sandstoneBase,
  });

  // Recessed dark interior shadow core behind the harmika railings
  b.addBoxBase(0.36, 0.21, 0.36, 0, 1.46, 0, "recess", {
    color: MINIATURE_COLORS.recessInner,
    variation: 0,
  });

  // Square carved railing around all 4 sides of the harmika (y = 1.46..1.68)
  const harmHalf = 0.235;
  const harmPostOffsets = [-harmHalf, -0.08, 0.08, harmHalf] as const;
  for (const o of harmPostOffsets) {
    // Front (+Z) & Rear (-Z) vertical railing posts
    b.addBoxBase(0.046, 0.22, 0.042, o, 1.46, harmHalf, "carved", {
      color: MINIATURE_COLORS.roseBase,
    });
    b.addBoxBase(0.046, 0.22, 0.042, o, 1.46, -harmHalf, "carved", {
      color: MINIATURE_COLORS.roseBase,
    });
  }
  for (const o of [-0.08, 0.08] as const) {
    // Left (-X) & Right (+X) intermediate posts
    b.addBoxBase(0.042, 0.22, 0.046, -harmHalf, 1.46, o, "carved", {
      color: MINIATURE_COLORS.roseBase,
    });
    b.addBoxBase(0.042, 0.22, 0.046, harmHalf, 1.46, o, "carved", {
      color: MINIATURE_COLORS.roseBase,
    });
  }
  // Horizontal harmika cross-rails on all 4 sides
  for (const ry of [1.515, 1.59] as const) {
    b.addBoxBase(0.48, 0.036, 0.032, 0, ry, harmHalf, "carved", {
      color: MINIATURE_COLORS.roseLight,
    });
    b.addBoxBase(0.48, 0.036, 0.032, 0, ry, -harmHalf, "carved", {
      color: MINIATURE_COLORS.roseLight,
    });
    b.addBoxBase(0.032, 0.036, 0.48, -harmHalf, ry, 0, "carved", {
      color: MINIATURE_COLORS.roseLight,
    });
    b.addBoxBase(0.032, 0.036, 0.48, harmHalf, ry, 0, "carved", {
      color: MINIATURE_COLORS.roseLight,
    });
  }

  // Overhanging square harmika coping cornice & stepped corbelled cap
  b.addBoxBase(0.55, 0.055, 0.55, 0, 1.675, 0, "carved", {
    color: MINIATURE_COLORS.sandstoneLight,
  });
  b.addBoxBase(0.4, 0.045, 0.4, 0, 1.73, 0, "cap", {
    color: MINIATURE_COLORS.capLight,
  });
  b.addBoxBase(0.27, 0.045, 0.27, 0, 1.775, 0, "carved", {
    color: MINIATURE_COLORS.sandstoneBase,
  });

  // ---------------------------------------------------------------------------
  // 6. Central Mast (Yashti) & Triple Umbrella Finial (Chattravali)
  // ---------------------------------------------------------------------------
  b.addCylinderBase(0.026, 0.048, 0.48, 14, 0, 1.815, 0, "carved", {
    color: MINIATURE_COLORS.roseBase,
    flat: false,
  });

  // Three diminishing domed stone umbrella discs (chattras)
  const chattras: readonly [number, number, number][] = [
    // [yBottom, radius, thickness]
    [1.9, 0.275, 0.068],
    [2.035, 0.21, 0.062],
    [2.16, 0.145, 0.056],
  ];
  for (const [cy, radius, thickness] of chattras) {
    b.addLatheBase(createChattraProfile(radius, thickness), 24, 0, cy, 0, "carved", {
      color: MINIATURE_COLORS.sandstoneLight,
      flat: false,
      variation: 0.02,
    });
  }

  // Carved lotus-bud crown finial atop the chattravali
  const finialProfile: [number, number][] = [
    [0.024, 0.0],
    [0.048, 0.025],
    [0.038, 0.06],
    [0.014, 0.095],
    [0.003, 0.115],
  ];
  b.addLatheBase(finialProfile, 14, 0, 2.21, 0, "carved", {
    color: MINIATURE_COLORS.ochreGold,
    flat: false,
  });

  return b.build("stupa");
}
