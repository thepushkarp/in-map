import { describe, expect, test } from "bun:test";
import {
  DEFAULT_SHEET_PERCENT,
  clampDragSheetHeightPx,
  clampRestingSheetPercent,
  isFullScreenSheet,
  minSheetPercent,
  resolveSheetRelease,
  sheetHeightCss,
  shouldHideMapControls,
} from "../lib/sheet";

describe("sheet geometry", () => {
  test("clamps active drag height between the drag floor and full viewport height", () => {
    expect(clampDragSheetHeightPx(-50, 844)).toBe(32);
    expect(clampDragSheetHeightPx(500, 844)).toBe(500);
    expect(clampDragSheetHeightPx(950, 844)).toBe(844);
  });

  test("preserves arbitrary user-selected heights on release", () => {
    expect(resolveSheetRelease(540, 844)).toEqual({ action: "set", percent: 64 });
    expect(resolveSheetRelease(250, 844)).toEqual({ action: "set", percent: 29.6 });
  });

  test("snaps cleanly to 100% fullscreen near the top edge", () => {
    expect(resolveSheetRelease(820, 844)).toEqual({ action: "set", percent: 100 });
    expect(resolveSheetRelease(844, 844)).toEqual({ action: "set", percent: 100 });
  });

  test("dismisses when dragged into the bottom close zone on portrait and landscape screens", () => {
    expect(resolveSheetRelease(80, 844)).toEqual({ action: "dismiss" });
    expect(resolveSheetRelease(50, 360)).toEqual({ action: "dismiss" });
  });

  test("enforces a readable resting minimum above the dismiss zone", () => {
    expect(resolveSheetRelease(110, 844)).toEqual({ action: "set", percent: 18 });
    expect(resolveSheetRelease(90, 360)).toEqual({ action: "set", percent: 35.6 });
  });

  test("enforces the pixel floor when clamping resting percentages for keyboard resizing", () => {
    expect(minSheetPercent(844)).toBe(18);
    expect(minSheetPercent(360)).toBe(35.6);
    expect(clampRestingSheetPercent(18, 360)).toBe(35.6);
    expect(clampRestingSheetPercent(27, 360)).toBe(35.6);
    expect(clampRestingSheetPercent(18, 844)).toBe(18);
    expect(clampRestingSheetPercent(120, 844)).toBe(100);
  });

  test("hides floating mobile map controls before they collide with the title bar and compass", () => {
    expect(shouldHideMapControls(354, 844)).toBe(false);
    expect(shouldHideMapControls(668, 844)).toBe(false);
    expect(shouldHideMapControls(669, 844)).toBe(true);
    expect(shouldHideMapControls(844, 844)).toBe(true);
  });

  test("formats fullscreen and custom dvh values while returning null for the default height", () => {
    expect(sheetHeightCss(DEFAULT_SHEET_PERCENT)).toBeNull();
    expect(sheetHeightCss(64)).toBe("64dvh");
    expect(sheetHeightCss(100)).toBe("100dvh");
    expect(isFullScreenSheet(100)).toBe(true);
    expect(isFullScreenSheet(84)).toBe(false);
  });
});
