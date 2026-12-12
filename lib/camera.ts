/** [west, south, east, north] enclosing all eight countries, including the southern Maldives. */
export const REGION_BOUNDS: [number, number, number, number] = [60, -1, 98, 39];

/** Allows closely spaced sites (e.g. Nalanda, Sarnath) to separate cleanly at close range. */
export const MAX_ZOOM = 13;

/** Minimum zoom when focusing a selected site; always above clusterMaxZoom (8) so it unclusters. */
export const SITE_FOCUS_ZOOM = 9;

/** Cap when expanding a clicked cluster so closely spaced points remain comfortably framed. */
export const CLUSTER_MAX_EXPANSION_ZOOM = 12;

/** The extra top space clears the engraved atlas cartouche and filter key. */
export const REGION_FIT_PADDING = { top: 112, bottom: 24, left: 24, right: 24 };

/** Must match `--panel-width` in app/globals.css and the breakpoint in PlacePanel.module.css. */
const PANEL_WIDTH = 400;
const DESKTOP_MIN_WIDTH = 860;
/** Share of the viewport covered by the preview sheet. Keep in sync with `--sheet-height` in app/globals.css. */
const SHEET_HEIGHT_SHARE = 0.42;

/** Whether the place panel is a side drawer (true) or a bottom sheet (false) at this width. */
export const isDesktopWidth = (width: number): boolean => width >= DESKTOP_MIN_WIDTH;

/**
 * Pixel offset for `flyTo` that centres the target in the part of the map the place panel
 * leaves visible: left of the drawer on wide screens, above the preview sheet on narrow ones.
 * An offset applies to one move only. Camera `padding` would persist after the panel closes and
 * leave the map permanently off-centre.
 */
export function panelOffset(viewportWidth: number, viewportHeight: number): [number, number] {
  if (isDesktopWidth(viewportWidth)) return [-PANEL_WIDTH / 2, 0];
  return [0, -Math.round((viewportHeight * SHEET_HEIGHT_SHARE) / 2)];
}
