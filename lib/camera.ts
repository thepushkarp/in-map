/**
 * [west, south, east, north] framing the Indian subcontinent so the physical landmass dominates
 * landscape viewports while keeping Sri Lanka, the Indus, the Brahmaputra, and the Himalayan arc
 * comfortably in view.
 */
export const REGION_BOUNDS: [number, number, number, number] = [66, 6, 97, 36];

/**
 * [west, south, east, north] framing northern & central India (the Gupta heartland plus Ajanta
 * and the Deccan) tightly on narrow mobile viewports so half the phone screen isn't empty ocean.
 */
export const MOBILE_REGION_BOUNDS: [number, number, number, number] = [69.0, 18.5, 92.0, 31.0];

/**
 * [west, south, east, north] maximum interactive camera bounds (`maxBounds`) for the public atlas
 * and Curator Studio placement map (with `renderWorldCopies={false}`). Strictly inset inside
 * `TERRAIN_BOUNDS` ([30, -8, 136, 48]) and aligned with the regional coastline envelope so viewers
 * can zoom out across all of India and its neighbouring regions without panning into empty world space.
 */
export const ATLAS_BOUNDS: [number, number, number, number] = [36, -6, 128, 46];

/** Allows closely spaced monuments (e.g. Nalanda, Sarnath) to separate cleanly at close range. */
export const MAX_ZOOM = 17.5;

/** Close diorama focus zoom when inspecting a selected monument. */
export const SITE_FOCUS_ZOOM = 11.5;

/** Oblique diorama camera pitch (degrees) when focusing a selected monument. */
export const SITE_FOCUS_PITCH = 48;

/** Maximum interactive pitch (degrees); stays comfortably above focus pitch without horizon clipping. */
export const MAX_PITCH = 60;

/** Gentle tilted 3D relief landing pitch (degrees) looking north toward the Himalayas. */
export const OPENING_PITCH = 30;

/** Flat overhead (2D) pitch and north-up bearing for the Flat/2D toggle and overview resets. */
export const OVERVIEW_PITCH = 0;
export const OVERVIEW_BEARING = 0;

/** Target pitch (degrees) when toggling from overhead into 3D perspective. */
export const TILT_TOGGLE_PITCH = 48;

/** Pitch threshold (degrees) at or above which the tilt control reads as active (3D view). */
export const TILT_ACTIVE_THRESHOLD_DEG = 8;

/** Default overview fit padding for landscape desktop viewports. */
export const REGION_FIT_PADDING = { top: 56, bottom: 24, left: 20, right: 20 };

/** Compact mobile overview fit padding clearing the top cartouche/filter trigger and bottom bar. */
const MOBILE_REGION_FIT_PADDING = { top: 112, bottom: 52, left: 14, right: 14 };

/** Must match `--panel-width` in app/globals.css and the breakpoint in PlacePanel.module.css. */
const PANEL_WIDTH = 400;
const DESKTOP_MIN_WIDTH = 860;
/** Share of the viewport covered by the preview sheet. Keep in sync with `--sheet-height` in app/globals.css. */
const SHEET_HEIGHT_SHARE = 0.42;

/** MapLibre Web Mercator world size in CSS pixels at zoom 0. */
const MERCATOR_WORLD_PX_AT_Z0 = 512;
/** Maximum Web Mercator latitude (degrees) to keep projection finite. */
const MAX_MERCATOR_LAT = 85.05112878;
/** Default MapLibre vertical field of view (degrees) used if a caller omits or reports invalid FOV. */
const DEFAULT_VERTICAL_FOV_DEG = 36.87;
/** Floor for the perspective denominator so pitch + fov/2 near 90° cannot invert or divide by zero. */
const MIN_PERSPECTIVE_DENOM = 0.05;
const CAMERA_ZOOM_EPSILON = 1e-6;
const CAMERA_MERCATOR_EPSILON = 1e-9;
/** Normalized Mercator distance below which two coordinates are treated as identical (~4 mm at equator). */
const SAME_COORDINATE_EPSILON = 1e-10;
/**
 * Projected separation (CSS px before pitch) at `SITE_FOCUS_ZOOM` below which adjacent 3D models
 * crowd each other and warrant closer framing (~0.044° E–W, preserving Sanchi 001 / Udayagiri at z11.5).
 */
const CROWDED_SITE_SEPARATION_PX = 180;
/** Target projected separation (CSS px before pitch) to the nearest distinct site when crowded. */
const TARGET_NEARBY_SEPARATION_PX = 230;

export type FitPadding = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

/** Whether the place panel is a side drawer (true) or a bottom sheet (false) at this width. */
export const isDesktopWidth = (width: number): boolean => width >= DESKTOP_MIN_WIDTH;

/** Viewport-aware subcontinent framing bounds: full subcontinent on desktop, northern/central heartland on mobile. */
export function overviewBounds(viewportWidth: number): [number, number, number, number] {
  return isDesktopWidth(viewportWidth) ? REGION_BOUNDS : MOBILE_REGION_BOUNDS;
}

/** Viewport-aware fitBounds padding so the subcontinent dominates desktop while clearing mobile chrome. */
export function overviewFitPadding(viewportWidth: number): FitPadding {
  return isDesktopWidth(viewportWidth) ? REGION_FIT_PADDING : MOBILE_REGION_FIT_PADDING;
}

/**
 * Pixel offset for `flyTo`/`easeTo` that centres the target in the part of the map the place panel
 * leaves visible: left of the drawer on wide screens, above the preview sheet on narrow ones.
 * An offset applies to one move only (including at oblique pitch), unlike persistent camera `padding`.
 */
export function panelOffset(viewportWidth: number, viewportHeight: number): [number, number] {
  if (isDesktopWidth(viewportWidth)) return [-PANEL_WIDTH / 2, 0];
  return [0, -Math.round((viewportHeight * SHEET_HEIGHT_SHARE) / 2)];
}

/** Whether the current camera pitch is visibly tilted (3D view) rather than overhead. */
export function isTiltedPitch(pitch: number): boolean {
  return pitch >= TILT_ACTIVE_THRESHOLD_DEG;
}

/** Next pitch target for the tilt/overhead toggle button. */
export function nextTogglePitch(currentPitch: number): number {
  return isTiltedPitch(currentPitch) ? OVERVIEW_PITCH : TILT_TOGGLE_PITCH;
}

/** Whether the user prefers reduced motion via the OS/browser media query. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Resolves animation duration to 0 when reduced motion is preferred. */
export function cameraDuration(
  defaultMs: number,
  reducedMotion: boolean = prefersReducedMotion(),
): number {
  return reducedMotion ? 0 : defaultMs;
}

/** Common MapLibre animation options that honor `prefers-reduced-motion`. */
export function cameraMotionOptions(
  defaultMs: number,
  reducedMotion: boolean = prefersReducedMotion(),
): { duration: number; animate: boolean } {
  return reducedMotion ? { duration: 0, animate: false } : { duration: defaultMs, animate: true };
}

export type SiteFocusCameraOptions = {
  resetZoom?: boolean;
  reducedMotion?: boolean;
  nearbyCoordinates?: readonly (readonly [number, number])[];
};

export type SiteFocusCamera = {
  center: [number, number];
  zoom: number;
  pitch: number;
  offset: [number, number];
  duration: number;
  animate: boolean;
};

function projectMercatorNormalized(
  coordinates: readonly [number, number],
): [number, number] {
  const [lng, lat] = coordinates;
  const x = (lng + 180) / 360;
  const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  const rad = (clampedLat * Math.PI) / 180;
  const y = (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
  return [x, y];
}

function unprojectMercatorNormalized(x: number, y: number): [number, number] {
  const lng = x * 360 - 180;
  const n = Math.PI * (1 - 2 * y);
  const lat = (Math.atan(Math.sinh(n)) * 180) / Math.PI;
  return [lng, lat];
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export type ConstrainCameraInput = {
  center: readonly [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
  width: number;
  height: number;
  fov?: number;
  bounds?: readonly [number, number, number, number];
  maxZoom?: number;
};

export type ConstrainedCamera = {
  center: [number, number];
  zoom: number;
  changed: boolean;
};

/**
 * Pitch- and bearing-aware Mercator camera constraint that keeps all 4 ground-plane viewport
 * corners (and the flat unpitched footprint, so MapLibre's flat `maxBounds` never undoes it)
 * inside `bounds`. Raises minimum zoom using symmetric max horizontal/vertical extents so tilted
 * min-zoom views stay centred near India, then clamps the camera centre in Mercator space.
 */
export function constrainCameraToBounds(input: ConstrainCameraInput): ConstrainedCamera {
  const {
    center,
    zoom,
    pitch,
    bearing,
    width,
    height,
    fov = DEFAULT_VERTICAL_FOV_DEG,
    bounds = ATLAS_BOUNDS,
    maxZoom = MAX_ZOOM,
  } = input;

  const currentCenter: [number, number] = [center[0], center[1]];
  if (
    !Number.isFinite(center[0]) ||
    !Number.isFinite(center[1]) ||
    !Number.isFinite(zoom) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return { center: currentCenter, zoom, changed: false };
  }

  const safeFovDeg = Number.isFinite(fov) && fov > 1 && fov < 175 ? fov : DEFAULT_VERTICAL_FOV_DEG;
  const safePitchDeg = Number.isFinite(pitch) ? clampNumber(pitch, 0, 85) : 0;
  const safeBearingDeg = Number.isFinite(bearing) ? bearing : 0;

  const halfW = width / 2;
  const halfH = height / 2;
  const fovRad = (safeFovDeg * Math.PI) / 180;
  const pitchRad = (safePitchDeg * Math.PI) / 180;
  const bearingRad = (safeBearingDeg * Math.PI) / 180;

  const cameraDistance = halfH / Math.tan(fovRad / 2);
  const tanPitch = Math.tan(pitchRad);
  const cosPitch = Math.cos(pitchRad);
  const cosB = Math.cos(bearingRad);
  const sinB = Math.sin(bearingRad);

  // Seed with the flat unpitched footprint so flat maxBounds stays a superset of this clamp.
  let minDx = -halfW;
  let maxDx = halfW;
  let minDy = -halfH;
  let maxDy = halfH;

  for (const sx of [-halfW, halfW]) {
    for (const sy of [-halfH, halfH]) {
      const denom = Math.max(MIN_PERSPECTIVE_DENOM, 1 + (sy * tanPitch) / cameraDistance);
      const gx = sx / denom;
      const gy = sy / (denom * cosPitch);
      // At bearing +90°, screen UP (gy < 0) points EAST (dx > 0).
      const dx = gx * cosB - gy * sinB;
      const dy = gx * sinB + gy * cosB;
      if (dx < minDx) minDx = dx;
      if (dx > maxDx) maxDx = dx;
      if (dy < minDy) minDy = dy;
      if (dy > maxDy) maxDy = dy;
    }
  }

  const westExtent = -minDx;
  const eastExtent = maxDx;
  const northExtent = -minDy;
  const southExtent = maxDy;
  const symHalfX = Math.max(westExtent, eastExtent);
  const symHalfY = Math.max(northExtent, southExtent);

  const [westX, northY] = projectMercatorNormalized([bounds[0], bounds[3]]);
  const [eastX, southY] = projectMercatorNormalized([bounds[2], bounds[1]]);
  const spanX = eastX - westX;
  const spanY = southY - northY;
  if (spanX <= 0 || spanY <= 0) {
    return { center: currentCenter, zoom, changed: false };
  }

  const minWorldSize = Math.max((2 * symHalfX) / spanX, (2 * symHalfY) / spanY);
  const minZoom = Math.min(maxZoom, Math.log2(minWorldSize / MERCATOR_WORLD_PX_AT_Z0));
  const zoomChanged = zoom < minZoom - CAMERA_ZOOM_EPSILON;
  const targetZoom = zoomChanged ? minZoom : zoom;
  const worldSize = MERCATOR_WORLD_PX_AT_Z0 * Math.pow(2, targetZoom);

  const [centerX, centerY] = projectMercatorNormalized(center);
  const minCenterX = westX + westExtent / worldSize;
  const maxCenterX = eastX - eastExtent / worldSize;
  const minCenterY = northY + northExtent / worldSize;
  const maxCenterY = southY - southExtent / worldSize;

  const clampedX =
    minCenterX <= maxCenterX ? clampNumber(centerX, minCenterX, maxCenterX) : (westX + eastX) / 2;
  const clampedY =
    minCenterY <= maxCenterY ? clampNumber(centerY, minCenterY, maxCenterY) : (northY + southY) / 2;

  const centerChanged =
    Math.abs(clampedX - centerX) > CAMERA_MERCATOR_EPSILON ||
    Math.abs(clampedY - centerY) > CAMERA_MERCATOR_EPSILON;

  if (!zoomChanged && !centerChanged) {
    return { center: currentCenter, zoom, changed: false };
  }

  return {
    center: centerChanged ? unprojectMercatorNormalized(clampedX, clampedY) : currentCenter,
    zoom: targetZoom,
    changed: true,
  };
}

function siteFocusDefaultZoom(
  coordinates: readonly [number, number],
  nearbyCoordinates?: readonly (readonly [number, number])[],
): number {
  if (!nearbyCoordinates || nearbyCoordinates.length === 0) {
    return SITE_FOCUS_ZOOM;
  }

  const [x0, y0] = projectMercatorNormalized(coordinates);
  let nearestNormDist = Number.POSITIVE_INFINITY;

  for (const other of nearbyCoordinates) {
    if (other[0] === coordinates[0] && other[1] === coordinates[1]) continue;
    const [x1, y1] = projectMercatorNormalized(other);
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (!Number.isFinite(dist) || dist <= SAME_COORDINATE_EPSILON) continue;
    if (dist < nearestNormDist) {
      nearestNormDist = dist;
    }
  }

  if (!Number.isFinite(nearestNormDist)) {
    return SITE_FOCUS_ZOOM;
  }

  const pxAtDefaultZoom =
    nearestNormDist * MERCATOR_WORLD_PX_AT_Z0 * Math.pow(2, SITE_FOCUS_ZOOM);
  if (pxAtDefaultZoom >= CROWDED_SITE_SEPARATION_PX) {
    return SITE_FOCUS_ZOOM;
  }

  const separationZoom = Math.log2(
    TARGET_NEARBY_SEPARATION_PX / (nearestNormDist * MERCATOR_WORLD_PX_AT_Z0),
  );
  return Math.min(MAX_ZOOM, Math.max(SITE_FOCUS_ZOOM, separationZoom));
}

/**
 * Computes camera parameters for focusing a single monument close-up at oblique diorama pitch,
 * offset cleanly for the desktop drawer or phone bottom sheet, and zooming closer when a distinct
 * nearby monument would otherwise interpenetrate at the default focus zoom.
 */
export function siteFocusCamera(
  coordinates: readonly [number, number],
  currentZoom: number,
  viewportWidth: number,
  viewportHeight: number,
  options?: SiteFocusCameraOptions,
): SiteFocusCamera {
  const baseZoom = siteFocusDefaultZoom(coordinates, options?.nearbyCoordinates);
  const targetZoom = options?.resetZoom
    ? baseZoom
    : Math.min(MAX_ZOOM, Math.max(currentZoom, baseZoom));
  const motion = cameraMotionOptions(1100, options?.reducedMotion);
  return {
    center: [coordinates[0], coordinates[1]],
    zoom: targetZoom,
    pitch: SITE_FOCUS_PITCH,
    offset: panelOffset(viewportWidth, viewportHeight),
    ...motion,
  };
}

export type OverviewResetCamera = {
  bounds: [number, number, number, number];
  padding: FitPadding;
  pitch: number;
  bearing: number;
  duration: number;
  animate: boolean;
};

/**
 * Computes camera parameters for resetting the subcontinent overview, defaulting to the gentle
 * 3D relief `OPENING_PITCH` (30°) unless a caller explicitly overrides `pitch` (e.g. `OVERVIEW_PITCH`).
 */
export function overviewResetCamera(
  viewportWidth: number,
  options?: { reducedMotion?: boolean; pitch?: number },
): OverviewResetCamera {
  const motion = cameraMotionOptions(900, options?.reducedMotion);
  return {
    bounds: overviewBounds(viewportWidth),
    padding: overviewFitPadding(viewportWidth),
    pitch: options?.pitch ?? OPENING_PITCH,
    bearing: OVERVIEW_BEARING,
    ...motion,
  };
}
