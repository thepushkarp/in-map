import { describe, expect, test } from "bun:test";
import {
  formatDistance,
  metersPerPixel,
  SCALE_STEPS_M,
  SCALE_WIDTH_PX,
  scaleLabel,
  scaleMetrics,
} from "../lib/scale";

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

describe("scaleMetrics", () => {
  test("rounds a ~273 km fixed 56px bar cleanly to 250 km with exact widthPx", () => {
    const latitude = 23;
    const zoom = 3.885;
    const mpp = metersPerPixel(latitude, zoom);

    // Sanity check that the legacy fixed 56px bar measured ~273 km here.
    expect(Math.round((mpp * SCALE_WIDTH_PX) / 1000)).toBe(273);

    const metrics = scaleMetrics(latitude, zoom);
    expect(metrics.meters).toBe(250_000);
    expect(metrics.label).toBe("250 km");
    expect(metrics.widthPx).toBe(Math.round(250_000 / mpp));
    expect(metrics.widthPx).toBeGreaterThanOrEqual(44);
    expect(metrics.widthPx).toBeLessThanOrEqual(112);
    expect(scaleLabel(latitude, zoom)).toBe("250 km");
  });

  test("formats integer km without decimal clutter and preserves 2.5 km", () => {
    // Pick zooms that land directly on 1 km, 2 km, 2.5 km, and 500 m at lat 23°
    const lat = 23;
    const mppAt0 = metersPerPixel(lat, 0);
    const zoomForStep = (meters: number, targetPx = 72) => Math.log2((mppAt0 * targetPx) / meters);

    expect(scaleMetrics(lat, zoomForStep(500)).label).toBe("500 m");
    expect(scaleMetrics(lat, zoomForStep(1_000)).label).toBe("1 km");
    expect(scaleMetrics(lat, zoomForStep(2_000)).label).toBe("2 km");
    expect(scaleMetrics(lat, zoomForStep(2_500)).label).toBe("2.5 km");
    expect(scaleMetrics(lat, zoomForStep(25_000)).label).toBe("25 km");
    expect(scaleMetrics(lat, zoomForStep(100_000)).label).toBe("100 km");
  });

  test("keeps bar width within [44, 112] across interactive atlas zooms", () => {
    for (let zoom = 3; zoom <= 16; zoom += 0.5) {
      const m = scaleMetrics(23, zoom);
      expect(SCALE_STEPS_M).toContain(m.meters as (typeof SCALE_STEPS_M)[number]);
      expect(m.widthPx).toBeGreaterThanOrEqual(44);
      expect(m.widthPx).toBeLessThanOrEqual(112);
    }
  });

  test("falls back gracefully at extreme zoom levels", () => {
    const zoomedOut = scaleMetrics(0, 0);
    expect(zoomedOut.meters).toBe(SCALE_STEPS_M[SCALE_STEPS_M.length - 1]);
    expect(zoomedOut.label).toBe("2000 km");
    expect(zoomedOut.widthPx).toBeGreaterThan(0);

    const zoomedIn = scaleMetrics(23, 22);
    expect(zoomedIn.meters).toBe(SCALE_STEPS_M[0]);
    expect(zoomedIn.label).toBe("10 m");
    expect(zoomedIn.widthPx).toBeGreaterThan(0);
  });
});
