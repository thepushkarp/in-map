/** Default mobile sheet preview height as a percentage of viewport height. Keep in sync with `--sheet-height` in app/globals.css. */
export const DEFAULT_SHEET_PERCENT = 42;

/** Minimum resting height as a percentage of viewport height. */
export const MIN_SHEET_PERCENT = 18;

/** Floor in pixels so the header and site title stay usable on short landscape viewports. */
export const MIN_SHEET_HEIGHT_PX = 128;

/** Full-screen sheet height as a percentage of viewport height. */
export const MAX_SHEET_PERCENT = 100;

/** Minimum height allowed while actively dragging so the grip stays under the pointer. */
const MIN_DRAG_HEIGHT_PX = 32;

/** Maximum pixel threshold below which releasing the sheet dismisses it. */
const MAX_DISMISS_HEIGHT_PX = 104;

/** Minimum pixel threshold below which releasing the sheet dismisses it (for short landscape screens). */
const MIN_DISMISS_HEIGHT_PX = 64;

/** Viewport share used to scale the dismiss threshold on intermediate viewports. */
const DISMISS_HEIGHT_SHARE = 0.16;

/** Within this margin of the top edge (or percentage), snap cleanly to 100% fullscreen. */
const FULLSCREEN_SNAP_MARGIN_PX = 28;
const FULLSCREEN_SNAP_PERCENT = 95;

/**
 * Vertical clearance above the sheet required to keep the bottom-left bar and bottom-right
 * zoom/scale column clear of the top title plate and compass on mobile.
 */
export const MAP_CONTROLS_CLEARANCE_PX = 176;

export type SheetReleaseResult =
  | { action: "dismiss" }
  | { action: "set"; percent: number };

/** Clamps live pointer-drag height in pixels between the drag floor and the full viewport. */
export function clampDragSheetHeightPx(heightPx: number, viewportHeight: number): number {
  if (viewportHeight <= 0) return 0;
  const minPx = Math.min(MIN_DRAG_HEIGHT_PX, viewportHeight);
  return Math.max(minPx, Math.min(viewportHeight, heightPx));
}

/** Minimum resting height as a percentage of `viewportHeight`, enforcing both `MIN_SHEET_PERCENT` and `MIN_SHEET_HEIGHT_PX`. */
export function minSheetPercent(viewportHeight: number): number {
  if (viewportHeight <= 0) return MIN_SHEET_PERCENT;
  const minRestingPx = Math.min(
    viewportHeight,
    Math.max(MIN_SHEET_HEIGHT_PX, viewportHeight * (MIN_SHEET_PERCENT / 100)),
  );
  return Math.min(MAX_SHEET_PERCENT, Math.round((minRestingPx / viewportHeight) * 1000) / 10);
}

/** Clamps a resting sheet percentage between the viewport-aware minimum floor and 100%. */
export function clampRestingSheetPercent(percent: number, viewportHeight: number): number {
  const minPercent = minSheetPercent(viewportHeight);
  return Math.max(minPercent, Math.min(MAX_SHEET_PERCENT, Math.round(percent * 10) / 10));
}

/**
 * Resolves where the mobile sheet should settle when the user releases a drag:
 * - dismisses if pulled into the bottom dismiss zone,
 * - snaps cleanly to 100% if pulled near the top edge,
 * - otherwise stays at the exact percentage the user dragged it to (above the minimum usable floor).
 */
export function resolveSheetRelease(heightPx: number, viewportHeight: number): SheetReleaseResult {
  if (viewportHeight <= 0) return { action: "set", percent: DEFAULT_SHEET_PERCENT };

  const dismissThreshold = Math.min(
    viewportHeight * 0.5,
    Math.max(MIN_DISMISS_HEIGHT_PX, Math.min(MAX_DISMISS_HEIGHT_PX, viewportHeight * DISMISS_HEIGHT_SHARE)),
  );
  if (heightPx < dismissThreshold) return { action: "dismiss" };

  const rawPercent = (heightPx / viewportHeight) * 100;
  if (viewportHeight - heightPx <= FULLSCREEN_SNAP_MARGIN_PX || rawPercent >= FULLSCREEN_SNAP_PERCENT) {
    return { action: "set", percent: MAX_SHEET_PERCENT };
  }

  return { action: "set", percent: clampRestingSheetPercent(rawPercent, viewportHeight) };
}

/** Whether a sheet at `heightPx` leaves too little room above it for the floating mobile map controls. */
export function shouldHideMapControls(heightPx: number, viewportHeight: number): boolean {
  if (viewportHeight <= 0) return false;
  return viewportHeight - heightPx < MAP_CONTROLS_CLEARANCE_PX;
}

/** Whether a resting sheet percentage represents the full-screen state. */
export function isFullScreenSheet(percent: number): boolean {
  return percent >= 99;
}

/** Formats a resting percentage into a CSS `dvh` height token, or null when using the default token. */
export function sheetHeightCss(percent: number): string | null {
  if (Math.abs(percent - DEFAULT_SHEET_PERCENT) < 0.05) return null;
  if (isFullScreenSheet(percent)) return `${MAX_SHEET_PERCENT}dvh`;
  return `${percent}dvh`;
}
