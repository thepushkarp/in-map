import { describe, expect, test } from "bun:test";
import { REIGNS } from "@/data/reigns";
import { ALL_SITES_LAYERS, POLITICAL_LAYERS, isPoliticalView } from "@/components/MapLayers";
import {
  DEFAULT_ATLAS_VIEW_MODE,
  PEAK_REIGN_ID,
  resetAtlasViewMode,
  selectReignStop,
  setPoliticalOverlayLayer,
  setTimelineDrawerExpanded,
  togglePeakPoliticalView,
  toggleReignPlayback,
} from "@/lib/atlas-view-mode";

const PLAY_ORDER = REIGNS.map((r) => r.id).filter((id) => id !== "all");

describe("atlas-view-mode (Peak political view vs ReignTimeline coordination)", () => {
  test("top-left Peak toggle enters clean political view at Chandragupta II and opens timeline", () => {
    const { next, shouldFrameSubcontinent } = togglePeakPoliticalView(DEFAULT_ATLAS_VIEW_MODE);
    expect(shouldFrameSubcontinent).toBe(true);
    expect(isPoliticalView(next.layers)).toBe(true);
    expect(next.layers).toEqual(POLITICAL_LAYERS);
    expect(next.activeReignId).toBe(PEAK_REIGN_ID);
    expect(next.timelineExpanded).toBe(true);
    expect(next.timelinePlaying).toBe(false);
  });

  test("exiting via top-left 'Back to all monuments' matches bottom ReignTimeline '×' reset identically", () => {
    const entered = togglePeakPoliticalView(DEFAULT_ATLAS_VIEW_MODE).next;
    const stepped = selectReignStop(entered, "samudragupta");

    const exitedTopLeft = togglePeakPoliticalView(stepped).next;
    const exitedBottomReset = resetAtlasViewMode();

    expect(exitedTopLeft).toEqual(exitedBottomReset);
    expect(exitedTopLeft).toEqual(DEFAULT_ATLAS_VIEW_MODE);
    expect(exitedTopLeft.activeReignId).toBe("all");
    expect(exitedTopLeft.layers).toEqual(ALL_SITES_LAYERS);
    expect(exitedTopLeft.timelineExpanded).toBe(false);
    expect(exitedTopLeft.timelinePlaying).toBe(false);
  });

  test("opening bottom 'Explore reigns' jumps to peak reign while keeping monuments visible", () => {
    const opened = setTimelineDrawerExpanded(DEFAULT_ATLAS_VIEW_MODE, true);
    expect(opened.timelineExpanded).toBe(true);
    expect(opened.activeReignId).toBe(PEAK_REIGN_ID);
    expect(opened.layers).toEqual(ALL_SITES_LAYERS);
    expect(isPoliticalView(opened.layers)).toBe(false);
  });

  test("selecting 'All eras' coin from inside Peak political view never leaves a blank map", () => {
    const entered = togglePeakPoliticalView(DEFAULT_ATLAS_VIEW_MODE).next;
    const allEras = selectReignStop(entered, "all");

    expect(allEras.activeReignId).toBe("all");
    expect(allEras.layers).toEqual(ALL_SITES_LAYERS);
    expect(isPoliticalView(allEras.layers)).toBe(false);
    expect(allEras.timelineExpanded).toBe(true);
  });

  test("unchecking both political overlays while in Peak political view restores monuments instead of a blank map", () => {
    const entered = togglePeakPoliticalView(DEFAULT_ATLAS_VIEW_MODE).next;
    const noBorders = setPoliticalOverlayLayer(entered, "boundaries", false);
    expect(noBorders.layers.kingdoms).toBe(true);
    expect(noBorders.layers.monuments).toBe(false);

    const noOverlays = setPoliticalOverlayLayer(noBorders, "kingdoms", false);
    expect(noOverlays.layers).toEqual(ALL_SITES_LAYERS);
    expect(noOverlays.activeReignId).toBe(PEAK_REIGN_ID);
    expect(isPoliticalView(noOverlays.layers)).toBe(false);
  });

  test("enabling Political boundaries or Contemporary kingdoms from All eras jumps to peak while keeping sites", () => {
    const withBorders = setPoliticalOverlayLayer(DEFAULT_ATLAS_VIEW_MODE, "boundaries", true);
    expect(withBorders.activeReignId).toBe(PEAK_REIGN_ID);
    expect(withBorders.layers.boundaries).toBe(true);
    expect(withBorders.layers.monuments).toBe(true);
    expect(isPoliticalView(withBorders.layers)).toBe(false);
  });

  test("Play the reigns preserves monument visibility when started from Explore reigns and keeps political mode when started from Peak", () => {
    const fromExplore = setTimelineDrawerExpanded(DEFAULT_ATLAS_VIEW_MODE, true);
    const playingFromExplore = toggleReignPlayback(fromExplore, PLAY_ORDER);
    expect(playingFromExplore.shouldFrameSubcontinent).toBe(true);
    expect(playingFromExplore.next.timelinePlaying).toBe(true);
    expect(playingFromExplore.next.layers.boundaries).toBe(true);
    expect(playingFromExplore.next.layers.monuments).toBe(true);

    const fromPeak = togglePeakPoliticalView(DEFAULT_ATLAS_VIEW_MODE).next;
    const playingFromPeak = toggleReignPlayback(fromPeak, PLAY_ORDER);
    expect(playingFromPeak.next.timelinePlaying).toBe(true);
    expect(playingFromPeak.next.layers).toEqual(POLITICAL_LAYERS);
  });
});
