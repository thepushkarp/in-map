import { describe, expect, test } from "bun:test";
import { colorGraph } from "../lib/color-states";

describe("colorGraph", () => {
  test("colours a triangle with three distinct colours", () => {
    const colors = colorGraph([[1, 2], [0, 2], [0, 1]], 3);
    expect(new Set(colors).size).toBe(3);
  });

  test("spreads unconnected nodes across the palette", () => {
    const colors = colorGraph([[], [], [], []], 4);
    expect(new Set(colors).size).toBe(4);
  });

  test("throws when the palette is too small", () => {
    const k4 = [[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]];
    expect(() => colorGraph(k4, 3)).toThrow(/all 3 colours/);
  });
});
