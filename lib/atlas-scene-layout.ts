import type { MotifId } from "./motifs";

/** Zoom at which the lazy 3D renderer chunk begins loading so it is ready by z8. */
export const ZOOM_3D_PRELOAD = 7.4;

/** Shared zoom threshold for the direct 2D-to-3D switch (2D strictly below z8, 3D at z8+). */
export const ZOOM_3D_SWITCH = 8;

/** Zoom below which dense ordinary sites cluster into 2D overview medallions. */
export const ZOOM_CLUSTER_MAX = 6.5;

/** Prefix for synthetic cluster IDs (`cluster:<id1>,<id2>,...`). */
export const CLUSTER_ID_PREFIX = "cluster:";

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

export type PeriodBucket = "gupta" | "regional" | "later";

export type ClusterInputPoint = {
  id: string;
  x: number;
  y: number;
  coordinates: [number, number];
  isGreatSite?: boolean;
  periodBucket?: PeriodBucket;
};

export type ClusterCounts = {
  gupta: number;
  regional: number;
  later: number;
};

export type SiteNode2D = {
  kind: "site";
  id: string;
  x: number;
  y: number;
  coordinates: [number, number];
  isGreatSite?: boolean;
  periodBucket?: PeriodBucket;
};

export type ClusterNode2D = {
  kind: "cluster";
  id: string;
  x: number;
  y: number;
  coordinates: [number, number];
  memberIds: string[];
  counts: ClusterCounts;
};

export type ClusterResult2D = SiteNode2D | ClusterNode2D;

/**
 * Parses a synthetic cluster ID (`cluster:<id1>,<id2>,...`) back into its sorted member IDs,
 * or returns null for non-cluster IDs.
 */
export function parseClusterId(id: string): string[] | null {
  if (!id.startsWith(CLUSTER_ID_PREFIX)) return null;
  const body = id.slice(CLUSTER_ID_PREFIX.length);
  if (!body) return null;
  const memberIds = body.split(",").filter((part) => part.length > 0);
  return memberIds.length > 0 ? memberIds : null;
}

function toSiteNode(point: ClusterInputPoint): SiteNode2D {
  return {
    kind: "site",
    id: point.id,
    x: point.x,
    y: point.y,
    coordinates: point.coordinates,
    isGreatSite: point.isGreatSite,
    periodBucket: point.periodBucket,
  };
}

/**
 * Greedily clusters dense ordinary 2D sites below `ZOOM_CLUSTER_MAX` (z6.5) while keeping
 * great sites, the currently selected site, and singletons unclustered as individual sites.
 * At z6.5+, every point is returned unclustered.
 */
export function clusterPoints2D(
  points: readonly ClusterInputPoint[],
  zoom: number,
  selectedId?: string | null,
): ClusterResult2D[] {
  if (points.length === 0) return [];
  if (zoom >= ZOOM_CLUSTER_MAX) {
    return points.map(toSiteNode);
  }

  const radius = zoom <= 4.5 ? 26 : Math.max(15, 26 - ((zoom - 4.5) / 2) * 11);
  const radiusSq = radius * radius;

  const pinned: SiteNode2D[] = [];
  const clusterable: ClusterInputPoint[] = [];

  for (const point of points) {
    if (
      point.isGreatSite === true ||
      (selectedId != null && point.id === selectedId) ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y)
    ) {
      pinned.push(toSiteNode(point));
    } else {
      clusterable.push(point);
    }
  }

  clusterable.sort((a, b) => {
    if (a.y !== b.y) return a.y - b.y;
    if (a.x !== b.x) return a.x - b.x;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const used = new Uint8Array(clusterable.length);
  const results: ClusterResult2D[] = [];

  for (let i = 0; i < clusterable.length; i++) {
    if (used[i]) continue;
    used[i] = 1;

    const seed = clusterable[i];
    const members: ClusterInputPoint[] = [seed];

    for (let j = i + 1; j < clusterable.length; j++) {
      if (used[j]) continue;
      const candidate = clusterable[j];
      const dy = candidate.y - seed.y;
      if (dy > radius) break;
      const dx = candidate.x - seed.x;
      if (dx * dx + dy * dy <= radiusSq) {
        used[j] = 1;
        members.push(candidate);
      }
    }

    if (members.length === 1) {
      results.push(toSiteNode(seed));
      continue;
    }

    const memberIds = members
      .map((m) => m.id)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

    let sumX = 0;
    let sumY = 0;
    let sumLng = 0;
    let sumLat = 0;
    const counts: ClusterCounts = { gupta: 0, regional: 0, later: 0 };

    for (const member of members) {
      sumX += member.x;
      sumY += member.y;
      sumLng += member.coordinates[0];
      sumLat += member.coordinates[1];
      const bucket: PeriodBucket = member.periodBucket ?? "gupta";
      counts[bucket] += 1;
    }

    const n = members.length;
    results.push({
      kind: "cluster",
      id: `${CLUSTER_ID_PREFIX}${memberIds.join(",")}`,
      x: sumX / n,
      y: sumY / n,
      coordinates: [sumLng / n, sumLat / n],
      memberIds,
      counts,
    });
  }

  for (const node of pinned) {
    results.push(node);
  }

  return results;
}
