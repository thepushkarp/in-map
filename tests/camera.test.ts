import { describe, expect, test } from "bun:test";
import {
  MAX_BOUNDS,
  REGION_BOUNDS,
  REGION_FIT_PADDING,
  panelOffset,
} from "../lib/camera";

describe("camera", () => {
  test.each([
    [320, 844],
    [844, 320],
    [1470, 937],
  ])("allows the subcontinent to fit within the pan bounds at %i×%i", (width, height) => {
    // Normalized Web Mercator coordinates let us calculate the padded fit without a map or DOM.
    const mercatorY = (latitude: number) =>
      (1 - Math.asinh(Math.tan((latitude * Math.PI) / 180)) / Math.PI) / 2;
    const [west, south, east, north] = REGION_BOUNDS;
    const { top, bottom, left, right } = REGION_FIT_PADDING;
    const fitZoom = Math.log2(
      Math.min(
        (width - left - right) / (512 * ((east - west) / 360)),
        (height - top - bottom) / (512 * (mercatorY(south) - mercatorY(north))),
      ),
    );
    const [panWest, panSouth, panEast, panNorth] = MAX_BOUNDS;
    const boundsZoom = Math.log2(Math.max(
      width / (512 * ((panEast - panWest) / 360)),
      height / (512 * (mercatorY(panSouth) - mercatorY(panNorth))),
    ));
    expect(boundsZoom).toBeLessThanOrEqual(fitZoom);
  });

  test("moves the mobile target above the sheet after rotation within the mobile breakpoint", () => {
    expect(panelOffset(390, 844)).toEqual([0, -219]);
    expect(panelOffset(844, 390)).toEqual([0, -101]);
  });

  test("switches to the fixed drawer offset at the desktop breakpoint", () => {
    expect(panelOffset(859, 390)).toEqual([0, -101]);
    expect(panelOffset(860, 390)).toEqual([-190, 0]);
    expect(panelOffset(1200, 900)).toEqual([-190, 0]);
  });
});
