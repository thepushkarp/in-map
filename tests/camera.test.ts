import { describe, expect, test } from "bun:test";
import { panelOffset } from "../lib/camera";

describe("camera", () => {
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
