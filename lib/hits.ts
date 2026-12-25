import type { SiteGroup } from "./catalogue";
import {
  ZOOM_3D_SWITCH,
  layoutMotifs2D,
  layoutMotifs3D,
  miniatureTargetPxForZoom,
  symbolSizeForZoom,
} from "./atlas-scene-layout";
import type { MotifId } from "./motifs";

export const SITE_LABEL_MIN_ZOOM = 6.0;
export const MAX_VISIBLE_SITE_LABELS = 22;
/** Upper bound for estimated 3D miniature screen height in CSS px at close zoom (z9+). */
export const MAX_ESTIMATED_MODEL_HEIGHT_PX = 130;
/** Matches `.siteLabel` max-width in components/AtlasMap.module.css. */
export const SITE_LABEL_MAX_WIDTH_PX = 188;
/** Matches `.siteLabel[data-selected="true"]` max-width in components/AtlasMap.module.css. */
export const SITE_LABEL_SELECTED_MAX_WIDTH_PX = 228;

/** Horizontal padding (CSS px) around a site label box during collision checks. */
const LABEL_COLLISION_PAD_X = 8;

/** Clear vertical breathing room (CSS px) between a motif/model front edge and its label below. */
const LABEL_BREATHING_ROOM_PX = 10;
/** Matches `MODEL_YAW = 0.35` in lib/atlas-scene-3d.ts for rotated miniature ground footprints. */
const ROTATED_HALF_EXTENT = 0.56;
/** Slight perspective expansion on the camera-facing (+Z) edge of pitched 3D ground rings. */
const FRONT_EDGE_PERSPECTIVE_FACTOR = 1.05;

/** Within this margin of maxZoom, overlapping hits open the accessible chooser directly. */
const MAX_ZOOM_CHOOSER_EPSILON = 0.35;
/** Minimum zoom advance when zooming in to separate overlapping hits. */
const MIN_MULTI_HIT_ZOOM_STEP = 1.6;
/** Minimum meaningful zoom gain before falling back to the chooser. */
const MIN_ZOOM_ADVANCE = 0.25;
/** MapLibre's base world size in CSS pixels at zoom 0. */
const WORLD_SIZE_AT_ZOOM_0_PX = 512;
/** Screen margin around viewport for building exclusion boxes so tall/wide complexes near the edge still clear labels. */
const MODEL_CULL_MARGIN_PX = 180;
/** Default mobile preview sheet share; matches `--sheet-height` in app/globals.css. */
const DEFAULT_SHEET_HEIGHT_SHARE = 0.42;

export type ViewportSize = {
  width: number;
  height: number;
};

export type SafeInsets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type Rect = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

export type ClickResolution =
  | { action: "clear" }
  | { action: "open"; group: SiteGroup }
  | { action: "zoom"; center: [number, number]; zoom: number; candidates: readonly SiteGroup[] }
  | { action: "choose"; candidates: readonly SiteGroup[] };

export type ModelFootprint = {
  /** Measured or estimated miniature screen height in CSS px (up to 130px at close zoom). */
  modelHeightPx: number;
  /** Horizontal half-width of the model silhouette in CSS px. */
  halfWidth: number;
  /** Vertical extent rising above the ground anchor in CSS px. */
  heightAbove: number;
  /** Vertical extent of the plinth/footprint below the ground anchor in CSS px. */
  baseBelow: number;
  /** Label y-offset (CSS px below anchor) that clears the model base without obstruction. */
  labelOffsetY: number;
};

export type ProjectedSite = {
  id: string;
  label: string;
  coordinates: [number, number];
  x: number;
  y: number;
  entryCount: number;
  isUnesco: boolean;
  motifCount: number;
  /** Optional measured model height in CSS px; falls back to zoom/motif estimation when omitted. */
  modelHeightPx?: number;
};

export type LabelSize = {
  width: number;
  height: number;
};

export type LabelMeasurer = (label: string, isSelected: boolean) => LabelSize;

export type PlacedSiteLabel = {
  id: string;
  label: string;
  coordinates: [number, number];
  isSelected: boolean;
  isHovered: boolean;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
};

/**
 * Deduplicates hit IDs returned by the 3D scene while preserving nearest-first ordering
 * and dropping any IDs not present in the currently filtered site groups.
 */
export function uniqueHitGroups(
  hitIds: readonly string[],
  groupById: ReadonlyMap<string, SiteGroup>,
): SiteGroup[] {
  const seen = new Set<string>();
  const resolved: SiteGroup[] = [];
  for (const id of hitIds) {
    if (!id || seen.has(id)) continue;
    const group = groupById.get(id);
    if (!group) continue;
    seen.add(id);
    resolved.push(group);
  }
  return resolved;
}

function mercatorY(latitude: number): number {
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, latitude));
  const rad = (clamped * Math.PI) / 180;
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
}

/**
 * Resolves a map click from the scene's unique nearest-first hit list:
 * - 0 hits: clear selection
 * - 1 hit: open directly
 * - >1 hits: zoom smoothly toward the candidates to separate them without arbitrary selection,
 *   or open the accessible compact chooser when already at/near max zoom.
 */
export function resolveMapClick(
  hits: readonly SiteGroup[],
  currentZoom: number,
  maxZoom: number,
  viewport: ViewportSize,
): ClickResolution {
  if (hits.length === 0) return { action: "clear" };
  if (hits.length === 1) return { action: "open", group: hits[0] };

  if (currentZoom >= maxZoom - MAX_ZOOM_CHOOSER_EPSILON) {
    return { action: "choose", candidates: hits };
  }

  let west = Number.POSITIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;
  let south = Number.POSITIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;

  for (const group of hits) {
    const [lng, lat] = group.coordinates;
    if (lng < west) west = lng;
    if (lng > east) east = lng;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }

  const center: [number, number] = [(west + east) / 2, (south + north) / 2];
  const dx = (east - west) / 360;
  const dy = Math.abs(mercatorY(north) - mercatorY(south));

  if (dx < 1e-7 && dy < 1e-7) {
    if (currentZoom >= maxZoom - 1) {
      return { action: "choose", candidates: hits };
    }
    const targetZoom = Math.min(maxZoom, currentZoom + 2.2);
    if (targetZoom - currentZoom < MIN_ZOOM_ADVANCE) {
      return { action: "choose", candidates: hits };
    }
    return { action: "zoom", center, zoom: targetZoom, candidates: hits };
  }

  const usableW = Math.max(160, viewport.width * 0.42);
  const usableH = Math.max(160, viewport.height * 0.42);
  const zoomX = dx > 1e-7 ? Math.log2(usableW / (WORLD_SIZE_AT_ZOOM_0_PX * dx)) : maxZoom;
  const zoomY = dy > 1e-7 ? Math.log2(usableH / (WORLD_SIZE_AT_ZOOM_0_PX * dy)) : maxZoom;
  const fitZoom = Math.min(zoomX, zoomY);

  const targetZoom = Math.min(maxZoom, Math.max(currentZoom + MIN_MULTI_HIT_ZOOM_STEP, fitZoom));
  if (targetZoom - currentZoom < MIN_ZOOM_ADVANCE) {
    return { action: "choose", candidates: hits };
  }

  return { action: "zoom", center, zoom: targetZoom, candidates: hits };
}

/**
 * Resolves the live mobile bottom-sheet height in pixels from a DOM measurement, live CSS height
 * token (`px` or `dvh`/`vh`/`%`), or the default 42% preview height share.
 */
export function resolveSheetHeightPx(
  heightCss: string | null,
  viewportHeight: number,
  measuredHeightPx?: number,
): number {
  if (viewportHeight <= 0) return 0;
  if (typeof measuredHeightPx === "number" && Number.isFinite(measuredHeightPx) && measuredHeightPx > 0) {
    return Math.min(viewportHeight, Math.round(measuredHeightPx));
  }
  if (heightCss) {
    const trimmed = heightCss.trim();
    const value = Number.parseFloat(trimmed);
    if (Number.isFinite(value) && value > 0) {
      if (trimmed.endsWith("px")) {
        return Math.min(viewportHeight, Math.round(value));
      }
      if (trimmed.endsWith("dvh") || trimmed.endsWith("vh") || trimmed.endsWith("%")) {
        return Math.min(viewportHeight, Math.round((value / 100) * viewportHeight));
      }
    }
  }
  return Math.round(viewportHeight * DEFAULT_SHEET_HEIGHT_SHARE);
}

/**
 * Computes safe viewport insets for the max-zoom chooser so it clears the desktop drawer,
 * live mobile bottom sheet, and (when vertical room allows) the top cartouche.
 */
export function chooserSafeInsets(params: {
  viewport: ViewportSize;
  desktop: boolean;
  panelOpen: boolean;
  sheetHeightPx: number;
  headerBottomPx?: number;
}): SafeInsets {
  const { viewport, desktop, panelOpen, sheetHeightPx, headerBottomPx = 0 } = params;
  if (desktop) {
    return {
      top: 16,
      right: panelOpen ? 416 : 84,
      bottom: 74,
      left: 16,
    };
  }

  const bottom = panelOpen ? Math.min(viewport.height - 64, sheetHeightPx + 12) : 72;
  const availableBelowHeader = viewport.height - bottom - (headerBottomPx + 8);
  const top = headerBottomPx > 0 && availableBelowHeader >= 180 ? Math.ceil(headerBottomPx) + 8 : 12;

  return {
    top,
    right: 12,
    bottom: Math.max(12, bottom),
    left: 12,
  };
}

/**
 * Clamps a floating chooser popover near its click anchor while keeping it strictly inside
 * the visible map viewport (clearing panels, sheets, header chrome, and edges).
 */
export function clampPopoverPosition(
  anchor: { x: number; y: number },
  popoverSize: { width: number; height: number },
  viewport: ViewportSize,
  safeInsets: SafeInsets,
): { left: number; top: number } {
  const minLeft = safeInsets.left;
  const maxLeft = Math.max(minLeft, viewport.width - safeInsets.right - popoverSize.width);
  const minTop = safeInsets.top;
  const maxTop = Math.max(minTop, viewport.height - safeInsets.bottom - popoverSize.height);

  // Prefer placing above the click so the models below remain visible, flipping cleanly near edges.
  const preferredLeft = anchor.x - popoverSize.width / 2;
  const preferredTop =
    anchor.y - popoverSize.height - 16 >= minTop
      ? anchor.y - popoverSize.height - 16
      : anchor.y + 18;

  return {
    left: Math.round(Math.max(minLeft, Math.min(maxLeft, preferredLeft))),
    top: Math.round(Math.max(minTop, Math.min(maxTop, preferredTop))),
  };
}

function placeholderMotifs(motifCount: number): MotifId[] {
  const count = Math.max(1, Math.min(12, Math.round(motifCount)));
  return Array.from({ length: count }, () => "shrine" as MotifId);
}

/**
 * Estimates screen-space motif/miniature size (CSS px) directly from `atlas-scene-layout`
 * across overview 2D symbols (`z < ZOOM_3D_SWITCH`) and close-up 3D miniatures (up to 130px).
 */
export function estimateModelHeightPx(
  zoom: number,
  motifCount: number,
  isSelected: boolean,
): number {
  const symbolPx = symbolSizeForZoom(zoom) * (isSelected ? 1.12 : 1);
  if (zoom < ZOOM_3D_SWITCH) {
    return Math.round(symbolPx);
  }
  const meshPx = Math.min(
    MAX_ESTIMATED_MODEL_HEIGHT_PX,
    miniatureTargetPxForZoom(zoom) * (isSelected ? 1.04 : 1),
  );
  // Multi-motif clusters keep individual miniatures compact, while preserving conservative 2D fallback height.
  const motifFloor = motifCount > 1 ? Math.max(meshPx, symbolPx) : meshPx;
  return Math.round(Math.min(MAX_ESTIMATED_MODEL_HEIGHT_PX, motifFloor));
}

/**
 * Derives actual projected motif/model silhouette bounds and a clear label y-offset directly from
 * `lib/atlas-scene-layout.ts` (2D layout, 2D close-zoom fallback, and pitched 3D precinct geometry)
 * so labels keep 8–12px breathing room below every site—including 4-motif complexes like Sanchi
 * and selected single monuments like Udayagiri—on both desktop and mobile.
 */
export function estimateModelFootprint(params: {
  zoom: number;
  pitch: number;
  motifCount: number;
  isSelected: boolean;
  measuredHeightPx?: number;
}): ModelFootprint {
  const { zoom, pitch, motifCount, isSelected, measuredHeightPx } = params;
  const hasMeasured =
    typeof measuredHeightPx === "number" && Number.isFinite(measuredHeightPx) && measuredHeightPx > 0;
  const motifs = placeholderMotifs(motifCount);

  // 1. Exact 2D / 2D-fallback bounds from `symbolSizeForZoom` + `layoutMotifs2D`.
  const baseSymbolSize = symbolSizeForZoom(zoom);
  const siteSize2D = baseSymbolSize * (isSelected ? 1.12 : 1);
  const placements2D = layoutMotifs2D(motifs, siteSize2D);

  let minX2D = Number.POSITIVE_INFINITY;
  let maxX2D = Number.NEGATIVE_INFINITY;
  let minY2D = Number.POSITIVE_INFINITY;
  let maxY2D = Number.NEGATIVE_INFINITY;
  for (const item of placements2D) {
    const half = item.size * 0.5;
    if (item.x - half < minX2D) minX2D = item.x - half;
    if (item.x + half > maxX2D) maxX2D = item.x + half;
    if (item.y - half < minY2D) minY2D = item.y - half;
    if (item.y + half > maxY2D) maxY2D = item.y + half;
  }

  const padX2D = Math.max(2.6, siteSize2D * 0.14);
  const padY2D = Math.max(2.4, siteSize2D * 0.13);
  const shadowDy2D = Math.max(1.4, baseSymbolSize * 0.085);
  const selectedHaloPad2D = isSelected ? Math.max(5.5, siteSize2D * 0.16) : 0;

  const halfWidth2D =
    Math.max(Math.max(-minX2D, maxX2D) + padX2D, siteSize2D * 0.58) + selectedHaloPad2D;
  const heightAbove2D = Math.max(-minY2D, siteSize2D * 0.5) + padY2D + selectedHaloPad2D;
  const baseBelow2D =
    Math.max(maxY2D, siteSize2D * 0.5) + padY2D + shadowDy2D + selectedHaloPad2D;

  // 2. Exact 3D precinct bounds from `miniatureTargetPxForZoom` + `layoutMotifs3D` + `pitch`.
  const targetPx3D = hasMeasured ? measuredHeightPx : miniatureTargetPxForZoom(zoom);
  const unitPx3D = targetPx3D * (isSelected ? 1.04 : 1);
  const placements3D = layoutMotifs3D(motifs);

  let maxAbsX3D = 0;
  let southZ3D = 0;
  let northZ3D = 0;
  let maxHeightUnits3D = 0;
  for (const item of placements3D) {
    const halfFoot = ROTATED_HALF_EXTENT * item.scale;
    const ax = Math.abs(item.x) + halfFoot;
    const sz = item.z + halfFoot;
    const nz = -item.z + halfFoot;
    if (ax > maxAbsX3D) maxAbsX3D = ax;
    if (sz > southZ3D) southZ3D = sz;
    if (nz > northZ3D) northZ3D = nz;
    if (item.scale > maxHeightUnits3D) maxHeightUnits3D = item.scale;
  }

  // Match ground rim & selected gold ring proportions in lib/atlas-scene-3d.ts.
  const radiusX3D = Math.max(0.46, maxAbsX3D + 0.06);
  const radiusZ3D = Math.max(0.46, Math.max(southZ3D, northZ3D) + 0.06, radiusX3D * 0.68);
  const ringMult3D = isSelected ? 1.02 * 1.12 : 1.02;
  const frontGroundUnits3D = Math.max(southZ3D, radiusZ3D * ringMult3D);
  const backGroundUnits3D = Math.max(northZ3D, radiusZ3D * ringMult3D);

  const pitchRad = (Math.max(0, Math.min(75, pitch)) * Math.PI) / 180;
  const cosP = Math.cos(pitchRad);
  const sinP = Math.sin(pitchRad);

  const halfWidth3D = radiusX3D * ringMult3D * unitPx3D;
  const baseBelow3D = frontGroundUnits3D * unitPx3D * cosP * FRONT_EDGE_PERSPECTIVE_FACTOR;
  const heightAbove3D = Math.max(
    backGroundUnits3D * unitPx3D * cosP,
    maxHeightUnits3D * unitPx3D * sinP + backGroundUnits3D * unitPx3D * 0.55 * cosP,
  );

  // 3. Switch directly at z8 while preserving measured values and conservative 2D fallback clearance.
  const use3D = hasMeasured || zoom >= ZOOM_3D_SWITCH;

  const halfWidth = use3D ? Math.max(halfWidth2D, halfWidth3D) : halfWidth2D;
  const heightAbove = use3D ? Math.max(heightAbove2D, heightAbove3D) : heightAbove2D;
  const baseBelow = use3D ? Math.max(baseBelow2D, baseBelow3D) : baseBelow2D;

  const modelHeightPx = hasMeasured
    ? measuredHeightPx
    : Math.round(use3D ? Math.min(MAX_ESTIMATED_MODEL_HEIGHT_PX, unitPx3D) : siteSize2D);

  return {
    modelHeightPx,
    halfWidth,
    heightAbove,
    baseBelow,
    labelOffsetY: Math.ceil(baseBelow + LABEL_BREATHING_ROOM_PX),
  };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

export function rectInsideBounds(rect: Rect, bounds: Rect): boolean {
  return (
    rect.left >= bounds.left &&
    rect.right <= bounds.right &&
    rect.top >= bounds.top &&
    rect.bottom <= bounds.bottom
  );
}

/** Lightweight fallback used only when no DOM measurer is supplied (SSR / tests). */
export function estimateSiteLabelSize(label: string, isSelected: boolean): LabelSize {
  const maxWidth = isSelected ? SITE_LABEL_SELECTED_MAX_WIDTH_PX : SITE_LABEL_MAX_WIDTH_PX;
  const chromeX = isSelected ? 22 : 10;
  const textWidth = Math.max(1, label.trim().length) * (isSelected ? 7.6 : 6.8);
  const lines = Math.max(1, Math.ceil(textWidth / Math.max(1, maxWidth - chromeX)));
  return {
    width: Math.ceil(Math.min(maxWidth, textWidth + chromeX)),
    height: lines * (isSelected ? 19 : 17) + (isSelected ? 11 : 2),
  };
}

/**
 * Computes collision-free site labels for visible monuments, prioritizing the selected site and
 * unambiguous hovered site while keeping labels clear of 3D miniature silhouettes (up to 130px
 * at z9+), other labels, occluded UI chrome, and viewport edges.
 */
export function layoutSiteLabels(params: {
  sites: readonly ProjectedSite[];
  zoom: number;
  pitch: number;
  selectedGroupId: string;
  hoveredGroupId: string | null;
  viewport: ViewportSize;
  safeInsets: SafeInsets;
  occludedRects?: readonly Rect[];
  cityObstacles?: readonly Rect[];
  greatSiteIds?: ReadonlySet<string>;
  maxLabels?: number;
  measureLabel?: LabelMeasurer;
}): PlacedSiteLabel[] {
  const {
    sites,
    zoom,
    pitch,
    selectedGroupId,
    hoveredGroupId,
    viewport,
    safeInsets,
    occludedRects = [],
    cityObstacles = [],
    greatSiteIds,
    maxLabels = MAX_VISIBLE_SITE_LABELS,
    measureLabel,
  } = params;

  if (viewport.width <= 0 || viewport.height <= 0) return [];

  const safeBounds: Rect = {
    left: safeInsets.left,
    right: Math.max(safeInsets.left, viewport.width - safeInsets.right),
    top: safeInsets.top,
    bottom: Math.max(safeInsets.top, viewport.height - safeInsets.bottom),
  };

  // Build model exclusion boxes for all sites whose silhouette could intersect the viewport.
  const modelBoxes: (Rect & { ownerId: string })[] = [];
  const footprintById = new Map<string, ModelFootprint>();
  const candidates: ProjectedSite[] = [];

  for (const site of sites) {
    if (!Number.isFinite(site.x) || !Number.isFinite(site.y)) continue;
    if (
      site.x < -MODEL_CULL_MARGIN_PX ||
      site.x > viewport.width + MODEL_CULL_MARGIN_PX ||
      site.y < -MODEL_CULL_MARGIN_PX ||
      site.y > viewport.height + MODEL_CULL_MARGIN_PX
    ) {
      continue;
    }

    const isSelected = site.id === selectedGroupId;
    const isHovered = Boolean(hoveredGroupId && site.id === hoveredGroupId);
    const footprint = estimateModelFootprint({
      zoom,
      pitch,
      motifCount: site.motifCount,
      isSelected,
      measuredHeightPx: site.modelHeightPx,
    });
    footprintById.set(site.id, footprint);
    modelBoxes.push({
      ownerId: site.id,
      left: site.x - footprint.halfWidth,
      right: site.x + footprint.halfWidth,
      top: site.y - footprint.heightAbove,
      bottom: site.y + footprint.baseBelow,
    });

    const anchorInViewport =
      site.x >= 0 && site.x <= viewport.width && site.y >= 0 && site.y <= viewport.height;
    if (!anchorInViewport) continue;

    if (zoom < SITE_LABEL_MIN_ZOOM && !isSelected && !isHovered) continue;
    candidates.push(site);
  }

  if (candidates.length === 0) return [];

  candidates.sort((a, b) => {
    const aSel = a.id === selectedGroupId;
    const bSel = b.id === selectedGroupId;
    if (aSel !== bSel) return aSel ? -1 : 1;

    const aHov = Boolean(hoveredGroupId && a.id === hoveredGroupId);
    const bHov = Boolean(hoveredGroupId && b.id === hoveredGroupId);
    if (aHov !== bHov) return aHov ? -1 : 1;

    const aGreat = Boolean(greatSiteIds?.has(a.id));
    const bGreat = Boolean(greatSiteIds?.has(b.id));
    if (aGreat !== bGreat) return aGreat ? -1 : 1;

    if (a.isUnesco !== b.isUnesco) return a.isUnesco ? -1 : 1;
    if (a.entryCount !== b.entryCount) return b.entryCount - a.entryCount;
    return a.label.localeCompare(b.label);
  });

  const placedBoxes: Rect[] = [];
  const placed: PlacedSiteLabel[] = [];

  for (const site of candidates) {
    if (placed.length >= maxLabels) break;

    const isSelected = site.id === selectedGroupId;
    const isHovered = Boolean(hoveredGroupId && site.id === hoveredGroupId);
    const measured = measureLabel?.(site.label, isSelected);
    const hasMeasuredSize =
      measured !== undefined &&
      Number.isFinite(measured.width) &&
      measured.width > 0 &&
      Number.isFinite(measured.height) &&
      measured.height > 0;
    const size = hasMeasuredSize ? measured : estimateSiteLabelSize(site.label, isSelected);
    const labelWidth = Math.ceil(size.width);
    const labelHeight = Math.ceil(size.height);
    const halfW = labelWidth / 2;
    const footprint = footprintById.get(site.id);
    const belowOffsetY = footprint?.labelOffsetY ?? 20;
    const aboveOffsetY = -Math.ceil(
      (footprint?.heightAbove ?? 20) + LABEL_BREATHING_ROOM_PX + labelHeight,
    );
    const rightOffsetX = Math.ceil((footprint?.halfWidth ?? 16) + 8 + halfW);
    const leftOffsetX = -rightOffsetX;
    const sideOffsetY = -Math.round(labelHeight / 2);

    let offsetX = 0;
    let offsetY = belowOffsetY;
    let labelBox: Rect | null = null;

    if (!isSelected) {
      const candidateOffsets: readonly [number, number][] = [
        [0, belowOffsetY],
        [0, aboveOffsetY],
        [rightOffsetX, sideOffsetY],
        [leftOffsetX, sideOffsetY],
      ];

      for (const [candX, candY] of candidateOffsets) {
        const centerX = site.x + candX;
        const box: Rect = {
          left: centerX - halfW - LABEL_COLLISION_PAD_X,
          right: centerX + halfW + LABEL_COLLISION_PAD_X,
          top: site.y + candY,
          bottom: site.y + candY + labelHeight,
        };
        if (!rectInsideBounds(box, safeBounds)) continue;
        if (occludedRects.some((rect) => rectsOverlap(box, rect))) continue;
        if (cityObstacles.some((rect) => rectsOverlap(box, rect))) continue;
        if (placedBoxes.some((placedBox) => rectsOverlap(box, placedBox))) continue;
        if (modelBoxes.some((m) => m.ownerId !== site.id && rectsOverlap(box, m))) continue;
        offsetX = candX;
        offsetY = candY;
        labelBox = box;
        break;
      }

      if (!labelBox) continue;
    } else {
      if (site.x < safeBounds.left || site.x > safeBounds.right) continue;
      const safeWidth = safeBounds.right - safeBounds.left;
      let clampedOffsetX: number;
      if (labelWidth >= safeWidth) {
        clampedOffsetX = Math.round((safeBounds.left + safeBounds.right) / 2 - site.x);
      } else {
        const clampedCenterX = Math.max(
          safeBounds.left + halfW,
          Math.min(safeBounds.right - halfW, site.x),
        );
        clampedOffsetX = Math.round(clampedCenterX - site.x);
      }

      const trySelectedOffset = (candX: number, candY: number): Rect | null => {
        const centerX = site.x + candX;
        const top = site.y + candY;
        const rendered: Rect = {
          left: centerX - halfW,
          right: centerX + halfW,
          top,
          bottom: top + labelHeight,
        };
        if (!rectInsideBounds(rendered, safeBounds)) return null;
        if (occludedRects.some((rect) => rectsOverlap(rendered, rect))) return null;
        if (cityObstacles.some((rect) => rectsOverlap(rendered, rect))) return null;
        if (modelBoxes.some((m) => m.ownerId !== site.id && rectsOverlap(rendered, m))) return null;
        return {
          left: rendered.left - LABEL_COLLISION_PAD_X,
          right: rendered.right + LABEL_COLLISION_PAD_X,
          top: rendered.top,
          bottom: rendered.bottom,
        };
      };

      const selectedCandidates: readonly [number, number][] = [
        [clampedOffsetX, belowOffsetY],
        [clampedOffsetX, aboveOffsetY],
        [rightOffsetX, sideOffsetY],
        [leftOffsetX, sideOffsetY],
      ];

      for (const [candX, candY] of selectedCandidates) {
        const candidateBox = trySelectedOffset(candX, candY);
        if (candidateBox) {
          offsetX = candX;
          offsetY = candY;
          labelBox = candidateBox;
          break;
        }
      }

      if (!labelBox) continue;
    }

    placedBoxes.push(labelBox);
    placed.push({
      id: site.id,
      label: site.label,
      coordinates: site.coordinates,
      isSelected,
      isHovered: !isSelected && isHovered,
      offsetX,
      offsetY,
      width: labelWidth,
      height: labelHeight,
    });
  }

  return placed;
}
