import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import {
  ZOOM_3D_PRELOAD,
  ZOOM_3D_SWITCH,
  resolveHitIds,
  resolveSceneRenderMode,
  type HitCandidate,
} from "../lib/atlas-scene-layout";
import { createMiniature } from "../lib/miniatures";
import { createSiteDioramaProps, type DioramaFootprint } from "../lib/miniatures/diorama";
import { BESPOKE_MOTIF_IDS, REUSABLE_MOTIF_IDS, type MotifId } from "../lib/motifs";

const ALL_MOTIF_IDS: readonly MotifId[] = [...REUSABLE_MOTIF_IDS, ...BESPOKE_MOTIF_IDS];

type GeometryInspection = {
  meshCount: number;
  vertexCount: number;
  nonFiniteCount: number;
  box: THREE.Box3;
  fingerprint: string;
};

function mixFnv(hash: number, value: number): number {
  return Math.imul(hash ^ value, 0x01000193) >>> 0;
}

function mixAlt(hash: number, value: number): number {
  return Math.imul(hash ^ ((value + 0x9e3779b9) | 0), 0x85ebca6b) >>> 0;
}

/**
 * Inspects a miniature's world-space geometry in headless Three.js and produces a
 * portable order-independent multiset fingerprint over quantized vertex positions.
 */
function inspectMiniatureGeometry(group: THREE.Group): GeometryInspection {
  group.updateMatrixWorld(true);

  const box = new THREE.Box3();
  const vertex = new THREE.Vector3();

  let meshCount = 0;
  let vertexCount = 0;
  let nonFiniteCount = 0;
  let sumA = 0;
  let sumB = 0;

  group.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    meshCount++;

    const geometry = child.geometry;
    if (!(geometry instanceof THREE.BufferGeometry)) return;

    const position = geometry.getAttribute("position");
    if (!position) return;

    const index = geometry.getIndex();
    const count = index ? index.count : position.count;

    for (let i = 0; i < count; i++) {
      const vi = index ? index.getX(i) : i;
      vertex.fromBufferAttribute(position, vi).applyMatrix4(child.matrixWorld);
      vertexCount++;

      if (!Number.isFinite(vertex.x) || !Number.isFinite(vertex.y) || !Number.isFinite(vertex.z)) {
        nonFiniteCount++;
        continue;
      }

      box.expandByPoint(vertex);

      const qx = Math.round(vertex.x * 1000) | 0;
      const qy = Math.round(vertex.y * 1000) | 0;
      const qz = Math.round(vertex.z * 1000) | 0;

      const vhA = mixFnv(mixFnv(mixFnv(0x811c9dc5, qx), qy), qz);
      const vhB = mixAlt(mixAlt(mixAlt(0x243f6a88, qx), qy), qz);
      sumA = (sumA + vhA) >>> 0;
      sumB = (sumB + (Math.imul(vhB, vhA | 1) >>> 0)) >>> 0;
    }
  });

  const size = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(size);
  }
  const sx = Math.round(size.x * 1000) | 0;
  const sy = Math.round(size.y * 1000) | 0;
  const sz = Math.round(size.z * 1000) | 0;

  return {
    meshCount,
    vertexCount,
    nonFiniteCount,
    box,
    fingerprint: `${vertexCount}:${sx}x${sy}x${sz}:${sumA.toString(16)}:${sumB.toString(16)}`,
  };
}

function disposeMiniature(group: THREE.Group): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  group.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (child.geometry instanceof THREE.BufferGeometry) {
      geometries.add(child.geometry);
    }
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (mat instanceof THREE.Material) {
        materials.add(mat);
      }
    }
  });

  for (const geo of geometries) geo.dispose();
  for (const mat of materials) mat.dispose();
}

describe("createMiniature (headless Three.js)", () => {
  test("covers all 19 canonical motifs (7 reusable + 12 bespoke)", () => {
    expect(REUSABLE_MOTIF_IDS).toHaveLength(7);
    expect(BESPOKE_MOTIF_IDS).toHaveLength(12);
    expect(ALL_MOTIF_IDS).toHaveLength(19);
  });

  for (const id of ALL_MOTIF_IDS) {
    test(`builds grounded, normalized finite geometry for "${id}"`, () => {
      const group = createMiniature(id);
      try {
        expect(group, `motif "${id}" should return a THREE.Group`).toBeInstanceOf(THREE.Group);

        const info = inspectMiniatureGeometry(group);
        expect(info.meshCount, `motif "${id}" should include at least one Mesh`).toBeGreaterThan(0);
        expect(info.vertexCount, `motif "${id}" should include vertices`).toBeGreaterThan(0);
        expect(info.nonFiniteCount, `motif "${id}" has non-finite vertex coordinates`).toBe(0);
        expect(info.box.isEmpty(), `motif "${id}" bounding box should not be empty`).toBe(false);

        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        info.box.getSize(size);
        info.box.getCenter(center);

        expect(
          Number.isFinite(size.x) && Number.isFinite(size.y) && Number.isFinite(size.z),
          `motif "${id}" bounding size should be finite`,
        ).toBe(true);
        expect(info.box.min.y, `motif "${id}" should rest grounded at y = 0`).toBeCloseTo(0, 3);
        expect(size.x, `motif "${id}" should have positive X extent`).toBeGreaterThan(1e-3);
        expect(size.y, `motif "${id}" should have positive Y extent`).toBeGreaterThan(1e-3);
        expect(size.z, `motif "${id}" should have positive Z extent`).toBeGreaterThan(1e-3);

        const maxDim = Math.max(size.x, size.y, size.z);
        expect(maxDim, `motif "${id}" largest dimension should be normalized to ~1`).toBeCloseTo(1, 2);
        expect(center.x, `motif "${id}" should be centered on X`).toBeCloseTo(0, 2);
        expect(center.z, `motif "${id}" should be centered on Z`).toBeCloseTo(0, 2);
      } finally {
        disposeMiniature(group);
      }
    });
  }

  test("produces distinct geometry for all 19 MotifIds", () => {
    const byFingerprint = new Map<string, MotifId[]>();

    for (const id of ALL_MOTIF_IDS) {
      const group = createMiniature(id);
      try {
        const { fingerprint } = inspectMiniatureGeometry(group);
        const existing = byFingerprint.get(fingerprint);
        if (existing) {
          existing.push(id);
        } else {
          byFingerprint.set(fingerprint, [id]);
        }
      } finally {
        disposeMiniature(group);
      }
    }

    const duplicates = Array.from(byFingerprint.values()).filter((ids) => ids.length > 1);
    expect(
      duplicates,
      `distinct motifs share identical geometry: ${duplicates.map((ids) => `[${ids.join(", ")}]`).join("; ")}`,
    ).toEqual([]);
  });
});

describe("createSiteDioramaProps (headless Three.js)", () => {
  const sampleObbs: readonly DioramaFootprint[] = [
    {
      cornersXZ: [
        [-0.36, -0.34],
        [0.36, -0.34],
        [0.36, 0.34],
        [-0.36, 0.34],
      ],
    },
  ];

  test("generates deterministic, low-draw-call grounded diorama props", () => {
    const a = createSiteDioramaProps("group-001", 0.65, 0.65, sampleObbs);
    const b = createSiteDioramaProps("group-001", 0.65, 0.65, sampleObbs);
    const c = createSiteDioramaProps("group-093", 0.65, 0.65, sampleObbs);

    try {
      const infoA = inspectMiniatureGeometry(a.propsGroup);
      const infoB = inspectMiniatureGeometry(b.propsGroup);
      const infoC = inspectMiniatureGeometry(c.propsGroup);

      // Deterministic for the same seedKey, distinct across different sites
      expect(infoA.fingerprint).toBe(infoB.fingerprint);
      expect(infoA.fingerprint).not.toBe(infoC.fingerprint);

      // Low draw calls (<= 2 merged meshes: ground/rocks/trunks/path + foliage)
      expect(infoA.meshCount).toBeGreaterThanOrEqual(1);
      expect(infoA.meshCount).toBeLessThanOrEqual(2);
      expect(infoA.vertexCount).toBeGreaterThan(0);
      expect(infoA.nonFiniteCount).toBe(0);

      // Grounded on y >= 0 with miniature canopy height <= 0.32
      expect(infoA.box.min.y).toBeGreaterThanOrEqual(-1e-4);
      expect(infoA.box.max.y).toBeLessThanOrEqual(0.32);
    } finally {
      disposeMiniature(a.propsGroup);
      disposeMiniature(b.propsGroup);
      disposeMiniature(c.propsGroup);
    }
  });

  test("handles empty footprint lists cleanly without non-finite geometry", () => {
    const res = createSiteDioramaProps("group-130", 0.55, 0.55, []);
    try {
      const info = inspectMiniatureGeometry(res.propsGroup);
      expect(info.meshCount).toBeGreaterThanOrEqual(1);
      expect(info.meshCount).toBeLessThanOrEqual(2);
      expect(info.nonFiniteCount).toBe(0);
      expect(info.box.min.y).toBeGreaterThanOrEqual(-1e-4);
    } finally {
      disposeMiniature(res.propsGroup);
    }
  });
});

describe("atlas-scene-layout resolveHitIds", () => {
  test("prefers exact projected-box hits over padded near misses", () => {
    const left: HitCandidate = {
      id: "site-left",
      cx: 120,
      cy: 120,
      boxes: [{ minX: 100, minY: 100, maxX: 140, maxY: 140 }],
      order: 1,
    };
    const right: HitCandidate = {
      id: "site-right",
      cx: 164,
      cy: 120,
      boxes: [{ minX: 144, minY: 100, maxX: 184, maxY: 140 }],
      order: 5,
    };

    // Inside left box while 5px from right box (well inside touchPaddingPx = 12):
    // exact hit wins cleanly even though right is selected and drawn on top.
    expect(resolveHitIds([left, right], 139, 120, "site-right", 12, 20)).toEqual(["site-left"]);

    // Exact box boundary counts as an exact hit.
    expect(resolveHitIds([left, right], 140, 120, "site-right", 12, 20)).toEqual(["site-left"]);
  });

  test("ranks overlapping exact hits nearest-center first with selected and draw-order tie-breaks while excluding near misses", () => {
    const back: HitCandidate = {
      id: "site-back",
      cx: 200,
      cy: 200,
      boxes: [{ minX: 170, minY: 170, maxX: 230, maxY: 230 }],
      order: 1,
    };
    const front: HitCandidate = {
      id: "site-front",
      cx: 220,
      cy: 200,
      boxes: [{ minX: 190, minY: 170, maxX: 250, maxY: 230 }],
      order: 4,
    };
    const paddedNeighbor: HitCandidate = {
      id: "site-near",
      cx: 234,
      cy: 200,
      boxes: [{ minX: 214, minY: 170, maxX: 254, maxY: 230 }],
      order: 9,
    };

    // Overlapping exact hits return both nearest-center first, excluding paddedNeighbor.
    expect(resolveHitIds([back, front, paddedNeighbor], 204, 200, "", 12, 20)).toEqual([
      "site-back",
      "site-front",
    ]);

    // Equidistant exact overlap breaks ties by draw order when neither is selected.
    expect(resolveHitIds([back, front, paddedNeighbor], 210, 200, "", 12, 20)).toEqual([
      "site-front",
      "site-back",
    ]);

    // Equidistant exact overlap prefers the currently selected site over higher draw order.
    expect(resolveHitIds([back, front, paddedNeighbor], 210, 200, "site-back", 12, 20)).toEqual([
      "site-back",
      "site-front",
    ]);
  });

  test("falls back to padded near misses ordered by edge distance, Euclidean corners, and minimum touch radius", () => {
    const closeSite: HitCandidate = {
      id: "site-close",
      cx: 100,
      cy: 100,
      boxes: [{ minX: 80, minY: 80, maxX: 120, maxY: 120 }],
      order: 1,
    };
    const fartherSite: HitCandidate = {
      id: "site-farther",
      cx: 150,
      cy: 100,
      boxes: [{ minX: 134, minY: 80, maxX: 166, maxY: 120 }],
      order: 5,
    };

    expect(resolveHitIds([], 100, 100, "", 12)).toEqual([]);

    // Gap between boxes: 5px from closeSite edge vs 9px from fartherSite edge.
    expect(resolveHitIds([fartherSite, closeSite], 125, 100, "", 10, 0)).toEqual([
      "site-close",
      "site-farther",
    ]);

    // Diagonal corner distance is hypot(6, 6) ~= 8.49px.
    expect(resolveHitIds([closeSite], 126, 126, "", 8, 0)).toEqual([]);
    expect(resolveHitIds([closeSite], 126, 126, "", 9, 0)).toEqual(["site-close"]);

    // Small overview icon outside tight edge padding is still reachable via minTouchRadiusPx.
    const overviewIcon: HitCandidate = {
      id: "site-overview",
      cx: 300,
      cy: 300,
      boxes: [{ minX: 294, minY: 294, maxX: 306, maxY: 306 }],
      order: 1,
    };
    expect(resolveHitIds([overviewIcon], 316, 300, "", 4, 20)).toEqual(["site-overview"]);
    expect(resolveHitIds([overviewIcon], 316, 300, "", 4, 12)).toEqual([]);
  });

  test("matches secondary motif boxes in a multi-motif precinct and deduplicates IDs", () => {
    const precinct: HitCandidate = {
      id: "site-sanchi",
      cx: 400,
      cy: 400,
      boxes: [
        { minX: 360, minY: 380, maxX: 392, maxY: 420 },
        { minX: 416, minY: 380, maxX: 448, maxY: 420 },
      ],
      order: 2,
    };
    const neighbor: HitCandidate = {
      id: "site-neighbor",
      cx: 468,
      cy: 400,
      boxes: [{ minX: 454, minY: 380, maxX: 482, maxY: 420 }],
      order: 3,
    };

    expect(
      resolveHitIds([precinct, { ...precinct, order: 10 }, neighbor], 444, 400, "", 12, 20),
    ).toEqual(["site-sanchi"]);
  });
});

describe("atlas-scene-layout 2D/3D direct switch", () => {
  test("switches directly at z8 with 2D fallback when 3D is not actively rendering", () => {
    expect(ZOOM_3D_PRELOAD).toBe(7.4);
    expect(ZOOM_3D_SWITCH).toBe(8);

    // Strictly 2D below z8 regardless of 3D readiness.
    expect(resolveSceneRenderMode(7.8, false)).toBe("2d");
    expect(resolveSceneRenderMode(7.8, true)).toBe("2d");
    expect(resolveSceneRenderMode(7.99, false)).toBe("2d");
    expect(resolveSceneRenderMode(7.99, true)).toBe("2d");

    // Direct switch to 3D at z8+ once 3D is actively rendering.
    expect(resolveSceneRenderMode(8, true)).toBe("3d");
    expect(resolveSceneRenderMode(8.1, true)).toBe("3d");
    expect(resolveSceneRenderMode(12.5, true)).toBe("3d");

    // Full 2D fallback at z8+ while 3D is unavailable/loading, lost, or failed.
    expect(resolveSceneRenderMode(8, false)).toBe("2d");
    expect(resolveSceneRenderMode(8.1, false)).toBe("2d");
    expect(resolveSceneRenderMode(12.5, false)).toBe("2d");
    expect(resolveSceneRenderMode(Number.NaN, true)).toBe("2d");
  });
});
