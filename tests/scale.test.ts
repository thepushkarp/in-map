import { describe, expect, test } from "bun:test";
import { formatDistance, metersPerPixel, scaleLabel } from "../lib/scale";

describe("metersPerPixel", () => {
  test("halves with each zoom level", () => {
    expect(metersPerPixel(20, 6) / metersPerPixel(20, 5)).toBeCloseTo(0.5, 10);
  });

  test("matches the known equatorial resolution at zoom 0 for 512px tiles", () => {
    expect(metersPerPixel(0, 0)).toBeCloseTo(78271.517, 2);
  });

  test("shrinks away from the equator", () => {
    expect(metersPerPixel(60, 5)).toBeCloseTo(metersPerPixel(0, 5) / 2, 6);
  });
});

describe("formatDistance", () => {
  test("uses whole metres below a kilometre", () => {
    expect(formatDistance(742.4)).toBe("742 m");
  });

  test("uses one decimal between 1 and 10 km", () => {
    expect(formatDistance(1000)).toBe("1.0 km");
    expect(formatDistance(9949)).toBe("9.9 km");
  });

  test("uses whole kilometres from 10 km", () => {
    expect(formatDistance(10_000)).toBe("10 km");
    expect(formatDistance(386_700)).toBe("387 km");
  });
});

describe("scaleLabel", () => {
  test("is not rounded to a nice number", () => {
    // India's default framing is roughly zoom 4.2 near 23 degrees north.
    expect(scaleLabel(23, 4.2)).toMatch(/^\d+ km$/);
    expect(scaleLabel(23, 4.2)).not.toBe("300 km");
  });
});
