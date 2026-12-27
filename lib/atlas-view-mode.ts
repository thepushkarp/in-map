import type { ReignId } from "@/data/reigns";
import {
  ALL_SITES_LAYERS,
  POLITICAL_LAYERS,
  isPoliticalView,
  type LayerId,
  type LayerState,
} from "@/components/MapLayers";

/** The reign shown by "India at the peak of Gupta Empire": the empire at its widest. */
export const PEAK_REIGN_ID: ReignId = "chandragupta-ii";

export type AtlasViewModeState = {
  layers: LayerState;
  activeReignId: ReignId;
  timelineExpanded: boolean;
  timelinePlaying: boolean;
};

export const DEFAULT_ATLAS_VIEW_MODE: AtlasViewModeState = {
  layers: ALL_SITES_LAYERS,
  activeReignId: "all",
  timelineExpanded: false,
  timelinePlaying: false,
};

function hasAnyVisibleLayer(layers: LayerState): boolean {
  return (
    layers.monuments ||
    layers.inscriptions ||
    layers.cities ||
    layers.boundaries ||
    layers.kingdoms
  );
}

/**
 * Canonical reset shared by BOTH the top-left "Back to all monuments" button and the
 * bottom ReignTimeline "×" close/reset button so both controls reset identically.
 */
export function resetAtlasViewMode(): AtlasViewModeState {
  return { ...DEFAULT_ATLAS_VIEW_MODE };
}

/**
 * Toggles the top-left "India at the peak of Gupta Empire" clean political map mode.
 * - Entering: hides monument clutter, shows Political boundaries + Contemporary kingdoms
 *   at Chandragupta II's peak, and opens the bottom ReignTimeline so the reader can inspect
 *   the peak or step through other reigns in clean political view.
 * - Exiting: performs the exact same canonical reset as the bottom ReignTimeline "×" button.
 */
export function togglePeakPoliticalView(
  state: AtlasViewModeState,
): { next: AtlasViewModeState; shouldFrameSubcontinent: boolean } {
  if (isPoliticalView(state.layers)) {
    return {
      next: resetAtlasViewMode(),
      shouldFrameSubcontinent: false,
    };
  }
  return {
    next: {
      layers: POLITICAL_LAYERS,
      activeReignId: PEAK_REIGN_ID,
      timelineExpanded: true,
      timelinePlaying: false,
    },
    shouldFrameSubcontinent: true,
  };
}

/**
 * Opens or collapses the bottom ReignTimeline drawer.
 * Opening from "All eras" jumps to Chandragupta II's peak while keeping monuments, inscriptions,
 * and ancient cities visible (differentiating it from the clean political map shortcut).
 */
export function setTimelineDrawerExpanded(
  state: AtlasViewModeState,
  expanded: boolean,
): AtlasViewModeState {
  return {
    ...state,
    timelineExpanded: expanded,
    activeReignId: expanded && state.activeReignId === "all" ? PEAK_REIGN_ID : state.activeReignId,
  };
}

/**
 * Selects a reign stop from the bottom ReignTimeline.
 * Selecting "all" turns off reign-specific political overlays and restores site layers if the user
 * was in clean political view so the map can never become blank.
 */
export function selectReignStop(
  state: AtlasViewModeState,
  id: ReignId,
  options?: { fromPlayback?: boolean },
): AtlasViewModeState {
  const timelinePlaying = options?.fromPlayback ? state.timelinePlaying : false;
  if (id === "all") {
    const needsSitesRestored =
      isPoliticalView(state.layers) || (!state.layers.monuments && !state.layers.inscriptions);
    return {
      ...state,
      activeReignId: "all",
      timelinePlaying,
      layers: needsSitesRestored
        ? ALL_SITES_LAYERS
        : { ...state.layers, boundaries: false, kingdoms: false },
    };
  }
  return {
    ...state,
    activeReignId: id,
    timelinePlaying,
  };
}

/**
 * Toggles Political boundaries or Contemporary kingdoms from inside the bottom ReignTimeline.
 * - Turning either ON from "All eras" opens on Chandragupta II's peak.
 * - Turning the last political overlay OFF while monuments/inscriptions/cities are hidden
 *   automatically restores site layers so the map can never become blank.
 */
export function setPoliticalOverlayLayer(
  state: AtlasViewModeState,
  overlay: Extract<LayerId, "boundaries" | "kingdoms">,
  show: boolean,
): AtlasViewModeState {
  const candidate: LayerState = { ...state.layers, [overlay]: show };
  const layers = hasAnyVisibleLayer(candidate) ? candidate : ALL_SITES_LAYERS;
  const activeReignId =
    show && state.activeReignId === "all" ? PEAK_REIGN_ID : state.activeReignId;

  return {
    ...state,
    layers,
    activeReignId,
    timelinePlaying: false,
  };
}

/**
 * Toggles automated playback across reigns.
 * Preserves whether the user is viewing monuments or the clean political map, while ensuring
 * political boundaries are enabled so the empire's changing extent is visible as reigns advance.
 */
export function toggleReignPlayback(
  state: AtlasViewModeState,
  playOrder: readonly ReignId[],
): { next: AtlasViewModeState; shouldFrameSubcontinent: boolean } {
  if (state.timelinePlaying) {
    return {
      next: { ...state, timelinePlaying: false },
      shouldFrameSubcontinent: false,
    };
  }
  const at = playOrder.indexOf(state.activeReignId);
  const nextReignId =
    at === -1 || at === playOrder.length - 1 ? (playOrder[0] ?? PEAK_REIGN_ID) : state.activeReignId;

  return {
    next: {
      ...state,
      layers: { ...state.layers, boundaries: true },
      activeReignId: nextReignId,
      timelinePlaying: true,
    },
    shouldFrameSubcontinent: true,
  };
}
