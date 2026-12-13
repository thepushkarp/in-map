import type * as THREE from "three";
import { hashSigned, MiniatureBuilder } from "./builder";
import { MINIATURE_COLORS } from "./materials";

const ASHLAR_SWATCHES = [
  MINIATURE_COLORS.sandstoneBase,
  MINIATURE_COLORS.sandstoneLight,
  MINIATURE_COLORS.sandstoneWarm,
  MINIATURE_COLORS.sandstoneMid,
  MINIATURE_COLORS.sandstoneWeathered,
] as const;

/** Bell-shaped inverted-lotus Gupta capital profile (radius, local y from 0..0.24). */
const BELL_CAPITAL_PROFILE: readonly [number, number][] = [
  [0.106, 0.0],
  [0.118, 0.018],
  [0.102, 0.036],
  [0.128, 0.072],
  [0.136, 0.112],
  [0.124, 0.148],
  [0.104, 0.172],
  [0.122, 0.194],
  [0.146, 0.222],
  [0.148, 0.24],
];

/**
 * Adds a staggered running-bond ashlar stone wall face along X or Z so the
 * masonry slab courses catch warm edge highlights from every viewing angle.
 */
function addAshlarCourses(
  b: MiniatureBuilder,
  axis: "x" | "z",
  faceCoord: number,
  outwardSign: 1 | -1,
  spanMin: number,
  spanMax: number,
  yStart: number,
  yEnd: number,
  courses: number,
  seedBase: number,
): void {
  const courseH = (yEnd - yStart) / courses;
  const totalSpan = spanMax - spanMin;

  for (let row = 0; row < courses; row++) {
    const y0 = yStart + row * courseH;
    const h = courseH - 0.012;
    const blockCount = row % 2 === 0 ? 4 : 5;
    const stagger = row % 2 === 0 ? 0 : totalSpan / (blockCount * 2.4);

    let cursor = spanMin;
    for (let col = 0; col < blockCount; col++) {
      const seed = seedBase + row * 19.3 + col * 7.1;
      const remaining = spanMax - cursor;
      if (remaining < 0.1) break;

      const nominalW =
        col === 0 && stagger > 0
          ? stagger
          : col === blockCount - 1
            ? remaining
            : (totalSpan / blockCount) * (1 + hashSigned(seed) * 0.18);
      const blockSpan = Math.min(remaining, Math.max(0.16, nominalW));
      const drawnSpan = Math.max(0.08, blockSpan - 0.014);
      const centerSpan = cursor + blockSpan * 0.5;

      // Subtle authentic dressed-stone protrusion depth variation
      const thickness = 0.056 + (hashSigned(seed * 2.3) * 0.5 + 0.5) * 0.026;
      const color =
        ASHLAR_SWATCHES[
          Math.abs(Math.floor((hashSigned(seed * 4.7) * 0.5 + 0.5) * ASHLAR_SWATCHES.length)) %
            ASHLAR_SWATCHES.length
        ];

      if (axis === "z") {
        // Wall running along Z (left/right sanctuary walls)
        const cx = faceCoord + outwardSign * (thickness * 0.5 - 0.02);
        b.addBoxBase(thickness, h, drawnSpan, cx, y0 + 0.005, centerSpan, "sandstone", {
          color,
          variation: 0.045,
        });
      } else {
        // Wall running along X (rear/front sanctuary walls)
        const cz = faceCoord + outwardSign * (thickness * 0.5 - 0.02);
        b.addBoxBase(drawnSpan, h, thickness, centerSpan, y0 + 0.005, cz, "sandstone", {
          color,
          variation: 0.045,
        });
      }

      cursor += blockSpan;
    }
  }
}

/**
 * Adds a classical Gupta Sanchi Temple 17 column:
 * square lower shaft -> chamfer -> octagonal shaft -> inverted-lotus bell capital
 * -> flaring square abacus -> sculpted addorsed four-lion capital block.
 */
function addGuptaColumn(
  b: MiniatureBuilder,
  x: number,
  z: number,
  engaged: boolean,
): void {
  const shaftW = engaged ? 0.21 : 0.24;

  // Low plinth foot pad
  b.addBoxBase(shaftW + 0.04, 0.045, shaftW + 0.04, x, 0.4, z, "sandstone", {
    color: MINIATURE_COLORS.sandstoneMid,
    variation: 0.025,
  });

  // Square lower shaft block in warm rosy-buff sandstone (as seen in 001.jpg)
  b.addBoxBase(shaftW, 0.46, shaftW, x, 0.44, z, "carved", {
    color: MINIATURE_COLORS.roseBase,
    variation: 0.03,
  });

  // Chamfered square-to-octagonal transition collar
  b.addCylinderBase(
    engaged ? 0.105 : 0.118,
    engaged ? 0.132 : 0.148,
    0.065,
    8,
    x,
    0.895,
    z,
    "carved",
    {
      color: MINIATURE_COLORS.roseLight,
      flat: true,
      rotY: Math.PI / 8,
      variation: 0.025,
    },
  );

  // Octagonal middle shaft
  b.addCylinderBase(
    engaged ? 0.102 : 0.115,
    engaged ? 0.105 : 0.118,
    0.245,
    8,
    x,
    0.958,
    z,
    "carved",
    {
      color: MINIATURE_COLORS.roseBase,
      flat: true,
      rotY: Math.PI / 8,
      variation: 0.03,
    },
  );

  // Turned 16-sided inverted-lotus bell capital (ghata-pallava / bell necking)
  const scaleBell = engaged ? 0.9 : 1.0;
  const bellPts: [number, number][] = BELL_CAPITAL_PROFILE.map(([r, y]) => [
    r * scaleBell,
    y,
  ]);
  b.addLatheBase(bellPts, 16, x, 1.2, z, "carved", {
    color: MINIATURE_COLORS.roseLight,
    flat: false,
    variation: 0.025,
  });

  // Stepped square overhanging abacus (phalaka) in lighter buff sandstone
  const abacusW = engaged ? 0.3 : 0.35;
  b.addBoxBase(abacusW - 0.07, 0.035, abacusW - 0.07, x, 1.438, z, "carved", {
    color: MINIATURE_COLORS.sandstoneWarm,
    variation: 0.02,
  });
  b.addBoxBase(abacusW, 0.052, abacusW, x, 1.47, z, "carved", {
    color: MINIATURE_COLORS.sandstoneLight,
    variation: 0.025,
  });

  // Sculpted addorsed four-lion capital block (simha-shirsha) above abacus
  const coreW = engaged ? 0.22 : 0.26;
  b.addBoxBase(coreW, 0.175, coreW, x, 1.52, z, "carved", {
    color: MINIATURE_COLORS.sandstoneBase,
    variation: 0.03,
  });

  // Four corner seated-lion sculptural silhouettes (haunch + chest/mane crest)
  const lionOffset = engaged ? 0.095 : 0.115;
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const lx = x + sx * lionOffset;
      const lz = z + sz * lionOffset;
      // Haunch & forelegs mass
      b.addBoxBase(0.1, 0.095, 0.1, lx, 1.522, lz, "carved", {
        color: MINIATURE_COLORS.sandstoneLight,
        variation: 0.035,
      });
      // Raised chest & lion head / mane block
      b.addBoxBase(
        0.092,
        0.088,
        0.092,
        lx + sx * 0.012,
        1.612,
        lz + sz * 0.012,
        "carved",
        {
          color: MINIATURE_COLORS.sandstoneBase,
          variation: 0.035,
        },
      );
    }
  }

  // Upper load cushion block meeting the architrave beam cleanly
  const padW = engaged ? 0.26 : 0.31;
  b.addBoxBase(padW, 0.035, padW, x, 1.69, z, "sandstone", {
    color: MINIATURE_COLORS.sandstoneWeathered,
    variation: 0.02,
  });
}

/** Adds a protruding carved stone roof waterspout (pranala) along ±X. */
function addWaterspout(
  b: MiniatureBuilder,
  side: -1 | 1,
  wallEdgeX: number,
  yBottom: number,
  z: number,
): void {
  const length = 0.26;
  const cx = wallEdgeX + side * (length * 0.5 - 0.04);
  // Lower sandstone body
  b.addBoxBase(length, 0.088, 0.135, cx, yBottom, z, "sandstone", {
    color: MINIATURE_COLORS.sandstoneBase,
    variation: 0.03,
  });
  // Carved honey-sandstone side channel curbs & recessed drainage trough
  b.addBoxBase(length + 0.015, 0.022, 0.082, cx + side * 0.004, yBottom + 0.084, z, "sandstone", {
    color: MINIATURE_COLORS.sandstoneWeathered,
    variation: 0.02,
  });
  for (const sz of [-1, 1] as const) {
    b.addBoxBase(
      length + 0.02,
      0.036,
      0.032,
      cx + side * 0.006,
      yBottom + 0.084,
      z + sz * 0.054,
      "sandstone",
      {
        color: MINIATURE_COLORS.sandstoneLight,
        variation: 0.025,
      },
    );
  }
}

/**
 * Sanchi Temple 17 (early 5th c. CE, ref: public/sites/001.jpg):
 * Flat-roofed ashlar sandstone sanctuary with weathered slab coping and stone
 * waterspouts, stepping down to a lower-roofed projecting four-column porch
 * with square-to-octagonal shafts, bell capitals, lion capitals, and carved
 * Gupta doorway opening into a deep shadowed sanctum.
 */
export function buildSanchiMiniature(): THREE.Group {
  const b = new MiniatureBuilder();

  // ---------------------------------------------------------------------------
  // 1. Stepped Moulded Plinth (Adhishthana) & Front Steps (+Z)
  // ---------------------------------------------------------------------------
  // Lowest broad footing core + perimeter stone curb blocks (y = 0.00..0.115)
  b.addBoxBase(2.56, 0.115, 2.9, 0, 0, 0.07, "sandstone", {
    color: MINIATURE_COLORS.sandstoneWeathered,
    variation: 0.02,
  });
  addAshlarCourses(b, "z", -1.29, -1, -1.38, 1.52, 0.0, 0.115, 1, 11);
  addAshlarCourses(b, "z", 1.29, 1, -1.38, 1.52, 0.0, 0.115, 1, 23);
  addAshlarCourses(b, "x", -1.38, -1, -1.29, 1.29, 0.0, 0.115, 1, 37);
  addAshlarCourses(b, "x", 1.52, 1, -1.29, 1.29, 0.0, 0.115, 1, 49);

  // Recessed middle plinth band (y = 0.115..0.225)
  b.addBoxBase(2.4, 0.11, 2.76, 0, 0.115, 0.07, "sandstone", {
    color: MINIATURE_COLORS.sandstoneMid,
    variation: 0.025,
  });

  // Projecting upper plinth moulding / kapota ledge (y = 0.225..0.335)
  b.addBoxBase(2.48, 0.11, 2.84, 0, 0.225, 0.07, "sandstone", {
    color: MINIATURE_COLORS.sandstoneBase,
    variation: 0.025,
  });

  // Floor deck slab supporting sanctuary walls & porch columns (y = 0.335..0.405)
  b.addBoxBase(2.3, 0.07, 2.66, 0, 0.335, 0.08, "sandstone", {
    color: MINIATURE_COLORS.sandstoneLight,
    variation: 0.02,
  });

  // Front entrance steps (+Z) with flanking low curb blocks
  b.addBoxBase(1.1, 0.135, 0.38, 0, 0.0, 1.66, "sandstone", {
    color: MINIATURE_COLORS.sandstoneMid,
  });
  b.addBoxBase(1.02, 0.13, 0.25, 0, 0.135, 1.6, "sandstone", {
    color: MINIATURE_COLORS.sandstoneBase,
  });
  b.addBoxBase(0.94, 0.125, 0.14, 0, 0.265, 1.54, "sandstone", {
    color: MINIATURE_COLORS.sandstoneLight,
  });
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.14, 0.25, 0.36, sx * 0.61, 0.0, 1.65, "sandstone", {
      color: MINIATURE_COLORS.sandstoneWeathered,
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Square Sanctuary (Garbhagriha) with Ashlar Masonry & Open Recessed Sanctum
  // ---------------------------------------------------------------------------
  // Inner solid core split around the recessed sanctuary doorway cavity
  // Rear solid mass (z = -1.12..-0.34)
  b.addBoxBase(1.98, 1.52, 0.78, 0, 0.405, -0.73, "sandstone", {
    color: MINIATURE_COLORS.sandstoneWeathered,
    variation: 0.015,
  });
  // Left & right sanctuary front piers (z = -0.36..+0.20)
  b.addBoxBase(0.65, 1.52, 0.56, -0.665, 0.405, -0.08, "sandstone", {
    color: MINIATURE_COLORS.sandstoneWeathered,
    variation: 0.015,
  });
  b.addBoxBase(0.65, 1.52, 0.56, 0.665, 0.405, -0.08, "sandstone", {
    color: MINIATURE_COLORS.sandstoneWeathered,
    variation: 0.015,
  });
  // Upper wall core above the doorway lintel (y = 1.46..1.925)
  b.addBoxBase(1.98, 0.465, 0.56, 0, 1.46, -0.08, "sandstone", {
    color: MINIATURE_COLORS.sandstoneWeathered,
    variation: 0.015,
  });

  // Deep dark recessed interior sanctum lining (genuine 3D doorway cavity)
  b.addBoxBase(0.68, 1.04, 0.06, 0, 0.42, -0.33, "recess", {
    color: MINIATURE_COLORS.recessDeep,
    variation: 0,
  });
  b.addBoxBase(0.05, 1.04, 0.58, -0.335, 0.42, -0.06, "recess", {
    color: MINIATURE_COLORS.recessInner,
    variation: 0,
  });
  b.addBoxBase(0.05, 1.04, 0.58, 0.335, 0.42, -0.06, "recess", {
    color: MINIATURE_COLORS.recessInner,
    variation: 0,
  });
  b.addBoxBase(0.68, 0.05, 0.58, 0, 1.42, -0.06, "recess", {
    color: MINIATURE_COLORS.recessDeep,
    variation: 0,
  });
  b.addBoxBase(0.68, 0.06, 0.58, 0, 0.4, -0.06, "recess", {
    color: MINIATURE_COLORS.recessInner,
    variation: 0,
  });

  // Running-bond ashlar stone slab courses on left (-X), right (+X), rear (-Z)
  addAshlarCourses(b, "z", -1.0, -1, -1.14, 0.22, 0.405, 1.925, 8, 101);
  addAshlarCourses(b, "z", 1.0, 1, -1.14, 0.22, 0.405, 1.925, 8, 211);
  addAshlarCourses(b, "x", -1.13, -1, -1.01, 1.01, 0.405, 1.925, 8, 307);

  // Front sanctuary wall masonry piers flanking the doorway + upper wall above porch
  addAshlarCourses(b, "x", 0.21, 1, -1.0, -0.44, 0.405, 1.925, 8, 401);
  addAshlarCourses(b, "x", 0.21, 1, 0.44, 1.0, 0.405, 1.925, 8, 457);
  addAshlarCourses(b, "x", 0.21, 1, -0.45, 0.45, 1.64, 1.925, 2, 509);

  // Carved Gupta stepped doorway frame (dvara) with overhanging T-shaped lintel
  b.addBoxBase(0.92, 0.065, 0.16, 0, 0.405, 0.25, "carved", {
    color: MINIATURE_COLORS.sandstoneMid,
  });
  for (const sx of [-1, 1] as const) {
    // Outer carved jamb
    b.addBoxBase(0.11, 1.08, 0.13, sx * 0.425, 0.455, 0.25, "carved", {
      color: MINIATURE_COLORS.roseLight,
    });
    // Inner recessed jamb
    b.addBoxBase(0.075, 1.01, 0.11, sx * 0.355, 0.455, 0.225, "carved", {
      color: MINIATURE_COLORS.roseBase,
    });
  }
  // Overhanging Gupta T-lintel (uttaranga) & cornice band
  b.addBoxBase(1.16, 0.125, 0.15, 0, 1.465, 0.26, "carved", {
    color: MINIATURE_COLORS.roseLight,
  });
  b.addBoxBase(1.22, 0.06, 0.18, 0, 1.588, 0.275, "carved", {
    color: MINIATURE_COLORS.sandstoneLight,
  });

  // ---------------------------------------------------------------------------
  // 3. Higher Flat Sanctuary Roof, Slab Cornice & Stone Waterspouts
  // ---------------------------------------------------------------------------
  // Recessed shadow frieze groove
  b.addBoxBase(2.04, 0.085, 1.38, 0, 1.925, -0.46, "sandstone", {
    color: MINIATURE_COLORS.sandstoneWeathered,
  });
  // Lower stepped cornice moulding
  b.addBoxBase(2.22, 0.095, 1.54, 0, 2.008, -0.46, "sandstone", {
    color: MINIATURE_COLORS.sandstoneBase,
  });
  // Continuous recessed stone bedding under the upper honey-sandstone roof slabs
  b.addBoxBase(2.26, 0.08, 1.56, 0, 2.1, -0.46, "sandstone", {
    color: MINIATURE_COLORS.sandstoneMid,
    variation: 0.02,
  });
  // Articulated thick fitted honey-sandstone roof slabs (4 courses along Z, split into 2 wide slabs)
  const sanctSlabCount = 4;
  const sanctSlabDepth = 1.62 / sanctSlabCount;
  const roofSwatches = [
    MINIATURE_COLORS.sandstoneLight,
    MINIATURE_COLORS.stuccoBase,
    MINIATURE_COLORS.sandstoneBase,
    MINIATURE_COLORS.sandstoneWarm,
  ] as const;
  for (let i = 0; i < sanctSlabCount; i++) {
    const zc = -1.27 + (i + 0.5) * sanctSlabDepth;
    const splitX = i % 2 === 0 ? 0.14 : -0.14;
    const leftW = 1.16 + splitX - 0.014;
    const rightW = 1.16 - splitX - 0.014;
    const slabH = 0.138 + (i % 2 === 0 ? 0.008 : 0);
    b.addBoxBase(
      leftW,
      slabH,
      sanctSlabDepth - 0.024,
      -1.16 + leftW * 0.5,
      2.13,
      zc,
      "sandstone",
      {
        color: roofSwatches[i % roofSwatches.length],
        variation: 0.035,
      },
    );
    b.addBoxBase(
      rightW,
      slabH,
      sanctSlabDepth - 0.024,
      1.16 - rightW * 0.5,
      2.13,
      zc,
      "sandstone",
      {
        color: roofSwatches[(i + 2) % roofSwatches.length],
        variation: 0.035,
      },
    );
  }
  // Raised honey-sandstone slab joint battens & perimeter weather coping rim
  for (let i = 1; i < sanctSlabCount; i++) {
    const zJoint = -1.27 + i * sanctSlabDepth;
    b.addBoxBase(2.14, 0.038, 0.068, 0, 2.265, zJoint, "carved", {
      color: MINIATURE_COLORS.sandstoneLight,
      variation: 0.025,
    });
  }
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.11, 0.048, 1.56, sx * 1.09, 2.265, -0.46, "sandstone", {
      color: MINIATURE_COLORS.sandstoneWarm,
      variation: 0.03,
    });
  }
  b.addBoxBase(2.26, 0.048, 0.11, 0, 2.265, -1.2, "sandstone", {
    color: MINIATURE_COLORS.sandstoneMid,
    variation: 0.025,
  });
  b.addBoxBase(2.26, 0.048, 0.11, 0, 2.265, 0.28, "sandstone", {
    color: MINIATURE_COLORS.sandstoneLight,
    variation: 0.025,
  });
  // Protruding sanctuary stone waterspouts along both side roof eaves
  for (const side of [-1, 1] as const) {
    addWaterspout(b, side, side * 1.15, 2.085, -0.94);
    addWaterspout(b, side, side * 1.15, 2.085, -0.02);
  }

  // ---------------------------------------------------------------------------
  // 4. Four-Column Projecting Porch (Mandapa) & Lower Flat Roof
  // ---------------------------------------------------------------------------
  // Authentic Sanchi 17 column layout: wider central bay framing the doorway
  const frontColumnXs = [-0.9, -0.36, 0.36, 0.9] as const;
  for (const cx of frontColumnXs) {
    addGuptaColumn(b, cx, 1.22, false);
  }
  // Two engaged rear pilasters tucked against the sanctuary front wall
  addGuptaColumn(b, -0.9, 0.3, true);
  addGuptaColumn(b, 0.9, 0.3, true);

  // Porch architrave beams spanning the four front capitals & returning to sanctuary
  b.addBoxBase(2.2, 0.13, 0.32, 0, 1.72, 1.22, "carved", {
    color: MINIATURE_COLORS.sandstoneBase,
    variation: 0.025,
  });
  // Side return beams connecting outer front capitals to rear engaged pilasters
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.28, 0.13, 1.0, sx * 0.9, 1.72, 0.72, "carved", {
      color: MINIATURE_COLORS.sandstoneBase,
      variation: 0.025,
    });
    // Inner longitudinal ceiling beams over the central porch bay
    b.addBoxBase(0.18, 0.1, 0.96, sx * 0.36, 1.745, 0.72, "sandstone", {
      color: MINIATURE_COLORS.sandstoneWeathered,
    });
  }

  // Porch recessed stone ceiling soffit slab
  b.addBoxBase(2.12, 0.065, 1.12, 0, 1.842, 0.78, "sandstone", {
    color: MINIATURE_COLORS.sandstoneWeathered,
  });

  // Porch frieze & overhanging lower cornice (distinctly lower than sanctuary roof!)
  b.addBoxBase(2.32, 0.075, 1.24, 0, 1.9, 0.84, "sandstone", {
    color: MINIATURE_COLORS.sandstoneBase,
  });

  // Continuous warm stone bedding beneath the fitted lower porch roof slabs
  b.addBoxBase(2.34, 0.055, 1.24, 0, 1.968, 0.86, "sandstone", {
    color: MINIATURE_COLORS.sandstoneMid,
    variation: 0.02,
  });

  // Fitted honey-sandstone lower porch roof slabs (3 wide courses with stepped stone joints)
  const porchSlabCount = 3;
  const porchSlabDepth = 1.3 / porchSlabCount;
  for (let i = 0; i < porchSlabCount; i++) {
    const zc = 0.21 + (i + 0.5) * porchSlabDepth;
    const splitX = i === 1 ? 0.18 : -0.16;
    const leftW = 1.2 + splitX - 0.014;
    const rightW = 1.2 - splitX - 0.014;
    b.addBoxBase(
      leftW,
      0.092,
      porchSlabDepth - 0.024,
      -1.2 + leftW * 0.5,
      1.985,
      zc,
      "sandstone",
      {
        color: i === 2 ? MINIATURE_COLORS.stuccoBase : MINIATURE_COLORS.sandstoneLight,
        variation: 0.035,
      },
    );
    b.addBoxBase(
      rightW,
      0.092,
      porchSlabDepth - 0.024,
      1.2 - rightW * 0.5,
      1.985,
      zc,
      "sandstone",
      {
        color: i === 0 ? MINIATURE_COLORS.sandstoneBase : MINIATURE_COLORS.sandstoneLight,
        variation: 0.035,
      },
    );
  }

  // Subtle honey-sandstone joint battens & perimeter roof coping (y top = 2.11 vs sanctuary 2.31)
  for (let i = 1; i < porchSlabCount; i++) {
    const zJoint = 0.21 + i * porchSlabDepth;
    b.addBoxBase(2.22, 0.032, 0.064, 0, 2.075, zJoint, "carved", {
      color: MINIATURE_COLORS.sandstoneBase,
      variation: 0.025,
    });
  }
  for (const sx of [-1, 1] as const) {
    b.addBoxBase(0.1, 0.038, 1.24, sx * 1.13, 2.075, 0.86, "sandstone", {
      color: MINIATURE_COLORS.sandstoneWarm,
      variation: 0.03,
    });
  }
  b.addBoxBase(2.36, 0.04, 0.105, 0, 2.075, 1.44, "sandstone", {
    color: MINIATURE_COLORS.sandstoneLight,
    variation: 0.025,
  });

  // Protruding porch stone waterspouts (clearly visible at upper left in 001.jpg)
  for (const side of [-1, 1] as const) {
    addWaterspout(b, side, side * 1.19, 1.955, 1.2);
    addWaterspout(b, side, side * 1.19, 1.955, 0.56);
  }

  return b.build("sanchi");
}
