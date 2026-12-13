import type { MotifId } from "./motifs";

/** Zoom at which the lazy 3D renderer chunk begins loading so it is ready by z8. */
export const ZOOM_3D_PRELOAD = 7.4;

/** Shared zoom threshold for the direct 2D-to-3D switch (2D strictly below z8, 3D at z8+). */
export const ZOOM_3D_SWITCH = 8;

export type SceneRenderMode = "2d" | "3d";

/**
 * Decides the single active site layer for both rendering and hit-testing:
 * - Below `ZOOM_3D_SWITCH` (z8): always `"2d"`.
 * - At `ZOOM_3D_SWITCH`+ (z8+): `"3d"` only once the 3D layer has actually rendered;
 *   otherwise `"2d"` full fallback while unavailable/loading, on WebGL loss, or on failure.
 */
export function resolveSceneRenderMode(
  zoom: number,
  is3DRenderingActive: boolean,
): SceneRenderMode {
  return is3DRenderingActive && zoom >= ZOOM_3D_SWITCH ? "3d" : "2d";
}

/** Minimum touch target radius in CSS px so small overview icons remain easy to tap. */
export const MIN_TOUCH_RADIUS_PX = 20;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/**
 * Per-motif CSS pixel size for the 2D canvas overlay:
 * ~20px at overview (z <= 4), rising smoothly to 38px by z7.5,
 * and continuing gently up to 56px if 2D fallback renders at close zoom.
 */
export function symbolSizeForZoom(zoom: number): number {
  if (zoom <= 4) return 20;
  if (zoom <= 7.5) {
    const t = (zoom - 4) / 3.5;
    return 20 + 18 * t;
  }
  const extra = clamp((zoom - 7.5) / 5.5, 0, 1);
  return 38 + 18 * extra;
}

/**
 * Target screen-space dimension (CSS px) for a unit-size 3D miniature:
 * ~48px at z8, ~65px at z9, rising steadily to ~130px by z13.
 */
export function miniatureTargetPxForZoom(zoom: number): number {
  const t = clamp((zoom - ZOOM_3D_SWITCH) / 5, 0, 1);
  return 48 + 82 * Math.pow(t, 0.96);
}

export type MotifPlacement2D = {
  motif: MotifId;
  /** Offset in CSS px from the location's projected anchor. */
  x: number;
  y: number;
  /** Diameter/extent passed to drawMotif(ctx, motif, size). */
  size: number;
};

/**
 * Compact central composition for 1..N distinct motifs at a location in 2D CSS px.
 * Ordered back-to-front (ascending y) so foreground silhouettes layer cleanly over rear ones
 * while keeping the lower edge compact so G's labels beneath the point stay unobstructed.
 */
export function layoutMotifs2D(
  motifs: readonly MotifId[],
  baseSize: number,
): MotifPlacement2D[] {
  const list: readonly MotifId[] = motifs.length > 0 ? motifs : ["shrine"];
  const count = list.length;

  if (count === 1) {
    return [{ motif: list[0], x: 0, y: 0, size: baseSize }];
  }

  if (count === 2) {
    const size = Math.max(9.5, baseSize * 0.9);
    const dx = baseSize * 0.44;
    return [
      { motif: list[0], x: -dx, y: -baseSize * 0.02, size },
      { motif: list[1], x: dx, y: baseSize * 0.02, size },
    ];
  }

  if (count === 3) {
    const size = Math.max(9.5, baseSize * 0.86);
    const dx = baseSize * 0.44;
    return [
      { motif: list[0], x: 0, y: -baseSize * 0.28, size },
      { motif: list[1], x: -dx, y: baseSize * 0.16, size },
      { motif: list[2], x: dx, y: baseSize * 0.16, size },
    ];
  }

  if (count === 4) {
    const size = Math.max(9, baseSize * 0.8);
    const backDx = baseSize * 0.38;
    const frontDx = baseSize * 0.44;
    return [
      { motif: list[0], x: -backDx, y: -baseSize * 0.26, size },
      { motif: list[1], x: backDx, y: -baseSize * 0.26, size },
      { motif: list[2], x: -frontDx, y: baseSize * 0.18, size },
      { motif: list[3], x: frontDx, y: baseSize * 0.18, size },
    ];
  }

  if (count === 5) {
    const size = Math.max(9, baseSize * 0.76);
    const backDx = baseSize * 0.36;
    const frontDx = baseSize * 0.56;
    return [
      { motif: list[0], x: -backDx, y: -baseSize * 0.28, size },
      { motif: list[1], x: backDx, y: -baseSize * 0.28, size },
      { motif: list[2], x: -frontDx, y: baseSize * 0.16, size },
      { motif: list[3], x: 0, y: baseSize * 0.18, size },
      { motif: list[4], x: frontDx, y: baseSize * 0.16, size },
    ];
  }

  // 6+ distinct motifs: compact staggered rows centered slightly north of anchor.
  const size = Math.max(9, baseSize * 0.72);
  const cols = Math.ceil(Math.sqrt(count * 1.35));
  const rows = Math.ceil(count / cols);
  const stepX = baseSize * 0.52;
  const stepY = baseSize * 0.42;
  const result: MotifPlacement2D[] = [];

  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const rowCount = row === rows - 1 ? count - row * cols : cols;
    const x = (col - (rowCount - 1) / 2) * stepX;
    const y = (row - (rows - 1) / 2) * stepY - baseSize * 0.04;
    result.push({ motif: list[i], x, y, size });
  }
  return result;
}

export type MotifPlacement3D = {
  motif: MotifId;
  /** East (+x) and South (+z) offset in normalized miniature-diameter units. */
  x: number;
  z: number;
  /** Relative scale factor applied to this miniature (1.0 for single-motif sites). */
  scale: number;
};

/**
 * Compact precinct arrangement for 1..N distinct 3D miniatures at a single location.
 * Keeps adjacent structures cleanly separated while reading as one miniature complex
 * and leaving the south (+z) edge tidy for G's map labels.
 */
export function layoutMotifs3D(motifs: readonly MotifId[]): MotifPlacement3D[] {
  const list: readonly MotifId[] = motifs.length > 0 ? motifs : ["shrine"];
  const count = list.length;

  if (count === 1) {
    return [{ motif: list[0], x: 0, z: 0, scale: 1 }];
  }

  if (count === 2) {
    return [
      { motif: list[0], x: -0.52, z: -0.05, scale: 0.86 },
      { motif: list[1], x: 0.52, z: 0.05, scale: 0.86 },
    ];
  }

  if (count === 3) {
    return [
      { motif: list[0], x: 0, z: -0.46, scale: 0.82 },
      { motif: list[1], x: -0.54, z: 0.28, scale: 0.78 },
      { motif: list[2], x: 0.54, z: 0.28, scale: 0.78 },
    ];
  }

  if (count === 4) {
    return [
      { motif: list[0], x: -0.48, z: -0.42, scale: 0.75 },
      { motif: list[1], x: 0.48, z: -0.42, scale: 0.75 },
      { motif: list[2], x: -0.5, z: 0.34, scale: 0.75 },
      { motif: list[3], x: 0.5, z: 0.34, scale: 0.75 },
    ];
  }

  if (count === 5) {
    return [
      { motif: list[0], x: -0.46, z: -0.46, scale: 0.7 },
      { motif: list[1], x: 0.46, z: -0.46, scale: 0.7 },
      { motif: list[2], x: -0.74, z: 0.3, scale: 0.7 },
      { motif: list[3], x: 0, z: 0.34, scale: 0.7 },
      { motif: list[4], x: 0.74, z: 0.3, scale: 0.7 },
    ];
  }

  const scale = 0.65;
  const cols = Math.ceil(Math.sqrt(count * 1.35));
  const rows = Math.ceil(count / cols);
  const stepX = 0.74;
  const stepZ = 0.68;
  const result: MotifPlacement3D[] = [];

  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const rowCount = row === rows - 1 ? count - row * cols : cols;
    const x = (col - (rowCount - 1) / 2) * stepX;
    const z = (row - (rows - 1) / 2) * stepZ - 0.06;
    result.push({ motif: list[i], x, z, scale });
  }
  return result;
}

export type ScreenBox = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export type HitCandidate = {
  id: string;
  /** Visual center of the site in CSS px. */
  cx: number;
  cy: number;
  /** Projected CSS px bounding boxes for each motif/shape belonging to this site. */
  boxes: readonly ScreenBox[];
  /** Draw order index (higher = rendered on top). */
  order: number;
};

function distanceToBox(x: number, y: number, box: ScreenBox): number {
  const dx = x < box.minX ? box.minX - x : x > box.maxX ? x - box.maxX : 0;
  const dy = y < box.minY ? box.minY - y : y > box.maxY ? y - box.maxY : 0;
  return Math.hypot(dx, dy);
}

/**
 * Resolves unique location IDs at CSS pixel `(x, y)`, nearest first:
 * - If one or more projected shapes contain `(x, y)` directly (`edgeDist === 0`),
 *   prefers those exact hits (unambiguous single hit when not overlapping;
 *   all overlapping exact hits nearest-first when stacked).
 * - Otherwise falls back to a generous touch radius around projected bounds.
 */
export function resolveHitIds(
  candidates: readonly HitCandidate[],
  x: number,
  y: number,
  selectedId: string,
  touchPaddingPx: number,
  minTouchRadiusPx: number = MIN_TOUCH_RADIUS_PX,
): string[] {
  if (candidates.length === 0) return [];

  type ScoredHit = {
    id: string;
    edgeDist: number;
    centerDist: number;
    isSelected: boolean;
    order: number;
  };

  const exactHits: ScoredHit[] = [];
  const nearHits: ScoredHit[] = [];

  for (const candidate of candidates) {
    let minEdgeDist = Number.POSITIVE_INFINITY;
    let minBoxCenterDist = Math.hypot(x - candidate.cx, y - candidate.cy);

    for (const box of candidate.boxes) {
      const d = distanceToBox(x, y, box);
      if (d < minEdgeDist) minEdgeDist = d;
      const bcx = (box.minX + box.maxX) * 0.5;
      const bcy = (box.minY + box.maxY) * 0.5;
      const cd = Math.hypot(x - bcx, y - bcy);
      if (cd < minBoxCenterDist) minBoxCenterDist = cd;
    }

    if (minEdgeDist === 0) {
      exactHits.push({
        id: candidate.id,
        edgeDist: 0,
        centerDist: minBoxCenterDist,
        isSelected: candidate.id === selectedId,
        order: candidate.order,
      });
    } else if (minEdgeDist <= touchPaddingPx || minBoxCenterDist <= minTouchRadiusPx) {
      nearHits.push({
        id: candidate.id,
        edgeDist: minEdgeDist,
        centerDist: minBoxCenterDist,
        isSelected: candidate.id === selectedId,
        order: candidate.order,
      });
    }
  }

  const compare = (a: ScoredHit, b: ScoredHit): number => {
    if (Math.abs(a.edgeDist - b.edgeDist) > 0.5) return a.edgeDist - b.edgeDist;
    if (Math.abs(a.centerDist - b.centerDist) > 0.5) return a.centerDist - b.centerDist;
    if (a.isSelected !== b.isSelected) return a.isSelected ? -1 : 1;
    return b.order - a.order;
  };

  const chosen = exactHits.length > 0 ? exactHits : nearHits;
  if (chosen.length === 0) return [];

  chosen.sort(compare);

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const hit of chosen) {
    if (!seen.has(hit.id)) {
      seen.add(hit.id);
      unique.push(hit.id);
    }
  }
  return unique;
}

/**
 * Projects a 3D Three.js world-space point `(wx, wy, wz)` through a column-major 4x4
 * clip matrix into CSS pixel coordinates relative to the map viewport.
 * Returns null if the point is behind the camera (`clipW <= 0`).
 */
export function projectWorldPointToCssPx(
  clipMatrixElements: ArrayLike<number>,
  wx: number,
  wy: number,
  wz: number,
  viewportWidth: number,
  viewportHeight: number,
): { x: number; y: number } | null {
  const m = clipMatrixElements;
  const clipX = m[0] * wx + m[4] * wy + m[8] * wz + m[12];
  const clipY = m[1] * wx + m[5] * wy + m[9] * wz + m[13];
  const clipW = m[3] * wx + m[7] * wy + m[11] * wz + m[15];

  if (!Number.isFinite(clipW) || clipW <= 1e-6) return null;

  const invW = 1 / clipW;
  const ndcX = clipX * invW;
  const ndcY = clipY * invW;

  return {
    x: (ndcX * 0.5 + 0.5) * viewportWidth,
    y: (0.5 - ndcY * 0.5) * viewportHeight,
  };
}
