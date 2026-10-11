/** [west, south, east, north] enclosing every state and union territory, with a margin for the islands. */
export const INDIA_BOUNDS: [number, number, number, number] = [68, 6.5, 97.5, 37.5];

/** The camera may not pan past this box; it is smaller than the data in public/geo so no edge shows. */
export const MAX_BOUNDS: [number, number, number, number] = [46, -8, 114, 48];

export const MAX_ZOOM = 10;
/**
 * Low enough for a phone-width screen to frame all of India (about zoom 3.0 at 390px); a higher
 * floor would crop it. `minZoomFor` raises the floor for wider screens.
 */
export const ABSOLUTE_MIN_ZOOM = 2.8;

/** Zoom level at which each tier of city marker appears. Tier 1 (metros) is always shown. */
export const CITY_TIER_ZOOM = { 2: 4.8, 3: 5.6 } as const;

/** Zoom a city is flown to; the camera never zooms out to reach it. */
export const CITY_FOCUS_ZOOM = { 1: 6, 2: 6.5, 3: 7 } as const;

/** Space kept around India when the whole country is framed; the extra top clears the title plate. */
export const INDIA_FIT_PADDING = { top: 64, bottom: 24, left: 24, right: 24 };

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
export function panelOffset(): [number, number] {
  if (isDesktopWidth(window.innerWidth)) return [-PANEL_WIDTH / 2, 0];
  return [0, -Math.round((window.innerHeight * SHEET_HEIGHT_SHARE) / 2)];
}

/**
 * Lowest zoom at which the viewport still fits inside the land data (about 76 degrees of
 * longitude). Zooming out further would expose the straight edge where the data ends.
 */
export function minZoomFor(viewportWidth: number): number {
  const DATA_SPAN_DEGREES = 76;
  const TILE_SIZE = 512;
  return Math.max(ABSOLUTE_MIN_ZOOM, Math.log2((viewportWidth * 360) / (TILE_SIZE * DATA_SPAN_DEGREES)));
}
