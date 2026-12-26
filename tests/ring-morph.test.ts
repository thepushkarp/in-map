import { describe, expect, test } from "bun:test";
import { alignRing, blendRings, resampleRing, shrinkRing, type Ring } from "@/lib/ring-morph";

const square: Ring = [
  [0, 0],
  [4, 0],
  [4, 4],
  [0, 4],
  [0, 0],
];

describe("territory outline morphing", () => {
  test("resampling keeps the shape and gives the asked number of points", () => {
    const points = resampleRing(square, 16);
    expect(points).toHaveLength(16);
    expect(points[0]).toEqual([0, 0]);
    expect(points[4]).toEqual([4, 0]);
    expect(points[8]).toEqual([4, 4]);
  });

  test("alignment undoes a rotated starting point", () => {
    const a = resampleRing(square, 16);
    const rotated = a.map((_, i) => a[(i + 5) % a.length]);
    expect(alignRing(a, rotated)).toEqual(a);
  });

  test("blending starts at one outline, ends at the other, and closes the ring", () => {
    const a = resampleRing(square, 16);
    const b = shrinkRing(a, 0.5);
    const start = blendRings(a, b, 0);
    const end = blendRings(a, b, 1);
    expect(start.slice(0, -1)).toEqual(a);
    expect(end.slice(0, -1)).toEqual(b);
    expect(end[end.length - 1]).toEqual(end[0]);
    const half = blendRings(a, b, 0.5);
    expect(half[0][0]).toBeCloseTo(0.5, 5);
  });
});
