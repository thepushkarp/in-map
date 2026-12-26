import { describe, expect, test } from "bun:test";
import {
  ATLAS_GUIDE_SEEN_KEY,
  TOUR_STEPS,
  computeTourPopoverPosition,
  computeVirtualMapCenterRect,
  hasGuideBypassParam,
  hasSeenAtlasGuide,
  markAtlasGuideSeen,
  shouldAutoOpenAtlasGuide,
} from "../lib/atlas-guide";

describe("atlas guide storage & auto-open rules", () => {
  test("reads and writes seen state safely and tolerates throwing storage", () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };

    expect(hasSeenAtlasGuide(storage)).toBe(false);
    markAtlasGuideSeen(storage);
    expect(map.get(ATLAS_GUIDE_SEEN_KEY)).toBe("1");
    expect(hasSeenAtlasGuide(storage)).toBe(true);

    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(hasSeenAtlasGuide(broken)).toBe(false);
    expect(() => markAtlasGuideSeen(broken)).not.toThrow();
    expect(hasSeenAtlasGuide(null)).toBe(false);
  });

  test("parses ?guide=0 bypass parameter cleanly", () => {
    expect(hasGuideBypassParam("")).toBe(false);
    expect(hasGuideBypassParam("?site=001")).toBe(false);
    expect(hasGuideBypassParam("?guide=1")).toBe(false);
    expect(hasGuideBypassParam("?guide=0")).toBe(true);
    expect(hasGuideBypassParam("?foo=bar&guide=0")).toBe(true);
  });

  test("only auto-opens on unobstructed first visits after intro completes", () => {
    const base = {
      introDone: true,
      hasInitialSite: false,
      hasSeen: false,
      hasBypassParam: false,
      hasSelectedSite: false,
      hasActiveOverlay: false,
    };
    expect(shouldAutoOpenAtlasGuide(base)).toBe(true);
    expect(shouldAutoOpenAtlasGuide({ ...base, introDone: false })).toBe(false);
    expect(shouldAutoOpenAtlasGuide({ ...base, hasInitialSite: true })).toBe(false);
    expect(shouldAutoOpenAtlasGuide({ ...base, hasSeen: true })).toBe(false);
    expect(shouldAutoOpenAtlasGuide({ ...base, hasBypassParam: true })).toBe(false);
    expect(shouldAutoOpenAtlasGuide({ ...base, hasSelectedSite: true })).toBe(false);
    expect(shouldAutoOpenAtlasGuide({ ...base, hasActiveOverlay: true })).toBe(false);
  });
});

describe("tour steps and popover positioning", () => {
  test("defines 4 distinct ordered tour steps", () => {
    expect(TOUR_STEPS).toHaveLength(4);
    expect(new Set(TOUR_STEPS.map((s) => s.id)).size).toBe(4);
    expect(TOUR_STEPS.map((s) => s.id)).toEqual([
      "search-filter",
      "map-center",
      "reign-timeline",
      "bottom-tools",
    ]);
  });

  test("computes centered virtual map rect inside desktop and mobile viewports", () => {
    const desktop = computeVirtualMapCenterRect({ width: 1440, height: 900 });
    expect(desktop.width).toBe(440);
    expect(desktop.height).toBe(220);
    expect(desktop.left).toBe(500);
    expect(desktop.top).toBeGreaterThan(200);

    const mobile = computeVirtualMapCenterRect({ width: 390, height: 844 });
    expect(mobile.width).toBeLessThan(390);
    expect(mobile.left).toBeGreaterThan(0);
    expect(mobile.left + mobile.width).toBeLessThan(390);
  });

  test("positions tour callout cleanly on desktop and clamps/flips on mobile edges", () => {
    // Top-left target prefers bottom and clamps left edge to 12px margin.
    const topLeft = computeTourPopoverPosition(
      { left: 14, top: 14, width: 310, height: 94 },
      { width: 340, height: 185 },
      { width: 1440, height: 900 },
      "bottom",
    );
    expect(topLeft.placement).toBe("bottom");
    expect(topLeft.left).toBe(12);
    expect(topLeft.top).toBe(122);

    // Bottom bar target prefers top and stays clear of bottom edge.
    const bottomLeft = computeTourPopoverPosition(
      { left: 10, top: 794, width: 245, height: 40 },
      { width: 352, height: 190 },
      { width: 390, height: 844 },
      "top",
    );
    expect(bottomLeft.placement).toBe("top");
    expect(bottomLeft.left).toBeGreaterThanOrEqual(12);
    expect(bottomLeft.left + 352).toBeLessThanOrEqual(390 - 12);
    expect(bottomLeft.top + 190).toBeLessThanOrEqual(794 - 14);

    // Preferred bottom near bottom edge flips to top automatically.
    const flipped = computeTourPopoverPosition(
      { left: 40, top: 740, width: 260, height: 44 },
      { width: 320, height: 180 },
      { width: 390, height: 844 },
      "bottom",
    );
    expect(flipped.placement).toBe("top");
    expect(flipped.top).toBe(740 - 180 - 14);
  });
});
