import { describe, expect, test } from "bun:test";
import type { SiteGroup } from "../lib/catalogue";
import { MAX_ZOOM } from "../lib/camera";
import {
  layoutMotifs2D,
  layoutMotifs3D,
  miniatureTargetPxForZoom,
  symbolSizeForZoom,
} from "../lib/atlas-scene-layout";
import {
  MAX_ESTIMATED_MODEL_HEIGHT_PX,
  chooserSafeInsets,
  clampPopoverPosition,
  estimateModelFootprint,
  estimateModelHeightPx,
  layoutSiteLabels,
  resolveMapClick,
  resolveSheetHeightPx,
  uniqueHitGroups,
  type LabelMeasurer,
  type ProjectedSite,
} from "../lib/hits";

function makeGroup(
  id: string,
  label: string,
  coordinates: [number, number],
  overrides: Partial<SiteGroup> = {},
): SiteGroup {
  return {
    id,
    coordKey: `${coordinates[1]},${coordinates[0]}`,
    label,
    coordinates,
    entryIds: [id.replace(/^group-/, "")],
    category: "temple",
    isNonGupta: false,
    regionalCount: 0,
    isApproximate: false,
    hasError: false,
    isUnesco: false,
    ...overrides,
  };
}

describe("hits", () => {
  const sanchi = makeGroup("group-001", "Sanchi", [77.7396, 23.4793], { isUnesco: true });
  const udayagiri = makeGroup("group-002", "Udayagiri", [77.7717, 23.5378], { isUnesco: true });
  const besnagar = makeGroup("group-003", "Besnagar Pillar", [77.8048, 23.5419]);

  test("uniqueHitGroups preserves nearest-first order, deduplicates, and ignores unknown IDs", () => {
    const map = new Map<string, SiteGroup>([
      [sanchi.id, sanchi],
      [udayagiri.id, udayagiri],
    ]);

    expect(
      uniqueHitGroups(["group-002", "missing", "group-001", "group-002", ""], map).map((g) => g.id),
    ).toEqual(["group-002", "group-001"]);
  });

  test("resolveMapClick clears on 0 hits and opens directly on 1 hit", () => {
    const viewport = { width: 1280, height: 800 };
    expect(resolveMapClick([], 6, MAX_ZOOM, viewport)).toEqual({ action: "clear" });
    expect(resolveMapClick([sanchi], 6, MAX_ZOOM, viewport)).toEqual({
      action: "open",
      group: sanchi,
    });
  });

  test("resolveMapClick zooms toward multiple overlapping candidates without arbitrary selection", () => {
    const viewport = { width: 1280, height: 800 };
    const result = resolveMapClick([sanchi, udayagiri, besnagar], 5, MAX_ZOOM, viewport);
    expect(result.action).toBe("zoom");
    if (result.action === "zoom") {
      expect(result.zoom).toBeGreaterThan(6.5);
      expect(result.zoom).toBeLessThanOrEqual(MAX_ZOOM);
      expect(result.center[0]).toBeGreaterThan(77.73);
      expect(result.center[0]).toBeLessThan(77.81);
      expect(result.center[1]).toBeGreaterThan(23.47);
      expect(result.center[1]).toBeLessThan(23.55);
      expect(result.candidates.map((c) => c.id)).toEqual(["group-001", "group-002", "group-003"]);
    }
  });

  test("resolveMapClick opens the accessible chooser at max zoom", () => {
    const viewport = { width: 1280, height: 800 };
    const atMax = resolveMapClick([sanchi, udayagiri], MAX_ZOOM, MAX_ZOOM, viewport);
    expect(atMax).toEqual({
      action: "choose",
      candidates: [sanchi, udayagiri],
    });

    const nearMax = resolveMapClick([sanchi, udayagiri], MAX_ZOOM - 0.2, MAX_ZOOM, viewport);
    expect(nearMax.action).toBe("choose");
  });

  test("clampPopoverPosition keeps the chooser inside safe viewport insets", () => {
    const viewport = { width: 1200, height: 800 };
    const safeInsets = { top: 20, right: 416, bottom: 74, left: 16 };
    const size = { width: 268, height: 180 };

    const nearRightDrawer = clampPopoverPosition({ x: 760, y: 400 }, size, viewport, safeInsets);
    expect(nearRightDrawer.left + size.width).toBeLessThanOrEqual(viewport.width - safeInsets.right);
    expect(nearRightDrawer.top).toBeGreaterThanOrEqual(safeInsets.top);

    const nearTopLeft = clampPopoverPosition({ x: 10, y: 30 }, size, viewport, safeInsets);
    expect(nearTopLeft.left).toBe(safeInsets.left);
    expect(nearTopLeft.top).toBeGreaterThanOrEqual(safeInsets.top);
  });

  test("layoutSiteLabels prioritizes selected site, avoids collisions, and clears models and viewport", () => {
    const viewport = { width: 1200, height: 800 };
    const safeInsets = { top: 20, right: 84, bottom: 74, left: 16 };

    const sites: ProjectedSite[] = [
      {
        id: "group-a",
        label: "Deogarh",
        coordinates: [78.23, 24.52],
        x: 500,
        y: 400,
        entryCount: 1,
        isUnesco: true,
        motifCount: 1,
      },
      {
        // Collides directly with Deogarh's label area
        id: "group-b",
        label: "Nearby Shrine",
        coordinates: [78.24, 24.51],
        x: 510,
        y: 405,
        entryCount: 1,
        isUnesco: false,
        motifCount: 1,
      },
      {
        // Label placed below this site would collide with the tall 3D miniature of group-d at pitch 48
        id: "group-c",
        label: "Northern Mound",
        coordinates: [79.0, 25.0],
        x: 750,
        y: 350,
        entryCount: 1,
        isUnesco: false,
        motifCount: 1,
      },
      {
        id: "group-d",
        label: "Tall Stupa",
        coordinates: [79.0, 24.9],
        x: 750,
        y: 410,
        entryCount: 2,
        isUnesco: true,
        motifCount: 2,
      },
      {
        // Too close to the right edge to fit a non-selected label
        id: "group-edge",
        label: "Far Eastern Temple",
        coordinates: [94.0, 26.0],
        x: 1110,
        y: 400,
        entryCount: 1,
        isUnesco: false,
        motifCount: 1,
      },
    ];

    const placed = layoutSiteLabels({
      sites,
      zoom: 11.5,
      pitch: 48,
      selectedGroupId: "group-a",
      hoveredGroupId: null,
      viewport,
      safeInsets,
    });

    const ids = placed.map((item) => item.id);
    expect(ids[0]).toBe("group-a");
    expect(ids).not.toContain("group-b");
    expect(ids).toContain("group-d");
    // Northern Mound's label (below y=350 -> y=370..394) hits Tall Stupa's upward pitched model box above y=410
    expect(ids).not.toContain("group-c");
    expect(ids).not.toContain("group-edge");
  });

  test("layoutSiteLabels reveals selected and unambiguous hovered labels even below overview label threshold", () => {
    const viewport = { width: 1200, height: 800 };
    const safeInsets = { top: 20, right: 84, bottom: 74, left: 16 };
    const sites: ProjectedSite[] = [
      {
        id: "group-sel",
        label: "Sanchi",
        coordinates: [77.74, 23.48],
        x: 420,
        y: 360,
        entryCount: 3,
        isUnesco: true,
        motifCount: 2,
      },
      {
        id: "group-hov",
        label: "Bhitargaon",
        coordinates: [80.27, 26.21],
        x: 680,
        y: 300,
        entryCount: 1,
        isUnesco: true,
        motifCount: 1,
      },
      {
        id: "group-other",
        label: "Nalanda",
        coordinates: [85.44, 25.13],
        x: 860,
        y: 340,
        entryCount: 2,
        isUnesco: true,
        motifCount: 2,
      },
    ];

    const placed = layoutSiteLabels({
      sites,
      zoom: 4.5,
      pitch: 0,
      selectedGroupId: "group-sel",
      hoveredGroupId: "group-hov",
      viewport,
      safeInsets,
    });

    expect(placed.map((p) => p.id)).toEqual(["group-sel", "group-hov"]);
    expect(placed[0]?.isSelected).toBe(true);
    expect(placed[1]?.isHovered).toBe(true);
  });

  test("z9+ model footprint scales up to 130px and sets unobstructed label y-offsets", () => {
    expect(estimateModelHeightPx(6, 1, false)).toBeLessThan(40);
    expect(estimateModelHeightPx(9, 1, false)).toBeGreaterThanOrEqual(50);
    expect(estimateModelHeightPx(13.5, 3, true)).toBe(MAX_ESTIMATED_MODEL_HEIGHT_PX);

    // Pitched 130px miniature: spire rises ~130px above anchor and label clears plinth below anchor.
    const pitched130 = estimateModelFootprint({
      zoom: 12.5,
      pitch: 48,
      motifCount: 1,
      isSelected: true,
      measuredHeightPx: 130,
    });
    expect(pitched130.heightAbove).toBeGreaterThanOrEqual(125);
    expect(pitched130.labelOffsetY).toBeGreaterThan(pitched130.baseBelow);
    expect(pitched130.labelOffsetY).toBeGreaterThanOrEqual(55);

    // Overhead 130px miniature: ground footprint extends half its width below anchor, so offsetY clears it.
    const overhead130 = estimateModelFootprint({
      zoom: 12.5,
      pitch: 0,
      motifCount: 1,
      isSelected: true,
      measuredHeightPx: 130,
    });
    expect(overhead130.baseBelow).toBeGreaterThanOrEqual(65);
    expect(overhead130.labelOffsetY).toBeGreaterThan(overhead130.baseBelow);
    expect(overhead130.labelOffsetY).toBeGreaterThan(pitched130.labelOffsetY);

    // Neighbor label 95px above a 130px pitched model is rejected rather than obstructing its upper spire.
    const placed = layoutSiteLabels({
      sites: [
        {
          id: "group-tall",
          label: "Bhitargaon",
          coordinates: [80.27, 26.21],
          x: 600,
          y: 440,
          entryCount: 1,
          isUnesco: true,
          motifCount: 1,
          modelHeightPx: 130,
        },
        {
          id: "group-north-close",
          label: "North Shrine",
          coordinates: [80.27, 26.22],
          x: 600,
          y: 320,
          entryCount: 1,
          isUnesco: false,
          motifCount: 1,
          modelHeightPx: 80,
        },
      ],
      zoom: 12,
      pitch: 48,
      selectedGroupId: "group-tall",
      hoveredGroupId: null,
      viewport: { width: 1200, height: 800 },
      safeInsets: { top: 20, right: 84, bottom: 74, left: 16 },
    });

    expect(placed.map((p) => p.id)).toEqual(["group-tall"]);
    expect(placed[0]?.offsetY).toBe(pitched130.labelOffsetY);
  });

  test("resolves live sheet height and keeps max-zoom chooser above an open mobile sheet", () => {
    expect(resolveSheetHeightPx(null, 844)).toBe(354);
    expect(resolveSheetHeightPx("60dvh", 844)).toBe(506);
    expect(resolveSheetHeightPx("420px", 844)).toBe(420);
    expect(resolveSheetHeightPx("60dvh", 844, 488.4)).toBe(488);

    const viewport = { width: 390, height: 844 };
    const insets = chooserSafeInsets({
      viewport,
      desktop: false,
      panelOpen: true,
      sheetHeightPx: 488,
      headerBottomPx: 92,
    });
    const popoverSize = { width: 268, height: 180 };
    const pos = clampPopoverPosition({ x: 195, y: 310 }, popoverSize, viewport, insets);

    expect(pos.top).toBeGreaterThanOrEqual(insets.top);
    expect(pos.top + popoverSize.height).toBeLessThanOrEqual(viewport.height - 488);
    expect(pos.left).toBeGreaterThanOrEqual(insets.left);
    expect(pos.left + popoverSize.width).toBeLessThanOrEqual(viewport.width - insets.right);
  });

  test("keeps 8-12px breathing room below Sanchi (4 motifs) and Udayagiri (1 motif) across 2D, fallback, and 3D", () => {
    const checkBreathingRoom = (fp: ReturnType<typeof estimateModelFootprint>) => {
      const gap = fp.labelOffsetY - fp.baseBelow;
      expect(gap).toBeGreaterThanOrEqual(8);
      expect(gap).toBeLessThanOrEqual(12);
    };

    // 2D regional zoom (z = 7.5): regular and selected Udayagiri (1) & Sanchi (4)
    const udayagiri2D = estimateModelFootprint({ zoom: 7.5, pitch: 0, motifCount: 1, isSelected: false });
    const udayagiri2DSel = estimateModelFootprint({ zoom: 7.5, pitch: 0, motifCount: 1, isSelected: true });
    const sanchi2DSel = estimateModelFootprint({ zoom: 7.5, pitch: 0, motifCount: 4, isSelected: true });

    checkBreathingRoom(udayagiri2D);
    checkBreathingRoom(udayagiri2DSel);
    checkBreathingRoom(sanchi2DSel);

    // Selected and 4-motif Sanchi must push labels strictly further below than regular 1-motif Udayagiri.
    expect(udayagiri2DSel.labelOffsetY).toBeGreaterThan(udayagiri2D.labelOffsetY);
    expect(sanchi2DSel.baseBelow).toBeGreaterThan(udayagiri2DSel.baseBelow);
    expect(sanchi2DSel.labelOffsetY).toBeGreaterThan(udayagiri2DSel.labelOffsetY);

    // Verify clearance against exact layoutMotifs2D bottom edge for selected Sanchi (4 motifs).
    const sanchiPlacements2D = layoutMotifs2D(
      ["sanchi", "pillar", "stupa", "monastery"],
      symbolSizeForZoom(7.5) * 1.12,
    );
    const sanchiMotifBottom2D = Math.max(...sanchiPlacements2D.map((p) => p.y + p.size * 0.5));
    expect(sanchi2DSel.labelOffsetY - sanchiMotifBottom2D).toBeGreaterThanOrEqual(12);

    // 2D fallback at close zoom (z = 8.2): must still clear fallback 2D symbols.
    const fallback4 = estimateModelFootprint({ zoom: 8.2, pitch: 0, motifCount: 4, isSelected: true });
    const fallbackPlacements = layoutMotifs2D(
      ["sanchi", "pillar", "stupa", "monastery"],
      symbolSizeForZoom(8.2) * 1.12,
    );
    const fallbackBottom = Math.max(...fallbackPlacements.map((p) => p.y + p.size * 0.5));
    checkBreathingRoom(fallback4);
    expect(fallback4.labelOffsetY - fallbackBottom).toBeGreaterThanOrEqual(12);

    // 3D focus zoom (z = 11.5, pitch = 48°): Sanchi 4-motif precinct extends further south than Udayagiri 1-motif.
    const udayagiri3DSel = estimateModelFootprint({ zoom: 11.5, pitch: 48, motifCount: 1, isSelected: true });
    const sanchi3DSel = estimateModelFootprint({ zoom: 11.5, pitch: 48, motifCount: 4, isSelected: true });
    const sanchi3DOverhead = estimateModelFootprint({ zoom: 11.5, pitch: 0, motifCount: 4, isSelected: true });

    checkBreathingRoom(udayagiri3DSel);
    checkBreathingRoom(sanchi3DSel);
    checkBreathingRoom(sanchi3DOverhead);

    expect(sanchi3DSel.baseBelow).toBeGreaterThan(udayagiri3DSel.baseBelow + 15);
    expect(sanchi3DSel.labelOffsetY).toBeGreaterThan(udayagiri3DSel.labelOffsetY + 15);
    expect(sanchi3DOverhead.labelOffsetY).toBeGreaterThan(sanchi3DSel.labelOffsetY);

    // Verify Sanchi 3D label clears the front-most projected miniature edge from layoutMotifs3D.
    const sanchi3DPlacements = layoutMotifs3D(["sanchi", "pillar", "stupa", "monastery"]);
    const frontZ = Math.max(...sanchi3DPlacements.map((p) => p.z + 0.5 * p.scale));
    const frontEdgePx = frontZ * miniatureTargetPxForZoom(11.5) * 1.04 * Math.cos((48 * Math.PI) / 180);
    expect(sanchi3DSel.labelOffsetY - frontEdgePx).toBeGreaterThanOrEqual(12);

    // Selected Sanchi remains visible above an open mobile bottom sheet (390×844, anchor at y=245).
    const mobilePlaced = layoutSiteLabels({
      sites: [
        {
          id: "group-sanchi",
          label: "Sanchi",
          coordinates: [77.74, 23.48],
          x: 195,
          y: 245,
          entryCount: 4,
          isUnesco: true,
          motifCount: 4,
        },
      ],
      zoom: 11.5,
      pitch: 48,
      selectedGroupId: "group-sanchi",
      hoveredGroupId: null,
      viewport: { width: 390, height: 844 },
      safeInsets: { top: 12, right: 12, bottom: 410, left: 12 },
    });
    expect(mobilePlaced.map((p) => p.id)).toEqual(["group-sanchi"]);
    expect(mobilePlaced[0]?.offsetY).toBe(sanchi3DSel.labelOffsetY);
  });

  const siteAt = (id: string, label: string, x: number, y: number, isUnesco = false): ProjectedSite => ({
    id, label, coordinates: [78.23, 24.52], x, y, entryCount: 1, isUnesco, motifCount: 1,
  });
  const baseLayout = {
    zoom: 7.0,
    pitch: 0,
    hoveredGroupId: null as string | null,
    viewport: { width: 1200, height: 800 },
    safeInsets: { top: 20, right: 84, bottom: 74, left: 16 },
  };

  test("keeps long multiword names intact for selected, hovered, and ordinary sites", () => {
    const names = [
      "Bhitari Monolithic Pillar and Imperial Inscription of Skandagupta",
      "Mahabodhi Temple Complex and Diamond Throne at Bodh Gaya",
      "Dashavatara Vishnu Temple at Deogarh in Lalitpur District",
    ];
    const placed = layoutSiteLabels({
      ...baseLayout,
      sites: [siteAt("sel", names[0], 240, 260, true), siteAt("hov", names[1], 600, 260, true), siteAt("ord", names[2], 920, 260)],
      selectedGroupId: "sel",
      hoveredGroupId: "hov",
    });
    expect(placed.map((p) => p.label)).toEqual(names);
    expect(placed.every((p) => !p.label.includes("…"))).toBe(true);
  });

  test("uses measured multi-line footprint for collisions, selected above-marker fallback, omission, and edge clamping", () => {
    const longName = "Bhitari Monolithic Pillar and Imperial Inscription of Skandagupta";
    const singleLine: LabelMeasurer = (_l, sel) => (sel ? { width: 220, height: 22 } : { width: 184, height: 22 });
    const multiLine: LabelMeasurer = (_l, sel) => (sel ? { width: 220, height: 72 } : { width: 184, height: 64 });

    const sites = [
      siteAt("sel", longName, 360, 260, true),
      siteAt("south-temple", "Second Temple", 360, 360),
      siteAt("north-reg", "Dashavatara Vishnu Temple at Deogarh", 700, 200),
      siteAt("south-marker", "Southern Stupa", 700, 310, true),
    ];
    expect(layoutSiteLabels({ ...baseLayout, sites, selectedGroupId: "sel", measureLabel: singleLine }).map((p) => p.id)).toContain("north-reg");

    const placed = layoutSiteLabels({ ...baseLayout, sites, selectedGroupId: "sel", measureLabel: multiLine });
    expect(placed.map((p) => p.id)).not.toContain("north-reg");
    expect(placed[0]).toMatchObject({ id: "sel", label: longName, width: 220, height: 72 });
    expect(placed[0]!.offsetY).toBeLessThan(0);

    // Controls block below and header blocks above on a small phone -> omit duplicate selected map label.
    expect(
      layoutSiteLabels({
        ...baseLayout,
        sites: [siteAt("sel", longName, 160, 185)],
        zoom: 11.5,
        pitch: 48,
        selectedGroupId: "sel",
        viewport: { width: 320, height: 640 },
        safeInsets: { top: 12, right: 12, bottom: 281, left: 12 },
        occludedRects: [
          { left: 4, right: 260, top: 4, bottom: 96 },
          { left: 178, right: 316, top: 277, bottom: 367 },
        ],
        measureLabel: () => ({ width: 216, height: 72 }),
      }),
    ).toEqual([]);

    // Desktop right drawer open -> selected label clamps horizontally inside safeBounds.
    const clamped = layoutSiteLabels({
      ...baseLayout,
      sites: [siteAt("sel", longName, 750, 300)],
      zoom: 11.5,
      pitch: 48,
      selectedGroupId: "sel",
      safeInsets: { top: 16, right: 416, bottom: 74, left: 16 },
      measureLabel: multiLine,
    });
    expect(clamped[0]?.offsetX).toBe(-76);
    expect(750 + clamped[0]!.offsetX + clamped[0]!.width / 2).toBeLessThanOrEqual(784);
  });
});
