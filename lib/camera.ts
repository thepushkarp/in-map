/** [west, south, east, north] enclosing all eight countries, including the southern Maldives. */
export const REGION_BOUNDS: [number, number, number, number] = [60, -1, 98, 39];

/** Wider than the region for landscape framing, inside the surrounding land data. */
export const MAX_BOUNDS: [number, number, number, number] = [0, -32, 172, 68];

export const MAX_ZOOM = 10;

/** Zoom level at which each tier of city marker appears. Tier 1 (metros) is always shown. */
export const CITY_TIER_ZOOM = { 2: 4.8, 3: 5.6 } as const;

/** Zoom a city is flown to; the camera never zooms out to reach it. */
export const CITY_FOCUS_ZOOM = { 1: 6, 2: 6.5, 3: 7 } as const;

/** The extra top space clears the title plate, which wraps on narrow screens. */
export const REGION_FIT_PADDING = { top: 80, bottom: 24, left: 24, right: 24 };

/** Must match `--panel-width` in app/globals.css and the breakpoint in PlacePanel.module.css. */
const PANEL_WIDTH = 380;
const DESKTOP_MIN_WIDTH = 860;
/** Share of the viewport height the bottom sheet covers on narrow screens; must match `--sheet-height` (52dvh) in app/globals.css. */
const SHEET_HEIGHT_SHARE = 0.52;

/** Whether the place panel is a side drawer (true) or a bottom sheet (false) at this width. */
export const isDesktopWidth = (width: number): boolean => width >= DESKTOP_MIN_WIDTH;

/**
 * Pixel offset for `flyTo` that centres the target in the part of the map the place panel
 * leaves visible: left of the drawer on wide screens, above the bottom sheet on narrow ones.
 * An offset applies to one move only. Camera `padding` would persist after the panel closes and
 * leave the map permanently off-centre.
 */
export function panelOffset(viewportWidth: number, viewportHeight: number): [number, number] {
  if (isDesktopWidth(viewportWidth)) return [-PANEL_WIDTH / 2, 0];
  return [0, -Math.round((viewportHeight * SHEET_HEIGHT_SHARE) / 2)];
}
