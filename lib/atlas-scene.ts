import type { Map as MapLibreMap } from "maplibre-gl";
import type { Scene3DController } from "./atlas-scene-3d";
import {
  MIN_TOUCH_RADIUS_PX,
  ZOOM_3D_FULL,
  ZOOM_3D_PRELOAD,
  ZOOM_3D_START,
  layoutMotifs2D,
  resolveHitIds,
  smoothstep,
  symbolSizeForZoom,
  type HitCandidate,
  type ScreenBox,
} from "./atlas-scene-layout";
import { drawMotif } from "./motif-symbol";
import type { MotifId } from "./motifs";
import { PALETTE } from "./palette";

export type ScenePoint = {
  id: string;
  coordinates: [number, number];
  motifs: MotifId[];
  isNonGupta: boolean;
  isApproximate: boolean;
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

const GOLD_HALO_OUTER = "#C9922A";
const GOLD_HALO_INNER = "#F7DC8B";
const MAX_OVERLAY_DPR = 3;

const SPRITE_ART_PX = 120;
const SPRITE_PAD_PX = 20;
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

const motifSpriteCache = new Map<MotifId, MotifSpriteMipSet>();
let spriteScratchCanvas: HTMLCanvasElement | null = null;
let spriteScratchCtx: CanvasRenderingContext2D | null = null;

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

function getMotifSprite(motif: MotifId, destDevicePx: number): HTMLCanvasElement | null {
  let mips = motifSpriteCache.get(motif);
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

    rawCtx.setTransform(1, 0, 0, 1, 0, 0);
    rawCtx.clearRect(0, 0, SPRITE_CANVAS_PX, SPRITE_CANVAS_PX);
    rawCtx.save();
    try {
      rawCtx.translate(center, center);
      rawCtx.scale(artScale, artScale);
      drawMotif(rawCtx, motif, SPRITE_LOGICAL_SIZE);
    } catch (err) {
      console.error(`[atlas-scene] failed to pre-render motif sprite "${motif}":`, err);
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
    motifSpriteCache.set(motif, mips);
  }

  if (destDevicePx <= SPRITE_SMALL_PX) return mips.small;
  if (destDevicePx <= SPRITE_MEDIUM_PX) return mips.medium;
  return mips.large;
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
 * - Overview to regional zoom (< ~8): DPR-scaled transparent 2D canvas overlay calling
 *   `drawMotif` for every motif at every location in a compact embossed composition.
 * - Close zoom (~8+): lazy-loads Three.js and `lib/miniatures.ts` into a shared-context
 *   MapLibre `"3d"` custom layer with terrain anchoring, warm NW lighting, contact shadows,
 *   and projected 3D shape hit-testing, keeping 2D fallback until ready or on failure.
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
        if (triggerRepaintIfVisible && map.getZoom() >= ZOOM_3D_START) {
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

  function compute2DLayoutAndDraw(shouldDraw: boolean, alpha2D: number): HitCandidate[] {
    const zoom = map.getZoom();
    const baseSize = symbolSizeForZoom(zoom);
    const { width, height } =
      cssWidth > 0 && cssHeight > 0 ? { width: cssWidth, height: cssHeight } : getViewportSize(map);
    const margin = Math.max(80, baseSize * 2.5);

    const projected: ProjectedSite2D[] = [];
    for (const point of points) {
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
      projected.push({
        point,
        px: pt.x,
        py: pt.y,
        isSelected: point.id === selectedId,
      });
    }

    // Painter's order: north (top) first, south (bottom) last; selected always drawn on top.
    projected.sort((a, b) => {
      if (a.isSelected !== b.isSelected) return a.isSelected ? 1 : -1;
      return a.py - b.py;
    });

    const ctx = shouldDraw ? overlayCtx : null;
    if (ctx) {
      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);
      has2DPixels = projected.length > 0;
      ctx.save();
      ctx.globalAlpha = alpha2D;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
    }

    const candidates: HitCandidate[] = [];
    const shadowDx = Math.max(1, baseSize * 0.05);
    const shadowDy = Math.max(1.2, baseSize * 0.065);

    try {
      for (let index = 0; index < projected.length; index++) {
        const { point, px, py, isSelected } = projected[index];
        const siteScale = isSelected ? 1.12 : 1;
        const siteSize = baseSize * siteScale;
        const placements = layoutMotifs2D(point.motifs, siteSize);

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
          order: isSelected ? projected.length + index + 1 : index,
        });

        if (!ctx) continue;

        const groundRx = Math.max(halfW * 0.86, siteSize * 0.46);
        const groundRy = Math.max(halfH * 0.36, siteSize * 0.2);

        // 1. Warm gold selection glow + ground bezel ring
        if (isSelected) {
          const haloR = Math.max(halfW, halfH) + Math.max(8, siteSize * 0.32);
          const grad = ctx.createRadialGradient(
            cx,
            cy,
            Math.min(halfW, halfH) * 0.32,
            cx,
            cy,
            haloR,
          );
          grad.addColorStop(0, "rgba(232, 184, 74, 0.42)");
          grad.addColorStop(0.55, "rgba(218, 165, 58, 0.2)");
          grad.addColorStop(1, "rgba(212, 155, 44, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
          ctx.fill();

          const selRx = groundRx + Math.max(3.5, siteSize * 0.16);
          const selRy = groundRy + Math.max(2.2, siteSize * 0.095);
          ctx.strokeStyle = GOLD_HALO_OUTER;
          ctx.lineWidth = Math.max(1.8, siteSize * 0.075);
          ctx.beginPath();
          ctx.ellipse(cx, baseY, selRx, selRy, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = GOLD_HALO_INNER;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(
            cx,
            baseY,
            Math.max(1, selRx - 1.3),
            Math.max(1, selRy - 1),
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }

        // 2. Approximate-locality dashed brass ground ellipse
        if (point.isApproximate) {
          const approxPadX = isSelected ? Math.max(6.2, siteSize * 0.16 + 2.8) : 3.4;
          const approxPadY = isSelected ? Math.max(3.8, siteSize * 0.095 + 1.8) : 2.1;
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

        // 3. Soft SE ground contact shadow beneath the free-standing miniature(s)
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

        // 4. Pre-rendered free-standing miniature motif silhouettes
        for (const item of placements) {
          const drawExtent = item.size * SPRITE_EXTENT_RATIO;
          const sprite = getMotifSprite(item.motif, drawExtent * currentDpr);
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
              drawMotif(ctx, item.motif, item.size);
            } finally {
              ctx.restore();
            }
          }
        }

        // 5. Tiny crisp Gupta vermilion vs regional indigo oval base underline
        ctx.beginPath();
        ctx.ellipse(cx, markY, markRx, markRy, 0, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(252, 247, 234, 0.92)";
        ctx.lineWidth = Math.max(1.3, siteSize * 0.055);
        ctx.stroke();
        ctx.fillStyle = point.isNonGupta ? PALETTE.lapis : PALETTE.geru;
        ctx.fill();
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

    const zoom = map.getZoom();
    const is3DActive = Boolean(scene3D && !contextLost && scene3D.isRenderingActive());

    let alpha2D = 1;
    if (is3DActive && zoom >= ZOOM_3D_START) {
      if (zoom >= ZOOM_3D_FULL) {
        alpha2D = 0;
      } else {
        alpha2D = 1 - smoothstep(ZOOM_3D_START, ZOOM_3D_FULL - 0.08, zoom);
      }
    }

    if (alpha2D <= 0.004) {
      clear2DCanvas();
      hitCandidates2DDirty = true;
      return;
    }

    if (!syncCanvasSize()) {
      hitCandidates2DDirty = true;
      return;
    }

    hitCandidates2D = compute2DLayoutAndDraw(true, alpha2D);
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
      if (scene3D && !contextLost && scene3D.isAttached() && zoom >= ZOOM_3D_START) {
        // Trigger a single MapLibre frame so the 3D custom layer reflects the new data/selection.
        map.triggerRepaint();
      } else {
        draw2D();
      }
    },

    hits(x: number, y: number): string[] {
      if (destroyed || points.length === 0) return [];
      const zoom = map.getZoom();
      const touchPadding = zoom < 8 ? 14 : 12;

      if (scene3D && !contextLost && scene3D.isRenderingActive() && zoom >= ZOOM_3D_START) {
        const candidates3D = scene3D.getHitCandidates();
        if (candidates3D.length > 0) {
          return resolveHitIds(
            candidates3D,
            x,
            y,
            selectedId,
            touchPadding,
            MIN_TOUCH_RADIUS_PX,
          );
        }
      }

      if (hitCandidates2DDirty) {
        hitCandidates2D = compute2DLayoutAndDraw(false, 1);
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
