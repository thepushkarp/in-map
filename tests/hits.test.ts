import { describe, expect, test } from "bun:test";
import type { SiteGroup } from "../lib/catalogue";
import { MAX_ZOOM } from "../lib/camera";
import {
  CLUSTER_ID_PREFIX,
  ZOOM_CLUSTER_MAX,
  clusterPoints2D,
  layoutExactYearPills,
  layoutMotifs2D,
  layoutMotifs3D,
  miniatureTargetPxForZoom,
  parseClusterId,
  symbolSizeForZoom,
  type ClusterInputPoint,
} from "../lib/atlas-scene-layout";
import { formatMapSiteLabel } from "../lib/site-labels";
import {
  MAX_ESTIMATED_MODEL_HEIGHT_PX,
  chooserSafeInsets,
  clampPopoverPosition,
  estimateModelFootprint,
  estimateModelHeightPx,
  layoutSiteLabels,
  rectsOverlap,
  resolveMapClick,
  resolveSheetHeightPx,
  uniqueHitGroups,
  type LabelMeasurer,
  type PlacedSiteLabel,
  type ProjectedSite,
  type Rect,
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
    periodBucket: "gupta",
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
    expect(ids).toContain("group-d");
    // Northern Mound's below slot hits Tall Stupa's upward pitched model box, so it flips above.
    const northernMound = placed.find((item) => item.id === "group-c");
    expect(northernMound).toBeDefined();
    expect(northernMound!.offsetY).toBeLessThan(0);
    // Far Eastern Temple flips left to stay strictly inside safeBounds.
    const farEast = placed.find((item) => item.id === "group-edge");
    expect(farEast).toBeDefined();
    expect(farEast!.offsetX).toBeLessThan(0);
    expect(1110 + farEast!.offsetX + farEast!.width / 2).toBeLessThanOrEqual(
      viewport.width - safeInsets.right,
    );
    // group-b is surrounded on its side/below/above by Deogarh's model & label or fits only if clear.
    const deogarh = placed[0]!;
    const deogarhBox: Rect = {
      left: 500 + deogarh.offsetX - deogarh.width / 2,
      right: 500 + deogarh.offsetX + deogarh.width / 2,
      top: 400 + deogarh.offsetY,
      bottom: 400 + deogarh.offsetY + deogarh.height,
    };
    const nearby = placed.find((item) => item.id === "group-b");
    if (nearby) {
      const nearbyBox: Rect = {
        left: 510 + nearby.offsetX - nearby.width / 2,
        right: 510 + nearby.offsetX + nearby.width / 2,
        top: 405 + nearby.offsetY,
        bottom: 405 + nearby.offsetY + nearby.height,
      };
      expect(rectsOverlap(deogarhBox, nearbyBox)).toBe(false);
    }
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

    // Neighbor label 120px north of a 130px pitched model cannot sit below (would overlap spire),
    // so it flips cleanly above instead of obstructing Bhitargaon's upper spire.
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

    expect(placed[0]?.id).toBe("group-tall");
    expect(placed[0]?.offsetY).toBe(pitched130.labelOffsetY);
    const northPlaced = placed.find((p) => p.id === "group-north-close");
    expect(northPlaced).toBeDefined();
    expect(northPlaced!.offsetY).toBeLessThan(0);
    expect(320 + northPlaced!.offsetY + northPlaced!.height).toBeLessThan(440 - pitched130.heightAbove);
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
    const singlePlaced = layoutSiteLabels({ ...baseLayout, sites, selectedGroupId: "sel", measureLabel: singleLine });
    expect(singlePlaced.find((p) => p.id === "north-reg")?.offsetY).toBeGreaterThan(0);

    const placed = layoutSiteLabels({ ...baseLayout, sites, selectedGroupId: "sel", measureLabel: multiLine });
    // Multi-line north-reg collides below with south-marker and flips cleanly above.
    expect(placed.find((p) => p.id === "north-reg")?.offsetY).toBeLessThan(0);
    expect(placed[0]).toMatchObject({ id: "sel", label: longName, width: 220, height: 72 });
    expect(placed[0]!.offsetY).toBeLessThan(0);

    // When all 4 directions for an ordinary multi-line label are blocked, it is omitted.
    const blockedAllSides = layoutSiteLabels({
      ...baseLayout,
      sites: [siteAt("north-reg", "Dashavatara Vishnu Temple at Deogarh", 700, 200)],
      selectedGroupId: "",
      occludedRects: [
        { left: 500, right: 900, top: 215, bottom: 320 }, // below
        { left: 500, right: 900, top: 80, bottom: 185 }, // above
        { left: 710, right: 960, top: 150, bottom: 250 }, // right
        { left: 440, right: 690, top: 150, bottom: 250 }, // left
      ],
      measureLabel: multiLine,
    });
    expect(blockedAllSides).toEqual([]);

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

  function placedRect(site: ProjectedSite, placed: PlacedSiteLabel): Rect {
    const cx = site.x + placed.offsetX;
    return {
      left: cx - placed.width / 2,
      right: cx + placed.width / 2,
      top: site.y + placed.offsetY,
      bottom: site.y + placed.offsetY + placed.height,
    };
  }

  test("Gangdhar label never overlaps Ujjayini city dot and flips cleanly above/beside", () => {
    // At z6, ~0.73° south translates to ~35px below Gangdhar where Ujjayini's city dot sits.
    const gangdhar: ProjectedSite = {
      id: "group-gangdhar",
      label: "Gangdhar",
      coordinates: [75.62056, 23.94194],
      x: 420,
      y: 360,
      entryCount: 1,
      isUnesco: false,
      motifCount: 1,
    };
    const ujjayiniDot: Rect = { left: 426 - 10, right: 426 + 10, top: 394 - 10, bottom: 394 + 10 };

    const ordinaryPlaced = layoutSiteLabels({
      ...baseLayout,
      zoom: 6.0,
      sites: [gangdhar],
      selectedGroupId: "",
      cityObstacles: [ujjayiniDot],
    });

    expect(ordinaryPlaced).toHaveLength(1);
    expect(ordinaryPlaced[0]!.offsetY).toBeLessThan(0);
    expect(rectsOverlap(placedRect(gangdhar, ordinaryPlaced[0]!), ujjayiniDot)).toBe(false);

    // Even when selected AND blocked both below (Ujjayini dot) and above (header/label),
    // the selected label flips beside (right/left) without overlapping the city dot.
    const aboveBlocker: Rect = { left: 320, right: 520, top: 270, bottom: 340 };
    const selectedPlaced = layoutSiteLabels({
      ...baseLayout,
      zoom: 6.0,
      sites: [gangdhar],
      selectedGroupId: "group-gangdhar",
      cityObstacles: [ujjayiniDot, aboveBlocker],
    });

    expect(selectedPlaced).toHaveLength(1);
    expect(selectedPlaced[0]!.offsetX).not.toBe(0);
    expect(rectsOverlap(placedRect(gangdhar, selectedPlaced[0]!), ujjayiniDot)).toBe(false);
    expect(rectsOverlap(placedRect(gangdhar, selectedPlaced[0]!), aboveBlocker)).toBe(false);
  });

  test("Shravasti label never overlaps Ayodhya city dot", () => {
    // At z6, Ayodhya sits ~0.72° south and ~0.15° east of Shravasti (~35px south, ~6px east).
    const shravasti: ProjectedSite = {
      id: "group-shravasti",
      label: "Shravasti",
      coordinates: [82.05, 27.52],
      x: 640,
      y: 280,
      entryCount: 1,
      isUnesco: false,
      motifCount: 1,
    };
    const ayodhyaDot: Rect = { left: 646 - 10, right: 646 + 10, top: 315 - 10, bottom: 315 + 10 };

    const placed = layoutSiteLabels({
      ...baseLayout,
      zoom: 6.0,
      sites: [shravasti],
      selectedGroupId: "",
      cityObstacles: [ayodhyaDot],
    });

    expect(placed).toHaveLength(1);
    expect(rectsOverlap(placedRect(shravasti, placed[0]!), ayodhyaDot)).toBe(false);
    expect(placed[0]!.offsetY).toBeLessThan(0);
  });

  test("prioritizes greatSiteIds ahead of UNESCO and ordinary sites after selected and hovered", () => {
    const sites: ProjectedSite[] = [
      siteAt("site-unesco", "Sanchi", 300, 300, true),
      siteAt("site-great", "Deogarh", 304, 302, false),
      siteAt("site-hov", "Eran", 500, 300, false),
      siteAt("site-sel", "Bhitargaon", 700, 300, false),
    ];

    const placed = layoutSiteLabels({
      ...baseLayout,
      zoom: 6.5,
      sites,
      selectedGroupId: "site-sel",
      hoveredGroupId: "site-hov",
      greatSiteIds: new Set(["site-great"]),
      maxLabels: 3,
    });

    expect(placed.map((p) => p.id)).toEqual(["site-sel", "site-hov", "site-great"]);
  });

  test("clusterPoints2D clusters dense ordinary sites below z6.5, preserves great/selected sites, and unclusters at z6.5+", () => {
    const points: ClusterInputPoint[] = [
      { id: "site-c", x: 108, y: 106, coordinates: [77.8, 23.5], periodBucket: "regional" },
      { id: "site-a", x: 100, y: 100, coordinates: [77.7, 23.6], periodBucket: "gupta" },
      { id: "site-b", x: 112, y: 102, coordinates: [77.9, 23.4], periodBucket: "later" },
      // Great site right on top of the dense cluster — must remain unclustered.
      { id: "site-great", x: 102, y: 101, coordinates: [77.72, 23.58], isGreatSite: true, periodBucket: "gupta" },
      // Selected site right on top of the dense cluster — must remain unclustered.
      { id: "site-sel", x: 104, y: 103, coordinates: [77.74, 23.56], periodBucket: "gupta" },
      // Isolated ordinary site far away — stays singleton site.
      { id: "site-solo", x: 300, y: 300, coordinates: [85.0, 25.0], periodBucket: "gupta" },
    ];

    // Below ZOOM_CLUSTER_MAX (z4.5): merge radius is 26px.
    const overview = clusterPoints2D(points, 4.5, "site-sel");
    const clusters = overview.filter((n) => n.kind === "cluster");
    const singles = overview.filter((n) => n.kind === "site");

    expect(clusters).toHaveLength(1);
    const cluster = clusters[0]!;
    expect(cluster.id).toBe(`${CLUSTER_ID_PREFIX}site-a,site-b,site-c`);
    expect(cluster.memberIds).toEqual(["site-a", "site-b", "site-c"]);
    expect(parseClusterId(cluster.id)).toEqual(["site-a", "site-b", "site-c"]);
    expect(parseClusterId("group-001")).toBeNull();
    expect(parseClusterId(CLUSTER_ID_PREFIX)).toBeNull();
    expect(cluster.x).toBeCloseTo((100 + 112 + 108) / 3, 5);
    expect(cluster.y).toBeCloseTo((100 + 102 + 106) / 3, 5);
    expect(cluster.coordinates[0]).toBeCloseTo((77.7 + 77.9 + 77.8) / 3, 5);
    expect(cluster.coordinates[1]).toBeCloseTo((23.6 + 23.4 + 23.5) / 3, 5);
    expect(cluster.counts).toEqual({ gupta: 1, regional: 1, later: 1 });

    expect(singles.map((s) => s.id).sort()).toEqual(["site-great", "site-sel", "site-solo"]);

    // Radius shrinks linearly from 26px at z4.5 down to 15px at z6.5:
    // two points 20px apart cluster at z4.5 (r=26), but separate at z6.0 (r=17.75).
    const pair: ClusterInputPoint[] = [
      { id: "p1", x: 100, y: 100, coordinates: [77.0, 23.0], periodBucket: "gupta" },
      { id: "p2", x: 120, y: 100, coordinates: [77.2, 23.0], periodBucket: "gupta" },
    ];
    expect(clusterPoints2D(pair, 4.5).map((n) => n.kind)).toEqual(["cluster"]);
    expect(clusterPoints2D(pair, 6.0).map((n) => n.kind)).toEqual(["site", "site"]);

    // At ZOOM_CLUSTER_MAX (z6.5) and above, everything is returned unclustered.
    const unclustered = clusterPoints2D(points, ZOOM_CLUSTER_MAX, "site-sel");
    expect(unclustered).toHaveLength(points.length);
    expect(unclustered.every((n) => n.kind === "site")).toBe(true);
  });

  test("clusterPoints2D merges touching cluster seals in a second pass and supports custom mobile radius", () => {
    // Two distinct seeds 28px apart (outside base 26px seed radius), each with a close pair ->
    // rendered seals (r ~12.6px each, minDist ~29.2px) would kiss and must merge cleanly into 1 seal.
    const touchingSeals: ClusterInputPoint[] = [
      { id: "a1", x: 100, y: 100, coordinates: [77.0, 23.0], periodBucket: "gupta" },
      { id: "a2", x: 102, y: 101, coordinates: [77.02, 23.01], periodBucket: "gupta" },
      { id: "b1", x: 127, y: 100, coordinates: [77.3, 23.0], periodBucket: "regional" },
      { id: "b2", x: 128, y: 101, coordinates: [77.31, 23.01], periodBucket: "later" },
    ];
    const merged = clusterPoints2D(touchingSeals, 4.2);
    const clusters = merged.filter((n) => n.kind === "cluster");
    expect(clusters).toHaveLength(1);
    expect(clusters[0]!.memberIds).toEqual(["a1", "a2", "b1", "b2"]);
    expect(clusters[0]!.counts).toEqual({ gupta: 2, regional: 1, later: 1 });

    // Mobile custom minRadiusPx=34 clusters two points 30px apart at overview.
    const widePair: ClusterInputPoint[] = [
      { id: "m1", x: 100, y: 100, coordinates: [77.0, 23.0], periodBucket: "gupta" },
      { id: "m2", x: 130, y: 100, coordinates: [77.4, 23.0], periodBucket: "gupta" },
    ];
    expect(clusterPoints2D(widePair, 4.2).every((n) => n.kind === "site")).toBe(true);
    expect(clusterPoints2D(widePair, 4.2, null, { minRadiusPx: 34 }).filter((n) => n.kind === "cluster")).toHaveLength(1);
  });

  test("layoutExactYearPills separates adjacent 380 CE and 415 CE badges cleanly within viewport", () => {
    const placed = layoutExactYearPills(
      [
        {
          id: "mathura",
          label: "380 CE",
          anchorX: 400,
          anchorY: 300,
          halfW: 12,
          minY: 288,
          maxY: 312,
          width: 44,
          height: 14,
        },
        {
          id: "bilsad",
          label: "415 CE",
          anchorX: 414,
          anchorY: 302,
          halfW: 12,
          minY: 290,
          maxY: 314,
          width: 44,
          height: 14,
        },
      ],
      { width: 800, height: 600 },
    );

    expect(placed).toHaveLength(2);
    const [p1, p2] = placed;
    const box1: Rect = { left: p1.x - 22, right: p1.x + 22, top: p1.y - 7, bottom: p1.y + 7 };
    const box2: Rect = { left: p2.x - 22, right: p2.x + 22, top: p2.y - 7, bottom: p2.y + 7 };
    expect(rectsOverlap(box1, box2)).toBe(false);
    expect(box1.left).toBeGreaterThanOrEqual(8);
    expect(box2.right).toBeLessThanOrEqual(792);
  });

  test("formatMapSiteLabel strips excavation codes and shortens verbose mid-zoom labels", () => {
    expect(formatMapSiteLabel("Mansar sanctuary on Hidimba Tekdi MNS III")).toBe("Mansar sanctuary");
    expect(formatMapSiteLabel("Mansar palace or royal residence MNS II")).toBe("Mansar palace");
    expect(formatMapSiteLabel("Ramtek hill temples of Narasimha, Varaha and Trivikrama")).toBe(
      "Ramtek hill temples",
    );
    expect(formatMapSiteLabel("Tala Devrani and Jethani temples")).toBe("Tala twin temples");
    expect(formatMapSiteLabel("Sanchi")).toBe("Sanchi");
    expect(formatMapSiteLabel("Ahichhatra terraced brick shrine ACI")).toBe(
      "Ahichhatra terraced brick shrine",
    );
  });
});
