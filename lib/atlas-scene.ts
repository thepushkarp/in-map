import type { Map as MapLibreMap } from "maplibre-gl";
import type { Scene3DController } from "./atlas-scene-3d";
import {
  MIN_TOUCH_RADIUS_PX,
  ZOOM_3D_PRELOAD,
  ZOOM_3D_SWITCH,
  clusterPoints2D,
  layoutExactYearPills,
  layoutMotifs2D,
  resolveHitIds,
  resolveSceneRenderMode,
  symbolSizeForZoom,
  type ClusterInputPoint,
  type ClusterNode2D,
  type ExactYearPillInput,
  type HitCandidate,
  type ScreenBox,
} from "./atlas-scene-layout";
import type { PeriodBucket } from "./motif-families";
import { drawMotif } from "./motif-symbol";
import type { MotifId } from "./motifs";
import { PALETTE } from "./palette";

export type TemporalState = "exact" | "range" | "outside";

export type ScenePoint = {
  id: string;
  coordinates: [number, number];
  motifs: MotifId[];
  isNonGupta: boolean;
  periodBucket?: PeriodBucket;
  isGreatSite?: boolean;
  isApproximate: boolean;
  temporalState?: TemporalState;
  exactYearLabel?: string;
};

export type AtlasScene = {
  update(points: ScenePoint[], selectedId: string): void;
  hits(x: number, y: number): string[];
  destroy(): void;
};

type Scene3DModule = typeof import("./atlas-scene-3d");

type ProjectedSite2D = {
  point: ScenePoint;
  px: number;
  py: number;
  isSelected: boolean;
};

const MAX_OVERLAY_DPR = 3;

const ERA_OUTLINE_COLOR: Readonly<Record<PeriodBucket, string>> = {
  gupta: "#B03622",
  regional: "#225582",
  later: "#7A3E65",
};

const CLUSTER_RIM_COLOR: Readonly<Record<PeriodBucket, string>> = {
  gupta: "#9E3223",
  regional: "#1F4A6E",
  later: "#6E3E5B",
};

const SPRITE_ART_PX = 120;
const SPRITE_PAD_PX = 24;
const SPRITE_CANVAS_PX = SPRITE_ART_PX + SPRITE_PAD_PX * 2;
const SPRITE_MEDIUM_PX = SPRITE_CANVAS_PX >> 1;
const SPRITE_SMALL_PX = SPRITE_MEDIUM_PX >> 1;
const SPRITE_EXTENT_RATIO = SPRITE_CANVAS_PX / SPRITE_ART_PX;
const SPRITE_LOGICAL_SIZE = 30;

type MotifSpriteMipSet = {
  large: HTMLCanvasElement;
  medium: HTMLCanvasElement;
  small: HTMLCanvasElement;
};

type MapStyleLoadFlag = {
  _loaded?: boolean;
};

const motifSpriteCache = new Map<string, MotifSpriteMipSet>();
let spriteScratchCanvas: HTMLCanvasElement | null = null;
let spriteScratchCtx: CanvasRenderingContext2D | null = null;

function resolvePeriodBucket(point: ScenePoint): PeriodBucket {
  return point.periodBucket ?? (point.isNonGupta ? "regional" : "gupta");
}

function createHalfMip(source: HTMLCanvasElement): HTMLCanvasElement | null {
  const mip = document.createElement("canvas");
  mip.width = Math.max(1, source.width >> 1);
  mip.height = Math.max(1, source.height >> 1);
  const mctx = mip.getContext("2d");
  if (!mctx) return null;
  mctx.imageSmoothingEnabled = true;
  mctx.imageSmoothingQuality = "high";
  mctx.drawImage(source, 0, 0, mip.width, mip.height);
  return mip;
}

function getMotifSprite(
  motif: MotifId,
  bucket: PeriodBucket,
  destDevicePx: number,
): HTMLCanvasElement | null {
  const cacheKey = `${motif}:${bucket}`;
  let mips = motifSpriteCache.get(cacheKey);
  if (!mips) {
    if (typeof document === "undefined") return null;

    if (!spriteScratchCanvas || !spriteScratchCtx) {
      const scratch = document.createElement("canvas");
      scratch.width = SPRITE_CANVAS_PX;
      scratch.height = SPRITE_CANVAS_PX;
      const sctx = scratch.getContext("2d");
      if (!sctx) return null;
      spriteScratchCanvas = scratch;
      spriteScratchCtx = sctx;
    }

    const large = document.createElement("canvas");
    large.width = SPRITE_CANVAS_PX;
    large.height = SPRITE_CANVAS_PX;
    const ctx = large.getContext("2d");
    if (!ctx) return null;

    const rawCtx = spriteScratchCtx;
    const center = SPRITE_CANVAS_PX * 0.5;
    const artScale = SPRITE_ART_PX / SPRITE_LOGICAL_SIZE;
    const outlineColor = ERA_OUTLINE_COLOR[bucket];

    rawCtx.setTransform(1, 0, 0, 1, 0, 0);
    rawCtx.clearRect(0, 0, SPRITE_CANVAS_PX, SPRITE_CANVAS_PX);
    rawCtx.save();
    try {
      rawCtx.translate(center, center);
      rawCtx.scale(artScale, artScale);
      drawMotif(rawCtx, motif, SPRITE_LOGICAL_SIZE, { outlineColor });
    } catch (err) {
      console.error(`[atlas-scene] failed to pre-render motif sprite "${cacheKey}":`, err);
      return null;
    } finally {
      rawCtx.restore();
    }

    // Pass 1: soft SE cast shadow baked once into the sprite (avoids per-frame shadowBlur).
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.shadowColor = "rgba(36, 28, 20, 0.34)";
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 4;
    ctx.drawImage(spriteScratchCanvas, 0, 0);

    // Pass 2: slim warm ivory separation glow + crisp illustrated miniature on top.
    ctx.globalAlpha = 1;
    ctx.shadowColor = "rgba(252, 247, 234, 0.85)";
    ctx.shadowBlur = 2.8;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.drawImage(spriteScratchCanvas, 0, 0);
    ctx.restore();

    // Pre-filter 2:1 halving mips so overview downscales stay within <= 2x and avoid aliasing.
    const medium = createHalfMip(large) ?? large;
    const small = createHalfMip(medium) ?? medium;
    mips = { large, medium, small };
    motifSpriteCache.set(cacheKey, mips);
  }

  if (destDevicePx <= SPRITE_SMALL_PX) return mips.small;
  if (destDevicePx <= SPRITE_MEDIUM_PX) return mips.medium;
  return mips.large;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawClusterSeal(ctx: CanvasRenderingContext2D, cluster: ClusterNode2D, r: number): void {
  const { x: cx, y: cy, memberIds, counts } = cluster;
  const total = memberIds.length;

  ctx.save();
  try {
    // 1. Soft parchment seal drop shadow
    ctx.fillStyle = "rgba(36, 28, 20, 0.24)";
    ctx.beginPath();
    ctx.arc(cx + 1.4, cy + 2.1, r + 0.6, 0, Math.PI * 2);
    ctx.fill();

    // 2. Warm ivory parchment medallion disc
    ctx.fillStyle = PALETTE.paper;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // 3. Outer era rim: solid for single-era clusters, segmented arc for mixed clusters
    const entries: [PeriodBucket, number][] = [];
    if (counts.gupta > 0) entries.push(["gupta", counts.gupta]);
    if (counts.regional > 0) entries.push(["regional", counts.regional]);
    if (counts.later > 0) entries.push(["later", counts.later]);

    const rimR = r - 0.6;
    if (entries.length <= 1) {
      const bucket = entries[0]?.[0] ?? "gupta";
      ctx.strokeStyle = CLUSTER_RIM_COLOR[bucket];
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, rimR, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const countSum = entries.reduce((acc, [, n]) => acc + n, 0) || total;
      let startAngle = -Math.PI * 0.5;
      ctx.lineWidth = 2.5;
      ctx.lineCap = "butt";
      for (const [bucket, bucketCount] of entries) {
        const sweep = (bucketCount / countSum) * Math.PI * 2;
        ctx.strokeStyle = CLUSTER_RIM_COLOR[bucket];
        ctx.beginPath();
        ctx.arc(cx, cy, rimR, startAngle, startAngle + sweep);
        ctx.stroke();
        startAngle += sweep;
      }
    }

    // 4. Engraved antique brass outer & inner hairline bezels
    ctx.strokeStyle = "rgba(166, 122, 50, 0.62)";
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 0.8, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(166, 122, 50, 0.45)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(3, r - 3.2), 0, Math.PI * 2);
    ctx.stroke();

    // 5. Crisp bold serif/tabular count
    const fontPx = Math.max(10, Math.round(r * 0.86));
    ctx.font = `700 ${fontPx}px Georgia, "Times New Roman", serif`;
    ctx.fillStyle = "#1A1612";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(total), cx, cy + 0.6);
  } finally {
    ctx.restore();
  }
}

function drawExactYearPill(
  ctx: CanvasRenderingContext2D,
  label: string,
  anchorX: number,
  anchorY: number,
): void {
  ctx.save();
  try {
    ctx.globalAlpha = 1;
    ctx.font = '700 9.5px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const textW = ctx.measureText(label).width;
    const padX = 4.5;
    const pillW = Math.ceil(textW + padX * 2);
    const pillH = 14;
    const pillX = Math.round(anchorX - pillW * 0.5);
    const pillY = Math.round(anchorY - pillH * 0.5);
    const radius = pillH * 0.5;

    // Soft drop shadow
    drawRoundedRectPath(ctx, pillX + 0.8, pillY + 1.2, pillW, pillH, radius);
    ctx.fillStyle = "rgba(36, 26, 16, 0.24)";
    ctx.fill();

    // Gilded parchment background
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, radius);
    ctx.fillStyle = "#FDF6E2";
    ctx.fill();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Crisp dark ink year text
    ctx.fillStyle = "#3A2410";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, pillX + pillW * 0.5, pillY + pillH * 0.5 + 0.4);
  } finally {
    ctx.restore();
  }
}

/**
 * O(1) readiness check matching MapLibre 6 `Style._checkLoaded()` (`style._loaded`).
 * Falls back to `map.isStyleLoaded()` only for non-MapLibre mocks lacking `_loaded`.
 */
function isStyleReadyForLayer(map: MapLibreMap): boolean {
  const style = map.style as MapStyleLoadFlag | null | undefined;
  if (!style) return false;
  if (typeof style._loaded === "boolean") {
    return style._loaded;
  }
  return typeof map.isStyleLoaded === "function" ? Boolean(map.isStyleLoaded()) : true;
}

function getViewportSize(map: MapLibreMap): { width: number; height: number } {
  const mapCanvas = typeof map.getCanvas === "function" ? map.getCanvas() : null;
  const container = typeof map.getContainer === "function" ? map.getContainer() : null;
  const width = mapCanvas?.clientWidth || container?.clientWidth || 0;
  const height = mapCanvas?.clientHeight || container?.clientHeight || 0;
  return { width, height };
}

function getOverlayDpr(map: MapLibreMap): number {
  const winDpr = typeof window !== "undefined" ? window.devicePixelRatio : 1;
  const mapDpr = typeof map.getPixelRatio === "function" ? map.getPixelRatio() : 1;
  const raw = Number.isFinite(winDpr) && winDpr > 0 ? winDpr : mapDpr || 1;
  return Math.min(Math.max(raw, 1), MAX_OVERLAY_DPR);
}

/**
 * Attaches the unified site scene to a MapLibre 6.16 map:
 * - Below z8 (`ZOOM_3D_SWITCH`): DPR-scaled transparent 2D canvas overlay calling
 *   `drawMotif` for every motif at every location at full opacity.
 * - Preloads Three.js and `lib/miniatures.ts` from z7.4 (`ZOOM_3D_PRELOAD`) and switches
 *   directly at z8+ to the shared-context MapLibre `"3d"` custom layer with terrain anchoring,
 *   warm NW lighting, contact shadows, and projected 3D shape hit-testing, keeping full 2D
 *   fallback until 3D actually renders (or on WebGL loss/failure) with no mixed frames.
 */
export function attachScene(map: MapLibreMap): AtlasScene {
  let destroyed = false;
  let contextLost = false;
  let points: ScenePoint[] = [];
  let selectedId = "";

  // 2D overlay state
  let overlayCanvas: HTMLCanvasElement | null = null;
  let overlayCtx: CanvasRenderingContext2D | null = null;
  let cssWidth = 0;
  let cssHeight = 0;
  let currentDpr = 1;
  let has2DPixels = false;
  let hitCandidates2D: HitCandidate[] = [];
  let hitCandidates2DDirty = true;

  // Lazy 3D state
  let loadState: "idle" | "loading" | "ready" | "failed" = "idle";
  let scene3DModule: Scene3DModule | null = null;
  let scene3D: Scene3DController | null = null;
  let attachingLayer = false;
  let pending3DAttach = false;

  if (typeof document !== "undefined") {
    const host =
      typeof map.getCanvasContainer === "function"
        ? map.getCanvasContainer()
        : typeof map.getContainer === "function"
          ? map.getContainer()
          : null;

    if (host) {
      const canvas = document.createElement("canvas");
      canvas.style.position = "absolute";
      canvas.style.top = "0";
      canvas.style.left = "0";
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      canvas.style.pointerEvents = "none";
      canvas.style.display = "block";
      canvas.setAttribute("aria-hidden", "true");
      host.appendChild(canvas);
      overlayCanvas = canvas;
      overlayCtx = canvas.getContext("2d");
    }
  }

  function syncCanvasSize(): boolean {
    if (!overlayCanvas) return false;
    const { width, height } = getViewportSize(map);
    if (width <= 0 || height <= 0) return false;

    const dpr = getOverlayDpr(map);
    const backingW = Math.max(1, Math.round(width * dpr));
    const backingH = Math.max(1, Math.round(height * dpr));

    if (
      overlayCanvas.width !== backingW ||
      overlayCanvas.height !== backingH ||
      cssWidth !== width ||
      cssHeight !== height ||
      currentDpr !== dpr
    ) {
      overlayCanvas.width = backingW;
      overlayCanvas.height = backingH;
      cssWidth = width;
      cssHeight = height;
      currentDpr = dpr;
      has2DPixels = false;
    }
    return true;
  }

  function clear2DCanvas(): void {
    if (!overlayCtx || !overlayCanvas || !has2DPixels) return;
    overlayCtx.setTransform(1, 0, 0, 1, 0, 0);
    overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    has2DPixels = false;
  }

  function activeRenderMode(zoom: number): "2d" | "3d" {
    const is3DRenderingActive = Boolean(scene3D && !contextLost && scene3D.isRenderingActive());
    return resolveSceneRenderMode(zoom, is3DRenderingActive);
  }

  function ensure3DLayerAttached(triggerRepaintIfVisible: boolean): void {
    if (destroyed || contextLost || attachingLayer || loadState !== "ready" || !scene3DModule) {
      return;
    }

    // Wait until MapLibre's style has completed loading (avoids `Style is not done loading.`).
    if (!isStyleReadyForLayer(map)) {
      pending3DAttach = true;
      return;
    }

    if (scene3D && map.getLayer(scene3D.layerId)) {
      pending3DAttach = false;
      return;
    }

    if (!scene3D) {
      try {
        scene3D = scene3DModule.createScene3DController();
        scene3D.update(points, selectedId);
      } catch (err) {
        console.error("[atlas-scene] failed to create 3D scene controller:", err);
        pending3DAttach = false;
        loadState = "failed";
        draw2D();
        return;
      }
    }

    const layerId = scene3D.layerId;
    if (!map.getLayer(layerId)) {
      attachingLayer = true;
      try {
        map.addLayer(scene3D.layer);
        pending3DAttach = false;
        scene3D.update(points, selectedId);
        if (triggerRepaintIfVisible && map.getZoom() >= ZOOM_3D_SWITCH) {
          map.triggerRepaint();
        }
      } catch (err) {
        console.error("[atlas-scene] failed to attach 3D custom layer:", err);
        try {
          if (isStyleReadyForLayer(map) && map.getLayer(layerId)) {
            map.removeLayer(layerId);
          }
        } catch (cleanupErr) {
          console.error("[atlas-scene] failed to remove broken 3D custom layer:", cleanupErr);
        }
        scene3D.dispose();
        scene3D = null;
        if (contextLost) {
          pending3DAttach = true;
        } else {
          pending3DAttach = false;
          loadState = "failed";
        }
        draw2D();
      } finally {
        attachingLayer = false;
      }
    } else {
      pending3DAttach = false;
    }
  }

  function maybeStart3DLoad(): void {
    if (destroyed || contextLost || loadState !== "idle") return;
    if (map.getZoom() < ZOOM_3D_PRELOAD) return;

    loadState = "loading";
    import("./atlas-scene-3d")
      .then((mod) => {
        if (destroyed) return;
        scene3DModule = mod;
        loadState = "ready";
        pending3DAttach = true;
        if (!contextLost) {
          ensure3DLayerAttached(true);
        }
      })
      .catch((err) => {
        console.error("[atlas-scene] failed to lazy-load 3D scene module:", err);
        if (destroyed) return;
        pending3DAttach = false;
        loadState = "failed";
        draw2D();
      });
  }

  function compute2DLayoutAndDraw(shouldDraw: boolean): HitCandidate[] {
    const zoom = map.getZoom();
    const baseSize = symbolSizeForZoom(zoom);
    const { width, height } =
      cssWidth > 0 && cssHeight > 0 ? { width: cssWidth, height: cssHeight } : getViewportSize(map);
    const margin = Math.max(80, baseSize * 2.5);

    const projected: ProjectedSite2D[] = [];
    const projectedById = new Map<string, ProjectedSite2D>();
    let hasTemporalFilter = false;
    for (const point of points) {
      if (point.temporalState !== undefined) {
        hasTemporalFilter = true;
      }
      const pt = map.project(point.coordinates);
      if (
        !Number.isFinite(pt.x) ||
        !Number.isFinite(pt.y) ||
        pt.x < -margin ||
        pt.x > width + margin ||
        pt.y < -margin ||
        pt.y > height + margin
      ) {
        continue;
      }
      const entry: ProjectedSite2D = {
        point,
        px: pt.x,
        py: pt.y,
        isSelected: point.id === selectedId,
      };
      projected.push(entry);
      projectedById.set(point.id, entry);
    }

    // Separate dimmed "outside" sites when a reign filter is active so they stay subtle
    // background markers rather than inflating opaque parchment cluster seals.
    const outsideSites: ProjectedSite2D[] = [];
    const clusterInputs: ClusterInputPoint[] = [];
    for (const entry of projected) {
      const { point, px, py, isSelected } = entry;
      if (hasTemporalFilter && point.temporalState === "outside" && !isSelected) {
        outsideSites.push(entry);
        continue;
      }
      clusterInputs.push({
        id: point.id,
        x: px,
        y: py,
        coordinates: point.coordinates,
        // Never absorb great sites or exact-dated reign pins into clusters.
        isGreatSite: Boolean(point.isGreatSite) || point.temporalState === "exact",
        periodBucket: resolvePeriodBucket(point),
      });
    }

    const clusteredNodes = clusterPoints2D(clusterInputs, zoom, selectedId, {
      minRadiusPx: width < 600 ? 34 : undefined,
    });

    type DrawItem2D =
      | { kind: "site"; entry: ProjectedSite2D; y: number; priority: number }
      | { kind: "cluster"; cluster: ClusterNode2D; y: number; priority: number };

    const drawItems: DrawItem2D[] = [];

    for (const entry of outsideSites) {
      drawItems.push({ kind: "site", entry, y: entry.py, priority: 0 });
    }

    for (const node of clusteredNodes) {
      if (node.kind === "cluster") {
        drawItems.push({ kind: "cluster", cluster: node, y: node.y, priority: 1 });
      } else {
        const entry = projectedById.get(node.id);
        if (!entry) continue;
        const priority = entry.isSelected
          ? 3
          : entry.point.temporalState === "exact"
            ? 2
            : 1;
        drawItems.push({ kind: "site", entry, y: entry.py, priority });
      }
    }

    // Painter's order: dimmed background first, then north-to-south, exact-dated above range,
    // and selected always on top.
    drawItems.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.y - b.y;
    });

    const ctx = shouldDraw ? overlayCtx : null;
    if (ctx) {
      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);
      has2DPixels = drawItems.length > 0;
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
    }

    const candidates: HitCandidate[] = [];
    const exactYearPills: ExactYearPillInput[] = [];
    const shadowDx = Math.max(1, baseSize * 0.05);
    const shadowDy = Math.max(1.2, baseSize * 0.065);

    try {
      for (let index = 0; index < drawItems.length; index++) {
        const drawItem = drawItems[index];

        if (drawItem.kind === "cluster") {
          const { cluster } = drawItem;
          const r = Math.min(15.5, 10.5 + Math.sqrt(cluster.memberIds.length) * 1.5);
          candidates.push({
            id: cluster.id,
            cx: cluster.x,
            cy: cluster.y,
            boxes: [
              {
                minX: cluster.x - r,
                minY: cluster.y - r,
                maxX: cluster.x + r,
                maxY: cluster.y + r,
              },
            ],
            order: index,
          });
          if (ctx) {
            drawClusterSeal(ctx, cluster, r);
          }
          continue;
        }

        const { point, px, py, isSelected } = drawItem.entry;
        // Uniform site sizing across all sites; only the actively selected site gets 1.12x emphasis.
        const siteScale = isSelected ? 1.12 : 1;
        const siteSize = baseSize * siteScale;
        const placements = layoutMotifs2D(point.motifs, siteSize);
        const bucket = resolvePeriodBucket(point);
        const eraColor = ERA_OUTLINE_COLOR[bucket];

        let minX = Number.POSITIVE_INFINITY;
        let minY = Number.POSITIVE_INFINITY;
        let maxX = Number.NEGATIVE_INFINITY;
        let maxY = Number.NEGATIVE_INFINITY;
        const boxes: ScreenBox[] = [];

        for (const item of placements) {
          const half = item.size * 0.5;
          const bx0 = px + item.x - half;
          const by0 = py + item.y - half;
          const bx1 = px + item.x + half;
          const by1 = py + item.y + half;
          boxes.push({ minX: bx0, minY: by0, maxX: bx1, maxY: by1 });
          if (bx0 < minX) minX = bx0;
          if (by0 < minY) minY = by0;
          if (bx1 > maxX) maxX = bx1;
          if (by1 > maxY) maxY = by1;
        }

        const cx = (minX + maxX) * 0.5;
        const cy = (minY + maxY) * 0.5;
        const halfW = (maxX - minX) * 0.5;
        const halfH = (maxY - minY) * 0.5;
        const baseY = maxY - siteSize * 0.12;
        const markY = maxY - siteSize * 0.02;
        const markRx = Math.max(4.8, Math.min(halfW * 0.52, siteSize * 0.56));
        const markRy = Math.max(1.65, siteSize * 0.075);

        boxes.push({
          minX,
          minY,
          maxX,
          maxY: Math.max(maxY, markY + markRy),
        });
        candidates.push({
          id: point.id,
          cx,
          cy,
          boxes,
          order: isSelected ? drawItems.length + index + 1 : index,
        });

        if (!ctx) continue;

        const siteAlpha = isSelected
          ? 1
          : point.temporalState === "outside"
            ? 0.16
            : point.temporalState === "range"
              ? 0.52
              : 1;
        const isExact = point.temporalState === "exact";

        const groundRx = Math.max(halfW * 0.86, siteSize * 0.46);
        const groundRy = Math.max(halfH * 0.36, siteSize * 0.2);

        ctx.save();
        ctx.globalAlpha = siteAlpha;
        try {
          // 1. Approximate-locality dashed brass ground ellipse
          if (point.isApproximate) {
            const approxPadX = isSelected ? Math.max(5.5, siteSize * 0.14 + 2.4) : 3.4;
            const approxPadY = isSelected ? Math.max(3.4, siteSize * 0.08 + 1.6) : 2.1;
            const approxRx = groundRx + approxPadX;
            const approxRy = groundRy + approxPadY;

            ctx.fillStyle = "rgba(166, 122, 50, 0.12)";
            ctx.beginPath();
            ctx.ellipse(cx, baseY, approxRx, approxRy, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.save();
            ctx.strokeStyle = PALETTE.brass;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([3, 2.5]);
            ctx.beginPath();
            ctx.ellipse(cx, baseY, approxRx, approxRy, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // 2. Soft SE ground contact shadow beneath the free-standing miniature(s)
          ctx.fillStyle = "rgba(38, 30, 22, 0.18)";
          ctx.beginPath();
          ctx.ellipse(
            cx + shadowDx,
            baseY + shadowDy,
            groundRx * 0.92,
            groundRy * 0.85,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();

          // 4. Pre-rendered free-standing miniature motif silhouettes with coloured era outline
          for (const item of placements) {
            const drawExtent = item.size * SPRITE_EXTENT_RATIO;
            const sprite = getMotifSprite(item.motif, bucket, drawExtent * currentDpr);
            const destX = px + item.x;
            const destY = py + item.y;
            if (sprite) {
              ctx.drawImage(
                sprite,
                destX - drawExtent * 0.5,
                destY - drawExtent * 0.5,
                drawExtent,
                drawExtent,
              );
            } else {
              ctx.save();
              ctx.translate(destX, destY);
              try {
                drawMotif(ctx, item.motif, item.size, { outlineColor: eraColor });
              } finally {
                ctx.restore();
              }
            }
          }

          // 5. Tiny crisp 3-way era-coloured oval base underline
          ctx.beginPath();
          ctx.ellipse(cx, markY, markRx, markRy, 0, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(252, 247, 234, 0.92)";
          ctx.lineWidth = Math.max(1.3, siteSize * 0.055);
          ctx.stroke();
          ctx.fillStyle = eraColor;
          ctx.fill();
        } finally {
          ctx.restore();
        }

        // 6. Queue miniature gilded parchment year badge to render above all sites & cluster seals
        if (isExact && point.exactYearLabel) {
          const yearLabel = point.exactYearLabel.trim();
          if (yearLabel.length > 0) {
            ctx.font = '700 9.5px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
            const pillW = Math.ceil(ctx.measureText(yearLabel).width + 9);
            exactYearPills.push({
              id: point.id,
              label: yearLabel,
              anchorX: cx,
              anchorY: cy,
              halfW,
              minY,
              maxY,
              width: pillW,
              height: 14,
            });
          }
        }
      }

      if (ctx && exactYearPills.length > 0) {
        const placedPills = layoutExactYearPills(exactYearPills, { width, height });
        for (const pill of placedPills) {
          if (pill.needsLeader) {
            ctx.save();
            ctx.globalAlpha = 0.72;
            ctx.strokeStyle = PALETTE.brass;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(pill.anchorX, pill.anchorY);
            ctx.lineTo(pill.x, pill.y);
            ctx.stroke();
            ctx.restore();
          }
          drawExactYearPill(ctx, pill.label, pill.x, pill.y);
        }
      }
    } finally {
      if (ctx) {
        ctx.restore();
      }
    }

    return candidates;
  }

  function draw2D(): void {
    if (destroyed) return;

    maybeStart3DLoad();

    if (activeRenderMode(map.getZoom()) === "3d") {
      clear2DCanvas();
      hitCandidates2DDirty = true;
      return;
    }

    if (!syncCanvasSize()) {
      hitCandidates2DDirty = true;
      return;
    }

    hitCandidates2D = compute2DLayoutAndDraw(true);
    hitCandidates2DDirty = false;
  }

  const handleRender = (): void => {
    if (pending3DAttach) {
      ensure3DLayerAttached(true);
    }
    draw2D();
  };

  const handleIdle = (): void => {
    if (destroyed || contextLost || !pending3DAttach) return;
    ensure3DLayerAttached(true);
  };

  const handleResize = (): void => {
    if (destroyed) return;
    syncCanvasSize();
    draw2D();
  };

  const handleContextLost = (): void => {
    if (destroyed) return;
    contextLost = true;
    if (scene3D) {
      scene3D.dispose();
      scene3D = null;
    }
    if (loadState === "ready") {
      pending3DAttach = true;
    }
    draw2D();
  };

  const handleContextRestored = (): void => {
    if (destroyed) return;
    contextLost = false;
    // Discard any controller bound to the previous WebGL context before reattaching.
    if (scene3D) {
      const staleLayerId = scene3D.layerId;
      try {
        if (isStyleReadyForLayer(map) && map.getLayer(staleLayerId)) {
          map.removeLayer(staleLayerId);
        }
      } catch (err) {
        console.error("[atlas-scene] failed to remove stale 3D custom layer on restore:", err);
      }
      scene3D.dispose();
      scene3D = null;
    }
    if (loadState === "ready") {
      pending3DAttach = true;
      ensure3DLayerAttached(true);
    } else if (loadState === "idle") {
      maybeStart3DLoad();
    }
    draw2D();
  };

  const handleStyleLoad = (): void => {
    if (destroyed || contextLost || loadState !== "ready") return;
    if (!scene3D || !map.getLayer(scene3D.layerId)) {
      pending3DAttach = true;
    }
    ensure3DLayerAttached(true);
  };

  const handleStyleData = (): void => {
    if (destroyed || contextLost || loadState !== "ready") return;
    if (!pending3DAttach && scene3D && map.getLayer(scene3D.layerId)) {
      return;
    }
    pending3DAttach = true;
    ensure3DLayerAttached(true);
  };

  map.on("render", handleRender);
  map.on("idle", handleIdle);
  map.on("resize", handleResize);
  map.on("webglcontextlost", handleContextLost);
  map.on("webglcontextrestored", handleContextRestored);
  map.on("styledata", handleStyleData);
  map.on("style.load", handleStyleLoad);

  return {
    update(nextPoints: ScenePoint[], nextSelectedId: string): void {
      if (destroyed) return;
      points = nextPoints.slice();
      selectedId = nextSelectedId;
      hitCandidates2DDirty = true;

      maybeStart3DLoad();
      if (pending3DAttach) {
        ensure3DLayerAttached(false);
      }

      if (scene3D && !contextLost) {
        scene3D.update(points, selectedId);
      }

      const zoom = map.getZoom();
      if (scene3D && !contextLost && scene3D.isAttached() && zoom >= ZOOM_3D_SWITCH) {
        // Trigger a single MapLibre frame so the 3D custom layer reflects the new data/selection.
        map.triggerRepaint();
      } else {
        draw2D();
      }
    },

    hits(x: number, y: number): string[] {
      if (destroyed || points.length === 0) return [];
      const zoom = map.getZoom();
      const touchPadding = zoom < ZOOM_3D_SWITCH ? 14 : 12;

      if (activeRenderMode(zoom) === "3d" && scene3D) {
        return resolveHitIds(
          scene3D.getHitCandidates(),
          x,
          y,
          selectedId,
          touchPadding,
          MIN_TOUCH_RADIUS_PX,
        );
      }

      if (hitCandidates2DDirty) {
        hitCandidates2D = compute2DLayoutAndDraw(false);
        hitCandidates2DDirty = false;
      }

      return resolveHitIds(
        hitCandidates2D,
        x,
        y,
        selectedId,
        touchPadding,
        MIN_TOUCH_RADIUS_PX,
      );
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;

      map.off("render", handleRender);
      map.off("idle", handleIdle);
      map.off("resize", handleResize);
      map.off("webglcontextlost", handleContextLost);
      map.off("webglcontextrestored", handleContextRestored);
      map.off("styledata", handleStyleData);
      map.off("style.load", handleStyleLoad);

      pending3DAttach = false;

      if (scene3D) {
        const layerId = scene3D.layerId;
        try {
          if (isStyleReadyForLayer(map) && map.getLayer(layerId)) {
            map.removeLayer(layerId);
          }
        } catch (err) {
          console.error("[atlas-scene] failed to remove 3D custom layer on destroy:", err);
        }
        scene3D.dispose();
        scene3D = null;
      }
      scene3DModule = null;

      clear2DCanvas();
      if (overlayCanvas?.parentNode) {
        overlayCanvas.parentNode.removeChild(overlayCanvas);
      }
      overlayCanvas = null;
      overlayCtx = null;

      points = [];
      hitCandidates2D = [];
    },
  };
}
