import { describe, expect, test } from "bun:test";
import { SITE_GROUPS } from "../data/sites";
import {
  ATLAS_BOUNDS,
  MAX_PITCH,
  MAX_ZOOM,
  MOBILE_REGION_BOUNDS,
  OPENING_PITCH,
  OVERVIEW_BEARING,
  OVERVIEW_PITCH,
  REGION_BOUNDS,
  SITE_FOCUS_PITCH,
  SITE_FOCUS_ZOOM,
  TILT_TOGGLE_PITCH,
  cameraDuration,
  cameraMotionOptions,
  constrainCameraToBounds,
  isTiltedPitch,
  nextTogglePitch,
  overviewBounds,
  overviewFitPadding,
  overviewResetCamera,
  panelOffset,
  siteFocusCamera,
} from "../lib/camera";
import { TERRAIN_BOUNDS } from "../lib/terrain";

describe("camera", () => {
  test("moves the mobile target above the sheet after rotation within the mobile breakpoint", () => {
    expect(panelOffset(390, 844)).toEqual([0, -177]);
    expect(panelOffset(844, 390)).toEqual([0, -82]);
  });

  test("switches to the fixed drawer offset at the desktop breakpoint", () => {
    expect(panelOffset(859, 390)).toEqual([0, -82]);
    expect(panelOffset(860, 390)).toEqual([-200, 0]);
    expect(panelOffset(1200, 900)).toEqual([-200, 0]);
  });

  test("frames the subcontinent for dominant landscape while keeping Sri Lanka to Himalayas", () => {
    const [west, south, east, north] = REGION_BOUNDS;
    expect(west).toBeLessThanOrEqual(67);
    expect(east).toBeGreaterThanOrEqual(96);
    expect(south).toBeLessThanOrEqual(6);
    expect(south).toBeGreaterThan(0);
    expect(north).toBeGreaterThanOrEqual(35);

    const desktopPad = overviewFitPadding(1440);
    const mobilePad = overviewFitPadding(390);
    expect(desktopPad.top).toBeLessThan(mobilePad.top);
    expect(desktopPad.bottom).toBeLessThanOrEqual(mobilePad.bottom);
  });

  test("focuses a single site around z11.5 and pitch 48 with viewport-appropriate offsets", () => {
    const coords: [number, number] = [77.7396, 23.4793];
    const desktop = siteFocusCamera(coords, 5, 1440, 900, { reducedMotion: false });
    expect(desktop.center).toEqual(coords);
    expect(desktop.zoom).toBe(SITE_FOCUS_ZOOM);
    expect(desktop.zoom).toBe(11.5);
    expect(desktop.pitch).toBe(SITE_FOCUS_PITCH);
    expect(desktop.pitch).toBe(48);
    expect(desktop.pitch).toBeLessThan(MAX_PITCH);
    expect(desktop.offset).toEqual([-200, 0]);
    expect(desktop.animate).toBe(true);
    expect(desktop.duration).toBeGreaterThan(0);

    const phone = siteFocusCamera(coords, 5, 390, 844, { reducedMotion: false });
    expect(phone.offset).toEqual([0, -177]);

    // Preserves closer zoom unless resetZoom is requested (e.g. random site jump).
    const alreadyClose = siteFocusCamera(coords, 13, 1440, 900, { reducedMotion: false });
    expect(alreadyClose.zoom).toBe(13);
    const clampedToMax = siteFocusCamera(coords, MAX_ZOOM + 2, 1440, 900, { reducedMotion: false });
    expect(clampedToMax.zoom).toBe(MAX_ZOOM);
    const randomReset = siteFocusCamera(coords, 13.5, 1440, 900, {
      resetZoom: true,
      reducedMotion: false,
    });
    expect(randomReset.zoom).toBe(SITE_FOCUS_ZOOM);
  });

  test("resets overview to tilted 3D opening pitch with desktop and mobile framing bounds", () => {
    expect(OPENING_PITCH).toBe(30);
    expect(OVERVIEW_PITCH).toBe(0);

    const desktopReset = overviewResetCamera(1440, { reducedMotion: false });
    expect(desktopReset.bounds).toEqual(REGION_BOUNDS);
    expect(overviewBounds(1440)).toEqual(REGION_BOUNDS);
    expect(desktopReset.pitch).toBe(OPENING_PITCH);
    expect(desktopReset.bearing).toBe(OVERVIEW_BEARING);
    expect(desktopReset.animate).toBe(true);
    expect(desktopReset.duration).toBeGreaterThan(0);

    const flatReset = overviewResetCamera(1440, {
      reducedMotion: false,
      pitch: OVERVIEW_PITCH,
    });
    expect(flatReset.bounds).toEqual(REGION_BOUNDS);
    expect(flatReset.pitch).toBe(OVERVIEW_PITCH);
    expect(flatReset.bearing).toBe(OVERVIEW_BEARING);

    const mobileReset = overviewResetCamera(390, { reducedMotion: false });
    expect(mobileReset.bounds).toEqual(MOBILE_REGION_BOUNDS);
    expect(overviewBounds(390)).toEqual(MOBILE_REGION_BOUNDS);
    expect(mobileReset.pitch).toBe(OPENING_PITCH);
    expect(mobileReset.bearing).toBe(OVERVIEW_BEARING);

    // Mobile bounds frame northern & central India tightly, strictly inside REGION_BOUNDS and ATLAS_BOUNDS.
    const [mWest, mSouth, mEast, mNorth] = MOBILE_REGION_BOUNDS;
    const [rWest, rSouth, rEast, rNorth] = REGION_BOUNDS;
    const [aWest, aSouth, aEast, aNorth] = ATLAS_BOUNDS;

    expect(mWest).toBeGreaterThanOrEqual(67);
    expect(mEast).toBeLessThanOrEqual(94);
    expect(mSouth).toBeGreaterThanOrEqual(15);
    expect(mNorth).toBeLessThanOrEqual(33);

    expect(mWest).toBeGreaterThan(rWest);
    expect(mSouth).toBeGreaterThan(rSouth);
    expect(mEast).toBeLessThan(rEast);
    expect(mNorth).toBeLessThan(rNorth);

    expect(mWest).toBeGreaterThan(aWest);
    expect(mSouth).toBeGreaterThan(aSouth);
    expect(mEast).toBeLessThan(aEast);
    expect(mNorth).toBeLessThan(aNorth);
  });

  test("respects reduced motion across all camera transitions", () => {
    expect(cameraDuration(1100, true)).toBe(0);
    expect(cameraDuration(1100, false)).toBe(1100);
    expect(cameraMotionOptions(550, true)).toEqual({ duration: 0, animate: false });
    expect(cameraMotionOptions(550, false)).toEqual({ duration: 550, animate: true });

    const focus = siteFocusCamera([77.74, 23.48], 5, 1440, 900, { reducedMotion: true });
    expect(focus.duration).toBe(0);
    expect(focus.animate).toBe(false);

    const reset = overviewResetCamera(1440, { reducedMotion: true });
    expect(reset.duration).toBe(0);
    expect(reset.animate).toBe(false);
  });

  test("toggles tilt cleanly between overhead and 3D perspective", () => {
    expect(isTiltedPitch(0)).toBe(false);
    expect(isTiltedPitch(5)).toBe(false);
    expect(isTiltedPitch(48)).toBe(true);
    expect(nextTogglePitch(0)).toBe(TILT_TOGGLE_PITCH);
    expect(nextTogglePitch(48)).toBe(OVERVIEW_PITCH);
  });

  test("zooms closer to separate crowded distinct sites (Sarnath 055/056) while keeping duplicates and Sanchi 001 at z11.5", () => {
    expect(MAX_ZOOM).toBe(17.5);

    const sarnath055 = [83.0245, 25.3808] as const;
    const sarnath056 = [83.0227, 25.381] as const;
    const sarnath057 = [83.0251, 25.378] as const;
    const sarnath058 = [83.02366, 25.3741] as const;
    const sarnathPrecinct = [sarnath055, sarnath056, sarnath057, sarnath058] as const;

    // Direct focus from overview separates 055 from adjacent 056 (~230px pre-pitch -> ~16.44).
    const focus055 = siteFocusCamera(sarnath055, 5, 1440, 900, {
      reducedMotion: false,
      nearbyCoordinates: sarnathPrecinct,
    });
    expect(focus055.zoom).toBeCloseTo(16.44, 1);
    expect(focus055.zoom).toBeGreaterThan(16.4);
    expect(focus055.zoom).toBeLessThan(16.5);
    expect(focus055.animate).toBe(true);

    // Preserves already closer zoom via Math.max, resets to crowded default on resetZoom, and honors reducedMotion.
    const closer055 = siteFocusCamera(sarnath055, 17.1, 1440, 900, {
      reducedMotion: false,
      nearbyCoordinates: sarnathPrecinct,
    });
    expect(closer055.zoom).toBe(17.1);

    const reset055 = siteFocusCamera(sarnath055, 17.1, 1440, 900, {
      resetZoom: true,
      reducedMotion: true,
      nearbyCoordinates: sarnathPrecinct,
    });
    expect(reset055.zoom).toBeCloseTo(focus055.zoom, 6);
    expect(reset055.duration).toBe(0);
    expect(reset055.animate).toBe(false);

    // Ultra-close distinct coordinates clamp cleanly to MAX_ZOOM.
    const ultraClose = siteFocusCamera(sarnath055, 5, 1440, 900, {
      reducedMotion: false,
      nearbyCoordinates: [sarnath055, [83.0246, 25.3808]],
    });
    expect(ultraClose.zoom).toBe(MAX_ZOOM);

    // Exact duplicate coordinates are ignored and never trigger separation zoom.
    const duplicatesOnly = siteFocusCamera(sarnath055, 5, 1440, 900, {
      reducedMotion: false,
      nearbyCoordinates: [sarnath055, [83.0245, 25.3808]],
    });
    expect(duplicatesOnly.zoom).toBe(SITE_FOCUS_ZOOM);

    // Ordinary Sanchi 001 view with duplicates, Udayagiri 002, and a ~0.045° neighbor keeps z11.5.
    const sanchi001: [number, number] = [77.73965, 23.47944];
    const udayagiri002: [number, number] = [77.77222, 23.53639];
    const near045Deg: [number, number] = [77.78465, 23.47944];
    const focus001 = siteFocusCamera(sanchi001, 5, 1440, 900, {
      reducedMotion: false,
      nearbyCoordinates: [sanchi001, udayagiri002, near045Deg],
    });
    expect(focus001.zoom).toBe(SITE_FOCUS_ZOOM);
  });

  test("constrains ATLAS_BOUNDS safely inside TERRAIN_BOUNDS while enclosing REGION_BOUNDS and all sites", () => {
    const [atlasWest, atlasSouth, atlasEast, atlasNorth] = ATLAS_BOUNDS;
    const [terrainWest, terrainSouth, terrainEast, terrainNorth] = TERRAIN_BOUNDS;
    const [regionWest, regionSouth, regionEast, regionNorth] = REGION_BOUNDS;

    expect(atlasWest).toBeLessThan(atlasEast);
    expect(atlasSouth).toBeLessThan(atlasNorth);

    // Strictly inset inside z0-z6 terrain coverage so panning never enters unshaded world edges.
    expect(atlasWest).toBeGreaterThan(terrainWest);
    expect(atlasSouth).toBeGreaterThan(terrainSouth);
    expect(atlasEast).toBeLessThan(terrainEast);
    expect(atlasNorth).toBeLessThan(terrainNorth);

    // Generously encloses the subcontinent overview frame on every side.
    expect(atlasWest).toBeLessThan(regionWest);
    expect(atlasSouth).toBeLessThan(regionSouth);
    expect(atlasEast).toBeGreaterThan(regionEast);
    expect(atlasNorth).toBeGreaterThan(regionNorth);

    // Every mapped catalogue location lies strictly inside ATLAS_BOUNDS.
    for (const group of SITE_GROUPS) {
      const [lng, lat] = group.coordinates;
      expect(lng).toBeGreaterThan(atlasWest);
      expect(lng).toBeLessThan(atlasEast);
      expect(lat).toBeGreaterThan(atlasSouth);
      expect(lat).toBeLessThan(atlasNorth);
    }

    // Standard and wide desktop viewports fit REGION_BOUNDS with zoom-out headroom inside ATLAS_BOUNDS.
    const mercX = (lng: number) => (lng + 180) / 360;
    const mercY = (lat: number) =>
      (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
    const regionDx = mercX(regionEast) - mercX(regionWest);
    const regionDy = mercY(regionSouth) - mercY(regionNorth);
    const atlasDx = mercX(atlasEast) - mercX(atlasWest);
    const atlasDy = mercY(atlasSouth) - mercY(atlasNorth);

    for (const [width, height] of [
      [1440, 900],
      [1920, 1080],
      [2560, 1080],
    ]) {
      const pad = overviewFitPadding(width);
      const overviewWorldSize = Math.min(
        (width - pad.left - pad.right) / regionDx,
        (height - pad.top - pad.bottom) / regionDy,
      );
      const minWorldSizeForMaxBounds = Math.max(width / atlasDx, height / atlasDy);
      expect(overviewWorldSize).toBeGreaterThan(minWorldSizeForMaxBounds);
    }
  });

  test("keeps tilted and rotated viewport corners within ATLAS_BOUNDS while preserving overhead and close focus", () => {
    const fov = 36.87;
    const width = 1440;
    const height = 900;
    const mercX = (lng: number) => (lng + 180) / 360;
    const mercY = (lat: number) =>
      (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;

    const [atlasWest, atlasSouth, atlasEast, atlasNorth] = ATLAS_BOUNDS;
    const westX = mercX(atlasWest);
    const eastX = mercX(atlasEast);
    const northY = mercY(atlasNorth);
    const southY = mercY(atlasSouth);

    const expectCornersInsideBounds = (
      center: readonly [number, number],
      zoom: number,
      pitch: number,
      bearing: number,
    ) => {
      const worldSize = 512 * Math.pow(2, zoom);
      const cx = mercX(center[0]);
      const cy = mercY(center[1]);
      const halfW = width / 2;
      const halfH = height / 2;
      const cameraDistance = halfH / Math.tan(((fov * Math.PI) / 180) / 2);
      const pitchRad = (pitch * Math.PI) / 180;
      const bearingRad = (bearing * Math.PI) / 180;
      const tanPitch = Math.tan(pitchRad);
      const cosPitch = Math.cos(pitchRad);
      const cosB = Math.cos(bearingRad);
      const sinB = Math.sin(bearingRad);

      // Flat viewport footprint remains inside ATLAS_BOUNDS.
      expect(cx - halfW / worldSize).toBeGreaterThanOrEqual(westX - 1e-8);
      expect(cx + halfW / worldSize).toBeLessThanOrEqual(eastX + 1e-8);
      expect(cy - halfH / worldSize).toBeGreaterThanOrEqual(northY - 1e-8);
      expect(cy + halfH / worldSize).toBeLessThanOrEqual(southY + 1e-8);

      // All 4 perspective ground corners remain inside ATLAS_BOUNDS.
      for (const sx of [-halfW, halfW]) {
        for (const sy of [-halfH, halfH]) {
          const denom = 1 + (sy * tanPitch) / cameraDistance;
          const gx = sx / denom;
          const gy = sy / (denom * cosPitch);
          const dx = gx * cosB - gy * sinB;
          const dy = gx * sinB + gy * cosB;
          expect(cx + dx / worldSize).toBeGreaterThanOrEqual(westX - 1e-8);
          expect(cx + dx / worldSize).toBeLessThanOrEqual(eastX + 1e-8);
          expect(cy + dy / worldSize).toBeGreaterThanOrEqual(northY - 1e-8);
          expect(cy + dy / worldSize).toBeLessThanOrEqual(southY + 1e-8);
        }
      }
    };

    // Straight overhead India overview, gentle 30° opening overview, and close-up site focus are left untouched.
    const overhead = constrainCameraToBounds({
      center: [81.5, 21.8],
      zoom: 4.15,
      pitch: 0,
      bearing: 0,
      width,
      height,
      fov,
    });
    expect(overhead.changed).toBe(false);

    const openingLanding = constrainCameraToBounds({
      center: [81.5, 21.8],
      zoom: 4.15,
      pitch: OPENING_PITCH,
      bearing: OVERVIEW_BEARING,
      width,
      height,
      fov,
    });
    expect(openingLanding.changed).toBe(false);
    expectCornersInsideBounds(openingLanding.center, openingLanding.zoom, OPENING_PITCH, OVERVIEW_BEARING);

    // At 30° opening pitch near the northern edge, constraint clamps smoothly and stays idempotent.
    const openingNorthEdge = constrainCameraToBounds({
      center: [81.5, 36],
      zoom: 4.15,
      pitch: OPENING_PITCH,
      bearing: OVERVIEW_BEARING,
      width,
      height,
      fov,
    });
    expect(openingNorthEdge.changed).toBe(true);
    expectCornersInsideBounds(openingNorthEdge.center, openingNorthEdge.zoom, OPENING_PITCH, OVERVIEW_BEARING);
    expect(
      constrainCameraToBounds({
        center: openingNorthEdge.center,
        zoom: openingNorthEdge.zoom,
        pitch: OPENING_PITCH,
        bearing: OVERVIEW_BEARING,
        width,
        height,
        fov,
      }).changed,
    ).toBe(false);

    const closeFocus = constrainCameraToBounds({
      center: [77.7396, 23.4793],
      zoom: SITE_FOCUS_ZOOM,
      pitch: SITE_FOCUS_PITCH,
      bearing: 0,
      width,
      height,
      fov,
    });
    expect(closeFocus.changed).toBe(false);

    // Tilting 48° at flat min zoom raises zoom to eliminate northern sky/unpainted exposure while staying near India.
    const tiltedMin = constrainCameraToBounds({
      center: [81.5, 21.8],
      zoom: 3.5,
      pitch: TILT_TOGGLE_PITCH,
      bearing: 0,
      width,
      height,
      fov,
    });
    expect(tiltedMin.changed).toBe(true);
    expect(tiltedMin.zoom).toBeGreaterThan(4.5);
    expect(tiltedMin.center[0]).toBeCloseTo(81.5, 2);
    expect(tiltedMin.center[1]).toBeGreaterThan(20);
    expect(tiltedMin.center[1]).toBeLessThan(24);
    expectCornersInsideBounds(tiltedMin.center, tiltedMin.zoom, TILT_TOGGLE_PITCH, 0);

    // Constraint is idempotent (prevents resize/jumpTo loops).
    const repeat = constrainCameraToBounds({
      center: tiltedMin.center,
      zoom: tiltedMin.zoom,
      pitch: TILT_TOGGLE_PITCH,
      bearing: 0,
      width,
      height,
      fov,
    });
    expect(repeat.changed).toBe(false);

    // Bearing +90° (screen UP is EAST): clamps an eastern tilted view westward so the far east edge stays inside 128°E.
    const eastLooking = constrainCameraToBounds({
      center: [120, 22],
      zoom: 5.5,
      pitch: TILT_TOGGLE_PITCH,
      bearing: 90,
      width,
      height,
      fov,
    });
    expect(eastLooking.changed).toBe(true);
    expect(eastLooking.center[0]).toBeLessThan(115);
    expectCornersInsideBounds(eastLooking.center, eastLooking.zoom, TILT_TOGGLE_PITCH, 90);

    // Diagonal and high-pitch rotated views stay strictly inside ATLAS_BOUNDS.
    for (const [bearing, pitch, center, zoom] of [
      [-90, 48, [44, 22], 5.5],
      [45, 48, [98, 34], 4.2],
      [180, 48, [82, 2], 5.5],
      [0, MAX_PITCH, [82, 32], 4.5],
    ] as const) {
      const result = constrainCameraToBounds({
        center,
        zoom,
        pitch,
        bearing,
        width,
        height,
        fov,
      });
      expect(result.changed).toBe(true);
      expectCornersInsideBounds(result.center, result.zoom, pitch, bearing);
    }

    // Zero-size canvas during mount/hidden state safely no-ops.
    expect(
      constrainCameraToBounds({
        center: [81.5, 21.8],
        zoom: 4,
        pitch: 48,
        bearing: 0,
        width: 0,
        height: 0,
        fov,
      }).changed,
    ).toBe(false);
  });
});
