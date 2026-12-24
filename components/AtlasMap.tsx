"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { LngLat, Map as MapLibreMap } from "maplibre-gl";
import {
  Map,
  Marker,
  type ErrorEvent,
  type MapLayerMouseEvent,
  type MapSourceDataEvent,
  type MapStyleDataEvent,
  type MapRef,
  type ViewStateChangeEvent,
} from "@vis.gl/react-maplibre";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { attachScene, type ScenePoint } from "@/lib/atlas-scene";
import {
  deriveCatalogue,
  type CatalogueDocument,
  type CatalogueEntry,
  type SiteGroup,
} from "@/lib/catalogue";
import {
  ATLAS_BOUNDS,
  MAX_PITCH,
  MAX_ZOOM,
  OVERVIEW_BEARING,
  OVERVIEW_PITCH,
  REGION_BOUNDS,
  SITE_FOCUS_PITCH,
  cameraMotionOptions,
  constrainCameraToBounds,
  isDesktopWidth,
  isTiltedPitch,
  nextTogglePitch,
  overviewFitPadding,
  overviewResetCamera,
  panelOffset,
  prefersReducedMotion,
  siteFocusCamera,
} from "@/lib/camera";
import {
  chooserSafeInsets,
  estimateModelFootprint,
  estimateSiteLabelSize,
  layoutSiteLabels,
  resolveMapClick,
  resolveSheetHeightPx,
  uniqueHitGroups,
  type LabelMeasurer,
  type LabelSize,
  type PlacedSiteLabel,
  type ProjectedSite,
  type Rect,
  type SafeInsets,
  type ViewportSize,
} from "@/lib/hits";
import {
  HILLSHADE_DETAIL_LAYER,
  SATELLITE_SOURCE,
  STARTUP_SOURCE,
  buildMapStyle,
  detailHillshadeExaggerationExpression,
} from "@/lib/map-style";
import { matchesSiteFilters, type MotifFamily, type PeriodFilter } from "@/lib/motif-families";
import { groupMotifs, resolveMotif } from "@/lib/motifs";
import { RandomSiteDeck } from "@/lib/random-site";
import { SCALE_WIDTH_PX, scaleLabel } from "@/lib/scale";
import { transformTerrainRequest } from "@/lib/terrain-detail";
import { webglAvailable } from "@/lib/webgl";
import { cities } from "@/data/cities";
import { layoutCityLabels, type CityLabel } from "@/lib/city-labels";
import { playMonumentChimeSfx } from "@/lib/intro-sfx";
import AmbientMusic from "./AmbientMusic";
import CloudIntro from "./CloudIntro";
import Compass from "./Compass";
import Credits from "./Credits";
import ExploreSites from "./ExploreSites";
import MapControls from "./MapControls";
import MapFailure, { type MapFailureReason } from "./MapFailure";
import { MotifCanvas } from "./MotifCanvas";
import PlacePanel, { type SheetMetrics } from "./PlacePanel";
import SiteChooser from "./SiteChooser";
import styles from "./AtlasMap.module.css";

type RiverAnchor = {
  coordinates: [number, number];
  rotate: number;
  offset?: [number, number];
};

type RiverLabel = {
  name: string;
  minZoom: number;
  tier: "primary" | "principal";
  anchors: readonly RiverAnchor[];
};

type PlacedRiverLabel = {
  name: string;
  coordinates: [number, number];
  minZoom: number;
  rotate: number;
  offset: [number, number];
  tier: "primary" | "principal";
};

const RIVER_LABEL_MAX_ZOOM = 8.6;
/** Minimum map zoom before clicking a monument opens its showcase; below this, clicking zooms in first. */
const SITE_OPEN_MIN_ZOOM = 9.0;
const LABEL_SITE_CLEARANCE_PX = 6;
const LABEL_MODEL_CULL_MARGIN_PX = 160;
const DEFAULT_RIVER_OFFSET: [number, number] = [0, -9];

/**
 * Major river orientation labels with ordered candidate anchors sampled directly from the
 * bundled `public/geo/rivers.geojson` courses so labels relocate along the true river reach
 * (or hide) rather than sitting underneath site motifs or labels.
 */
const RIVER_LABELS: readonly RiverLabel[] = [
  {
    name: "Ganga",
    minZoom: 3.4,
    tier: "primary",
    anchors: [
      { coordinates: [80.814, 26.03], rotate: 8, offset: [0, -10] },
      { coordinates: [79.558, 27.531], rotate: 32, offset: [8, -8] },
      { coordinates: [86.507, 25.463], rotate: 10, offset: [0, -10] },
      { coordinates: [87.512, 25.382], rotate: 8, offset: [0, -10] },
      { coordinates: [78.441, 28.151], rotate: 38, offset: [9, -7] },
      { coordinates: [83.898, 25.524], rotate: -10, offset: [0, -10] },
      { coordinates: [88.516, 24.367], rotate: 18, offset: [8, -8] },
    ],
  },
  {
    name: "Yamuna",
    minZoom: 3.6,
    tier: "primary",
    anchors: [
      { coordinates: [78.306, 27.125], rotate: 18, offset: [0, 10] },
      { coordinates: [79.529, 26.321], rotate: 30, offset: [-6, 10] },
      { coordinates: [77.21, 29.929], rotate: -76, offset: [-11, 0] },
      { coordinates: [77.141, 29.13], rotate: -82, offset: [-11, 0] },
      { coordinates: [80.277, 25.926], rotate: 28, offset: [-4, 10] },
      { coordinates: [81.087, 25.511], rotate: 20, offset: [-4, 10] },
    ],
  },
  {
    name: "Narmada",
    minZoom: 3.4,
    tier: "primary",
    anchors: [
      { coordinates: [77.639, 22.732], rotate: -22, offset: [0, 10] },
      { coordinates: [75.69, 22.155], rotate: -8, offset: [0, 10] },
      { coordinates: [74.897, 22.082], rotate: -7, offset: [0, 10] },
      { coordinates: [76.565, 22.227], rotate: -16, offset: [0, 10] },
      { coordinates: [79.312, 23.092], rotate: -5, offset: [0, 10] },
      { coordinates: [80.327, 22.726], rotate: -18, offset: [0, 10] },
    ],
  },
  {
    name: "Indus",
    minZoom: 3.6,
    tier: "principal",
    anchors: [
      { coordinates: [69.016, 27.984], rotate: -44, offset: [-8, -6] },
      { coordinates: [70.645, 29.546], rotate: -56, offset: [-9, -5] },
      { coordinates: [68.124, 26.152], rotate: -62, offset: [-9, -4] },
    ],
  },
  {
    name: "Brahmaputra",
    minZoom: 3.7,
    tier: "principal",
    anchors: [
      { coordinates: [92.508, 26.516], rotate: -22, offset: [0, -10] },
      { coordinates: [93.863, 26.766], rotate: -28, offset: [0, -10] },
      { coordinates: [91.933, 26.27], rotate: -18, offset: [0, 10] },
    ],
  },
  {
    name: "Godavari",
    minZoom: 4.1,
    tier: "principal",
    anchors: [
      { coordinates: [78.378, 18.99], rotate: 10, offset: [0, -9] },
      { coordinates: [76.758, 18.99], rotate: 6, offset: [0, -9] },
      { coordinates: [80.444, 18.451], rotate: 40, offset: [8, -6] },
    ],
  },
  {
    name: "Krishna",
    minZoom: 4.2,
    tier: "principal",
    anchors: [
      { coordinates: [75.568, 16.429], rotate: 15, offset: [0, -9] },
      { coordinates: [77.572, 16.348], rotate: 14, offset: [0, -9] },
      { coordinates: [79.592, 16.667], rotate: -12, offset: [0, -9] },
    ],
  },
  {
    name: "Mahanadi",
    minZoom: 4.2,
    tier: "principal",
    anchors: [
      { coordinates: [81.697, 21.63], rotate: -53, offset: [8, -4] },
      { coordinates: [84.313, 20.868], rotate: 18, offset: [0, -9] },
      { coordinates: [82.659, 21.721], rotate: 4, offset: [0, 9] },
    ],
  },
];

/** Exact 2D Separating Axis Theorem check between a rotated label OBB and an axis-aligned obstacle rect. */
function orientedBoxOverlapsRect(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  cos: number,
  sin: number,
  aabb: Rect,
  rect: Rect,
): boolean {
  if (aabb.right < rect.left || aabb.left > rect.right || aabb.bottom < rect.top || aabb.top > rect.bottom) {
    return false;
  }
  const bx = (rect.left + rect.right) / 2;
  const by = (rect.top + rect.bottom) / 2;
  const bhw = (rect.right - rect.left) / 2;
  const bhh = (rect.bottom - rect.top) / 2;
  const dx = bx - cx;
  const dy = by - cy;
  const absCos = Math.abs(cos);
  const absSin = Math.abs(sin);

  if (Math.abs(dx * cos + dy * sin) > hw + bhw * absCos + bhh * absSin) return false;
  if (Math.abs(-dx * sin + dy * cos) > hh + bhw * absSin + bhh * absCos) return false;
  return true;
}

function layoutLandmarks(params: {
  measureCity: (text: string) => LabelSize;
  map: MapLibreMap;
  zoom: number;
  pitch: number;
  bearing: number;
  sites: readonly ProjectedSite[];
  selectedGroupId: string;
  placedSiteLabels: readonly PlacedSiteLabel[];
  viewport: ViewportSize;
  safeInsets: SafeInsets;
  occludedRects: readonly Rect[];
}) {
  const {
    map,
    zoom,
    pitch,
    bearing,
    sites,
    selectedGroupId,
    placedSiteLabels,
    viewport,
    safeInsets,
    occludedRects,
  } = params;

  if (viewport.width <= 0 || viewport.height <= 0) {
    return { rivers: [], cities: [] };
  }

  const safeBounds: Rect = {
    left: safeInsets.left,
    right: Math.max(safeInsets.left, viewport.width - safeInsets.right),
    top: safeInsets.top,
    bottom: Math.max(safeInsets.top, viewport.height - safeInsets.bottom),
  };

  const obstacles: Rect[] = [...occludedRects];
  const projectedById = new globalThis.Map<string, ProjectedSite>();

  for (const site of sites) {
    projectedById.set(site.id, site);
    if (!Number.isFinite(site.x) || !Number.isFinite(site.y)) continue;
    if (
      site.x < -LABEL_MODEL_CULL_MARGIN_PX ||
      site.x > viewport.width + LABEL_MODEL_CULL_MARGIN_PX ||
      site.y < -LABEL_MODEL_CULL_MARGIN_PX ||
      site.y > viewport.height + LABEL_MODEL_CULL_MARGIN_PX
    ) {
      continue;
    }

    const footprint = estimateModelFootprint({
      zoom,
      pitch,
      motifCount: site.motifCount,
      isSelected: site.id === selectedGroupId,
      measuredHeightPx: site.modelHeightPx,
    });
    obstacles.push({
      left: site.x - footprint.halfWidth - LABEL_SITE_CLEARANCE_PX,
      right: site.x + footprint.halfWidth + LABEL_SITE_CLEARANCE_PX,
      top: site.y - footprint.heightAbove - LABEL_SITE_CLEARANCE_PX,
      bottom: site.y + footprint.baseBelow + LABEL_SITE_CLEARANCE_PX,
    });
  }

  for (const item of placedSiteLabels) {
    const site = projectedById.get(item.id);
    if (!site) continue;
    const centerX = site.x + item.offsetX;
    const halfW = item.width / 2;
    obstacles.push({
      left: centerX - halfW - 4,
      right: centerX + halfW + 4,
      top: site.y + item.offsetY - 2,
      bottom: site.y + item.offsetY + item.height + 2,
    });
  }

  // Dots stay fixed even when there is no space for the associated name.
  const points = cities.map((city) => {
    const { x, y } = map.project(city.coordinates);
    obstacles.push({ left: x - 5, right: x + 5, top: y - 5, bottom: y + 5 });
    return { city, x, y };
  });

  const rivers: PlacedRiverLabel[] = [];

  for (const river of RIVER_LABELS) {
    if (zoom >= RIVER_LABEL_MAX_ZOOM || zoom < river.minZoom - 0.1) continue;

    const charW = river.tier === "primary" ? 8.4 : 7.4;
    const hw = (river.name.length * charW + 6) / 2;
    const hh = river.tier === "primary" ? 9 : 8;

    for (const anchor of river.anchors) {
      const pt = map.project(anchor.coordinates);
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;

      const offset = anchor.offset ?? DEFAULT_RIVER_OFFSET;
      const cx = pt.x + offset[0];
      const cy = pt.y + offset[1];
      const theta = ((anchor.rotate - bearing) * Math.PI) / 180;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const aabbHalfW = Math.abs(cos) * hw + Math.abs(sin) * hh;
      const aabbHalfH = Math.abs(sin) * hw + Math.abs(cos) * hh;
      const aabb: Rect = {
        left: cx - aabbHalfW,
        right: cx + aabbHalfW,
        top: cy - aabbHalfH,
        bottom: cy + aabbHalfH,
      };

      if (
        aabb.left < safeBounds.left ||
        aabb.right > safeBounds.right ||
        aabb.top < safeBounds.top ||
        aabb.bottom > safeBounds.bottom
      ) {
        continue;
      }

      if (obstacles.some((rect) => orientedBoxOverlapsRect(cx, cy, hw, hh, cos, sin, aabb, rect))) {
        continue;
      }

      rivers.push({
        name: river.name,
        coordinates: anchor.coordinates,
        minZoom: river.minZoom,
        rotate: anchor.rotate,
        offset,
        tier: river.tier,
      });
      obstacles.push({
        left: aabb.left - 4,
        right: aabb.right + 4,
        top: aabb.top - 4,
        bottom: aabb.bottom + 4,
      });
      break;
    }
  }

  return {
    rivers,
    cities: layoutCityLabels(points, zoom, safeBounds, obstacles, params.measureCity),
  };
}

const WATERBODY_LABELS: readonly { name: string; coordinates: [number, number] }[] = [
  { name: "Arabian Sea", coordinates: [69.3, 14.0] },
  { name: "Bay of Bengal", coordinates: [88.4, 15.0] },
];

/** How long the map may take to start before it is declared failed; slow connections need several seconds. */
const LOAD_TIMEOUT_MS = 30_000;

// Built once: a new style object would make the map re-diff its whole style.
const MAP_STYLE = buildMapStyle();
// Shared WebGL2 context options (MapLibre v6 API) so 3D miniatures and map edges render with MSAA.
const CANVAS_CONTEXT_ATTRIBUTES = { antialias: true };

// MapLibre locates its worker relative to its own module URL, which the bundler relocates, so
// the worker is served from public/vendor (see scripts/copy-maplibre-worker.ts) and set explicitly.
// The library is imported here, not by the React wrapper, so the URL is set before any map exists.
const MAP_LIB = import("maplibre-gl").then((lib) => {
  lib.setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${lib.getVersion()}`);
  return lib;
});

type AttachedScene = ReturnType<typeof attachScene>;

type RestoredCamera = {
  longitude: number;
  latitude: number;
  zoom: number;
  bearing: number;
  pitch: number;
};

type ChooserState = {
  candidates: readonly SiteGroup[];
  anchor: { x: number; y: number };
  viewport: ViewportSize;
  safeInsets: SafeInsets;
};

type HoverPreviewState = {
  group: SiteGroup;
  entry: CatalogueEntry;
  photoSrc: string | null;
  x: number;
  y: number;
  zoomedIn: boolean;
  placeBelow: boolean;
};

const HOVER_CARD_WIDTH = 248;
const HOVER_CARD_MARGIN = 14;

type AtlasMapProps = {
  catalogue: CatalogueDocument;
  versionHash: string;
};

export default function AtlasMap({ catalogue, versionHash }: AtlasMapProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const derived = useMemo(() => deriveCatalogue(catalogue), [catalogue]);
  const {
    sites,
    sitesById,
    sectionsById,
    sourcesByCode,
    siteGroups,
    groupByEntryId,
    groupTabLabels,
  } = derived;

  const [selectedFamilies, setSelectedFamilies] = useState<MotifFamily[]>([]);
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("all");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const hasActiveFilters = selectedFamilies.length > 0 || periodFilter !== "all";

  const filteredSites = useMemo(() => {
    if (!hasActiveFilters) return sites;
    return sites.filter((entry) => matchesSiteFilters(entry, selectedFamilies, periodFilter));
  }, [hasActiveFilters, periodFilter, selectedFamilies, sites]);

  const filteredSiteIdSet = useMemo(
    () => new Set(filteredSites.map((s) => s.id)),
    [filteredSites],
  );

  const filteredSiteGroups = useMemo<readonly SiteGroup[]>(() => {
    if (!hasActiveFilters) return siteGroups;
    const groups: SiteGroup[] = [];
    for (const group of siteGroups) {
      const matchingIds = group.entryIds.filter((id) => filteredSiteIdSet.has(id));
      if (matchingIds.length === 0) continue;
      if (matchingIds.length === group.entryIds.length) {
        groups.push(group);
        continue;
      }
      const matchingEntries = matchingIds
        .map((id) => sitesById.get(id))
        .filter((item): item is CatalogueEntry => Boolean(item));
      const first = matchingEntries[0];
      if (!first) continue;
      // Preserve a complex's category when multiple matching records remain and at least one
      // shares that category; otherwise derive from the remaining matching entries.
      const keepGroupCategory =
        matchingEntries.length > 1 &&
        matchingEntries.some((item) => item.category === group.category);
      groups.push({
        ...group,
        entryIds: matchingIds,
        label: matchingEntries.length > 1 ? group.label : first.name,
        category: keepGroupCategory ? group.category : first.category,
        isNonGupta: matchingEntries.every((item) => Boolean(item.factCheck.commissionLabel)),
        regionalCount: matchingEntries.filter((item) => Boolean(item.factCheck.commissionLabel)).length,
        isApproximate: matchingEntries.every((item) => Boolean(item.approximateLocation)),
        hasError: matchingEntries.some((item) => item.factCheck.verdict === "error"),
        isUnesco: matchingEntries.some((item) => item.section === 1),
      });
    }
    return groups;
  }, [filteredSiteIdSet, hasActiveFilters, siteGroups, sitesById]);

  const filteredGroupById = useMemo(
    () => new globalThis.Map<string, SiteGroup>(filteredSiteGroups.map((g) => [g.id, g])),
    [filteredSiteGroups],
  );
  const filteredGroupByEntryId = useMemo(
    () =>
      new globalThis.Map<string, SiteGroup>(
        filteredSiteGroups.flatMap((g) => g.entryIds.map((entryId) => [entryId, g] as const)),
      ),
    [filteredSiteGroups],
  );

  // Filter site groups first, then resolve distinct architectural motifs for the remaining entries.
  const scenePoints = useMemo<ScenePoint[]>(
    () =>
      filteredSiteGroups.map((group) => ({
        id: group.id,
        coordinates: group.coordinates,
        motifs: groupMotifs(group, sitesById),
        isNonGupta: group.isNonGupta,
        isApproximate: group.isApproximate,
      })),
    [filteredSiteGroups, sitesById],
  );

  const motifCountByGroupId = useMemo(
    () => new globalThis.Map<string, number>(scenePoints.map((pt) => [pt.id, pt.motifs.length])),
    [scenePoints],
  );

  const siteId = searchParams.get("site");
  const selected = siteId ? (sitesById.get(siteId) ?? null) : null;
  const selectedGroup = selected
    ? (filteredGroupByEntryId.get(selected.id) ?? groupByEntryId.get(selected.id) ?? null)
    : null;
  const selectedSceneGroupId =
    selectedGroup && filteredGroupById.has(selectedGroup.id) ? selectedGroup.id : "";

  const navSites = useMemo(() => {
    if (!hasActiveFilters) return sites;
    return filteredSites;
  }, [filteredSites, hasActiveFilters, sites]);

  const navSiteIndexById = useMemo(
    () => new globalThis.Map<string, number>(navSites.map((s, idx) => [s.id, idx])),
    [navSites],
  );
  const selectedIndex = selected ? (navSiteIndexById.get(selected.id) ?? 0) : -1;

  const siblings = useMemo<readonly CatalogueEntry[]>(() => {
    if (!selected) return [];
    const activeGroup = hasActiveFilters
      ? (filteredGroupByEntryId.get(selected.id) ?? null)
      : selectedGroup;
    if (!activeGroup) return [selected];
    return activeGroup.entryIds
      .map((id) => sitesById.get(id))
      .filter((item): item is CatalogueEntry => Boolean(item));
  }, [filteredGroupByEntryId, hasActiveFilters, selected, selectedGroup, sitesById]);

  const groupLabel = selected ? (selectedGroup?.label ?? null) : null;

  const [creditsOpen, setCreditsOpen] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [satelliteReady, setSatelliteReady] = useState(false);
  const [skipIntro] = useState(() => Boolean(siteId) || prefersReducedMotion());
  const [introDone, setIntroDone] = useState(skipIntro);
  const pendingIntroGlideRef = useRef(false);
  const sfxEnabledRef = useRef(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  if (!selected && sheetExpanded) {
    setSheetExpanded(false);
  }
  const [isTilted, setIsTilted] = useState(false);
  const [cursor, setCursor] = useState<string>("");
  const [liveStatus, setLiveStatus] = useState<string>("");
  const [visibleSiteLabels, setVisibleSiteLabels] = useState<readonly PlacedSiteLabel[]>([]);
  const [cityLabels, setCityLabels] = useState<CityLabel[]>([]);
  const cityMeasureRef = useRef<HTMLSpanElement>(null);
  const [visibleRiverLabels, setVisibleRiverLabels] = useState<readonly PlacedRiverLabel[]>([]);
  const [siteChooser, setSiteChooser] = useState<ChooserState | null>(null);
  const [hoverPreview, setHoverPreview] = useState<HoverPreviewState | null>(null);
  const [mapInstance, setMapInstance] = useState<{
    key: number;
    camera: RestoredCamera | null;
  }>({ key: 0, camera: null });

  const mapRef = useRef<MapRef>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const filterWrapRef = useRef<HTMLElement>(null);
  const bottomBarRef = useRef<HTMLDivElement>(null);
  const scaleLabelRef = useRef<HTMLSpanElement>(null);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const labelMeasureRef = useRef<HTMLSpanElement>(null);
  const labelSizeCacheRef = useRef<globalThis.Map<string, LabelSize>>(new globalThis.Map());

  // Scope scene & readiness tracking to the live MapLibre instance so React / Next.js Activity
  // hide/show cycles cleanly recreate and destroy the 3D scene without leaking WebGL state.
  const revealedMapRef = useRef<MapLibreMap | null>(null);
  const constrainedMapRef = useRef<MapLibreMap | null>(null);
  const enforcingBoundsRef = useRef(false);
  const sceneRef = useRef<AttachedScene | null>(null);
  const sceneMapRef = useRef<MapLibreMap | null>(null);
  const contextRestoreCleanupRef = useRef<(() => void) | null>(null);
  const attachingSceneRef = useRef(false);
  const hoveredGroupIdRef = useRef<string | null>(null);
  const canvasTooltipRef = useRef<string | null>(null);
  const sheetHeightCssRef = useRef<string | null>(null);
  const randomDeckRef = useRef<RandomSiteDeck | null>(null);
  const nextFocusResetZoom = useRef(false);
  const keepControlFocusRef = useRef(false);

  // Callbacks handed to MapLibre outlive a render, so they read latest values from refs.
  const selectedRef = useRef<CatalogueEntry | null>(selected);
  const selectedGroupIdRef = useRef<string>(selectedSceneGroupId);
  const creditsOpenRef = useRef(creditsOpen);
  const filtersOpenRef = useRef(filtersOpen);
  const siteChooserRef = useRef<ChooserState | null>(siteChooser);
  const filteredSiteGroupsRef = useRef<readonly SiteGroup[]>(filteredSiteGroups);
  const filteredGroupByIdRef = useRef(filteredGroupById);
  const scenePointsRef = useRef<ScenePoint[]>(scenePoints);
  const motifCountByGroupIdRef = useRef(motifCountByGroupId);
  const versionHashRef = useRef(versionHash);

  useEffect(() => {
    selectedRef.current = selected;
    selectedGroupIdRef.current = selectedSceneGroupId;
  }, [selected, selectedSceneGroupId]);
  useEffect(() => {
    creditsOpenRef.current = creditsOpen;
  }, [creditsOpen]);
  useEffect(() => {
    filtersOpenRef.current = filtersOpen;
  }, [filtersOpen]);
  useEffect(() => {
    siteChooserRef.current = siteChooser;
  }, [siteChooser]);
  useEffect(() => {
    filteredSiteGroupsRef.current = filteredSiteGroups;
    filteredGroupByIdRef.current = filteredGroupById;
    scenePointsRef.current = scenePoints;
    motifCountByGroupIdRef.current = motifCountByGroupId;
  }, [filteredSiteGroups, filteredGroupById, scenePoints, motifCountByGroupId]);
  useEffect(() => {
    versionHashRef.current = versionHash;
  }, [versionHash]);
  useEffect(() => {
    randomDeckRef.current = new RandomSiteDeck(filteredSiteGroups);
  }, [filteredSiteGroups]);

  const initialViewState = useMemo(
    () =>
      mapInstance.camera ??
      (!skipIntro
        ? {
            longitude: 79.5,
            latitude: 21.8,
            zoom: 3.2,
            pitch: 24,
            bearing: -4,
          }
        : {
            bounds: REGION_BOUNDS,
            fitBoundsOptions: {
              padding: overviewFitPadding(typeof window !== "undefined" ? window.innerWidth : 1280),
            },
            pitch: OVERVIEW_PITCH,
            bearing: OVERVIEW_BEARING,
          }),
    [mapInstance.camera, skipIntro],
  );

  const [failure, setFailure] = useState<MapFailureReason | null>(() =>
    webglAvailable() ? null : "webgl",
  );

  const syncCanvasTooltip = useCallback((nextTooltip: string | null) => {
    if (canvasTooltipRef.current === nextTooltip) return;
    const canvas = mapRef.current?.getMap()?.getCanvas();
    if (!canvas) {
      canvasTooltipRef.current = null;
      return;
    }
    canvasTooltipRef.current = nextTooltip;
    if (nextTooltip) {
      canvas.dataset.tooltip = nextTooltip;
    } else {
      delete canvas.dataset.tooltip;
    }
  }, []);

  const destroyScene = useCallback(() => {
    const cleanupRestore = contextRestoreCleanupRef.current;
    contextRestoreCleanupRef.current = null;
    cleanupRestore?.();

    const prevConstrainedMap = constrainedMapRef.current;
    constrainedMapRef.current = null;
    if (prevConstrainedMap) {
      prevConstrainedMap.setTransformCameraUpdate(null);
    }

    const prevMap = sceneMapRef.current;
    if (prevMap) {
      const canvas = prevMap.getCanvas();
      if (canvas) delete canvas.dataset.tooltip;
    }
    canvasTooltipRef.current = null;

    const scene = sceneRef.current;
    sceneRef.current = null;
    sceneMapRef.current = null;
    attachingSceneRef.current = false;
    hoveredGroupIdRef.current = null;
    if (scene) {
      try {
        scene.destroy();
      } catch (err) {
        console.error("[atlas] scene destroy error:", err);
      }
    }
  }, []);

  const ensureScene = useCallback(
    (map: MapLibreMap) => {
      if (sceneMapRef.current === map && (sceneRef.current || attachingSceneRef.current)) return;
      if (!map.getSource(STARTUP_SOURCE)) return;
      destroyScene();
      sceneMapRef.current = map;
      attachingSceneRef.current = true;

      // MapLibre v6 leaves terrain/land shaders corrupted after a WebGL context restore;
      // remount just <Map> with the captured camera so filters, selection, and view stay intact.
      let handledRestore = false;
      const onContextRestored = () => {
        if (handledRestore || sceneMapRef.current !== map) return;
        handledRestore = true;
        const center = map.getCenter();
        const zoom = map.getZoom();
        const bearing = map.getBearing();
        const pitch = map.getPitch();
        const camera: RestoredCamera | null =
          Number.isFinite(center.lng) &&
          Number.isFinite(center.lat) &&
          Number.isFinite(zoom) &&
          Number.isFinite(bearing) &&
          Number.isFinite(pitch)
            ? {
                longitude: center.lng,
                latitude: center.lat,
                zoom,
                bearing,
                pitch,
              }
            : null;
        destroyScene();
        revealedMapRef.current = null;
        setMapInstance((prev) => ({ key: prev.key + 1, camera }));
      };
      const cleanupRestore = () => {
        map.off("webglcontextrestored", onContextRestored);
      };
      map.on("webglcontextrestored", onContextRestored);
      contextRestoreCleanupRef.current = cleanupRestore;

      try {
        const scene = attachScene(map);
        sceneRef.current = scene;
        scene.update(scenePointsRef.current, selectedGroupIdRef.current);
      } catch (err) {
        if (contextRestoreCleanupRef.current === cleanupRestore) {
          contextRestoreCleanupRef.current = null;
        }
        cleanupRestore();
        sceneMapRef.current = null;
        throw err;
      } finally {
        attachingSceneRef.current = false;
      }
    },
    [destroyScene],
  );

  useEffect(() => {
    if (failure) {
      destroyScene();
      return;
    }
    // Reset per-instance lifecycle tracking on mount, Activity reactivation, or WebGL context
    // recovery remount so a newly created MapLibre instance never inherits stale readiness.
    revealedMapRef.current = null;
    const mapKey = mapInstance.key;
    const timer = window.setTimeout(() => {
      if (!revealedMapRef.current) {
        if (mapKey > 0) console.error("[atlas] map recovery timed out");
        setFailure("load");
      }
    }, LOAD_TIMEOUT_MS);
    return () => {
      window.clearTimeout(timer);
      revealedMapRef.current = null;
      destroyScene();
    };
  }, [failure, mapInstance.key, destroyScene]);

  // Keep the top-left filter strip cleanly aligned directly beneath the freestanding cartouche.
  useEffect(() => {
    const root = rootRef.current;
    const header = document.querySelector("header");
    if (!root || !header) return;
    const syncHeaderOffset = () => {
      const rect = header.getBoundingClientRect();
      root.style.setProperty("--header-bottom", `${Math.ceil(rect.bottom)}px`);
    };
    syncHeaderOffset();
    const ro = new ResizeObserver(syncHeaderOffset);
    ro.observe(header);
    window.addEventListener("resize", syncHeaderOffset);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncHeaderOffset);
    };
  }, []);

  // Stay in sync when the historian publishes updates in another tab or returns from /admin
  // (including same-tab Next.js Link / Activity reactivation).
  useEffect(() => {
    let active = true;
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("in-map-catalogue");
      channel.onmessage = (event) => {
        if (event.data?.type === "published") {
          router.refresh();
        }
      };
    }

    const checkVersion = async () => {
      if (!active || document.visibilityState !== "visible") return;
      mapRef.current?.getMap()?.resize();
      try {
        const res = await fetch("/api/catalogue-version", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { versionHash?: string; degraded?: boolean };
        if (!active || data.degraded) return;
        if (data.versionHash && data.versionHash !== versionHashRef.current) {
          router.refresh();
        }
      } catch {
        // ignore transient network failures
      }
    };

    try {
      const lastPublished = window.sessionStorage.getItem("in-map:last-published");
      if (lastPublished) {
        window.sessionStorage.removeItem("in-map:last-published");
        router.refresh();
      } else {
        void checkVersion();
      }
    } catch {
      void checkVersion();
    }

    document.addEventListener("visibilitychange", checkVersion);
    return () => {
      active = false;
      channel?.close();
      document.removeEventListener("visibilitychange", checkVersion);
    };
  }, [router]);

  const onMapError = useCallback((event: ErrorEvent) => {
    console.error("[atlas] map error:", event.error);
    const sourceId = "sourceId" in event ? event.sourceId : undefined;
    // Terrain, relief-dem, ocean, coastline, and rivers degrade gracefully; only fatal map
    // initialization or the required physical land source triggers the failure screen.
    if (event.target === null || sourceId === STARTUP_SOURCE) {
      setFailure("load");
    }
  }, []);

  const select = useCallback((id: string | null) => {
    setSiteChooser(null);
    if (!id) {
      setSheetExpanded(false);
      sheetHeightCssRef.current = null;
    } else {
      setFiltersOpen(false);
      if (sfxEnabledRef.current) {
        void playMonumentChimeSfx();
      }
    }
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("site", id);
    else url.searchParams.delete("site");
    // Next.js routes history.replaceState through its router, so useSearchParams updates.
    window.history.replaceState(null, "", url);
  }, []);

  /** Reconcile an open selection when filters change so panel, complex list, and scene stay unified. */
  const reconcileSelectionWithFilters = useCallback(
    (nextFamilies: readonly MotifFamily[], nextPeriod: PeriodFilter) => {
      setSiteChooser(null);
      const current = selectedRef.current;
      if (!current) return;
      if (matchesSiteFilters(current, nextFamilies, nextPeriod)) return;
      const fullGroup = groupByEntryId.get(current.id);
      if (fullGroup) {
        const replacement = fullGroup.entryIds
          .map((id) => sitesById.get(id))
          .find((entry): entry is CatalogueEntry =>
            Boolean(entry && matchesSiteFilters(entry, nextFamilies, nextPeriod)),
          );
        if (replacement) {
          select(replacement.id);
          return;
        }
      }
      select(null);
    },
    [groupByEntryId, select, sitesById],
  );

  const toggleFamilyFilter = useCallback(
    (family: MotifFamily) => {
      const nextFamilies = selectedFamilies.includes(family)
        ? selectedFamilies.filter((item) => item !== family)
        : [...selectedFamilies, family];
      setSelectedFamilies(nextFamilies);
      reconcileSelectionWithFilters(nextFamilies, periodFilter);
    },
    [periodFilter, reconcileSelectionWithFilters, selectedFamilies],
  );

  const togglePeriodFilter = useCallback(
    (period: "gupta" | "regional") => {
      const nextPeriod: PeriodFilter = periodFilter === period ? "all" : period;
      setPeriodFilter(nextPeriod);
      reconcileSelectionWithFilters(selectedFamilies, nextPeriod);
    },
    [periodFilter, reconcileSelectionWithFilters, selectedFamilies],
  );

  const clearFilters = useCallback(() => {
    setSiteChooser(null);
    setSelectedFamilies([]);
    setPeriodFilter("all");
  }, []);

  const handleFiltersOpenChange = useCallback((open: boolean) => {
    if (open) {
      setCreditsOpen(false);
      setSiteChooser(null);
    }
    setFiltersOpen(open);
  }, []);

  const showWholeRegion = useCallback(() => {
    setSiteChooser(null);
    setCreditsOpen(false);
    setFiltersOpen(false);
    select(null);
    const map = mapRef.current?.getMap();
    if (!map) return;
    const cam = overviewResetCamera(window.innerWidth);
    map.fitBounds(cam.bounds, {
      padding: cam.padding,
      pitch: cam.pitch,
      bearing: cam.bearing,
      duration: cam.duration,
      animate: cam.animate,
    });
  }, [select]);

  const resetNorth = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    map.resetNorth(cameraMotionOptions(450));
  }, []);

  const toggleTilt = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    setSiteChooser(null);
    const nextPitch = nextTogglePitch(map.getPitch());
    map.easeTo({
      pitch: nextPitch,
      ...cameraMotionOptions(450),
    });
    setLiveStatus(
      nextPitch > OVERVIEW_PITCH
        ? "Tilted map to 3D perspective"
        : "Reset map to overhead view",
    );
  }, []);

  const focusSite = useCallback((entry: CatalogueEntry, options?: { resetZoom?: boolean }) => {
    const map = mapRef.current?.getMap();
    if (!map || !entry.coordinates) return;
    const cam = siteFocusCamera(
      entry.coordinates,
      map.getZoom(),
      window.innerWidth,
      window.innerHeight,
      {
        resetZoom: options?.resetZoom,
        nearbyCoordinates: filteredSiteGroupsRef.current.map((group) => group.coordinates),
      },
    );
    // Centered monument showcase replaces the old side drawer, so frame the site dead-center.
    const centeredCam = { ...cam, offset: [0, 0] as [number, number] };
    if (!centeredCam.animate) {
      map.easeTo(centeredCam);
    } else {
      map.flyTo(centeredCam);
    }
  }, []);

  const openRandomSite = useCallback(() => {
    if (!randomDeckRef.current) randomDeckRef.current = new RandomSiteDeck(filteredSiteGroups);
    const nextId = randomDeckRef.current.nextEntryId(selectedGroupIdRef.current || null);
    if (!nextId || nextId === selectedRef.current?.id) return;
    const entry = sitesById.get(nextId);
    setCreditsOpen(false);
    setFiltersOpen(false);
    setSiteChooser(null);
    nextFocusResetZoom.current = true;
    keepControlFocusRef.current = true;
    if (entry) setLiveStatus(`Opened random site: ${entry.name}`);
    select(nextId);
  }, [filteredSiteGroups, select, sitesById]);

  const stepEntry = useCallback(
    (delta: -1 | 1) => {
      if (navSites.length === 0) return;
      const current = selectedRef.current;
      const currentIndex = current ? (navSiteIndexById.get(current.id) ?? 0) : 0;
      const nextIndex = (currentIndex + delta + navSites.length) % navSites.length;
      const nextEntry = navSites[nextIndex];
      if (nextEntry) select(nextEntry.id);
    },
    [navSiteIndexById, navSites, select],
  );

  const onPrevEntry = useCallback(() => stepEntry(-1), [stepEntry]);
  const onNextEntry = useCallback(() => stepEntry(1), [stepEntry]);

  const measureViewportLayout = useCallback((map: MapLibreMap): {
    viewport: ViewportSize;
    safeInsets: SafeInsets;
    chooserInsets: SafeInsets;
    occludedRects: Rect[];
  } => {
    const container = map.getContainer();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const desktop = isDesktopWidth(width);
    const panelOpen = selectedRef.current !== null;

    const rootRect = rootRef.current?.getBoundingClientRect();
    let sheetHeightPx = 0;
    if (!desktop && panelOpen) {
      const sheetEl = rootRef.current?.querySelector<HTMLElement>(
        'section[aria-label="Site details"][data-open="true"]',
      );
      const measuredSheetHeight = sheetEl?.getBoundingClientRect().height;
      sheetHeightPx = resolveSheetHeightPx(sheetHeightCssRef.current, height, measuredSheetHeight);
    }

    const headerEl = document.querySelector("header");
    const headerBottomPx =
      rootRect && headerEl ? Math.max(0, headerEl.getBoundingClientRect().bottom - rootRect.top) : 0;

    const safeInsets: SafeInsets = desktop
      ? {
          top: 16,
          right: 84,
          bottom: 74,
          left: 16,
        }
      : {
          top: 12,
          right: 12,
          bottom: panelOpen ? Math.min(height - 64, sheetHeightPx + 12) : 12,
          left: 12,
        };

    const chooserInsets = chooserSafeInsets({
      viewport: { width, height },
      desktop,
      panelOpen,
      sheetHeightPx,
      headerBottomPx,
    });

    const occludedRects: Rect[] = [];
    if (rootRect) {
      const addElRect = (el: Element | null, pad = 6) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        occludedRects.push({
          left: r.left - rootRect.left - pad,
          right: r.right - rootRect.left + pad,
          top: r.top - rootRect.top - pad,
          bottom: r.bottom - rootRect.top + pad,
        });
      };
      addElRect(headerEl, 6);
      addElRect(filterWrapRef.current, 6);
      addElRect(bottomBarRef.current, 6);
      addElRect(rootRef.current?.getElementsByClassName(styles.column)[0] ?? null, 6);
      addElRect(rootRef.current?.getElementsByClassName(styles.compass)[0] ?? null, 6);
    }

    return { viewport: { width, height }, safeInsets, chooserInsets, occludedRects };
  }, []);

  // Push live filtered scene points & active selection into the attached 3D scene.
  useEffect(() => {
    sceneRef.current?.update(scenePoints, selectedSceneGroupId);
  }, [scenePoints, selectedSceneGroupId]);

  // Clear `?site=` if a previously open site was deleted in a live update.
  useEffect(() => {
    if (siteId && !sitesById.has(siteId)) {
      const url = new URL(window.location.href);
      url.searchParams.delete("site");
      window.history.replaceState(null, "", url);
    }
  }, [siteId, sitesById]);

  useEffect(() => {
    if (selected?.coordinates) {
      const resetZoom = nextFocusResetZoom.current;
      nextFocusResetZoom.current = false;
      focusSite(selected, { resetZoom });
    }
  }, [selected, focusSite]);

  const syncZoom = useCallback((zoom: number) => {
    const root = rootRef.current;
    if (!root) return;
    root.style.setProperty("--zoom", zoom.toFixed(2));
    root.style.setProperty("--imagery", "1");
    root.dataset.imagery = "active";
  }, []);

  const applySatelliteTuning = useCallback(
    (map: MapLibreMap) => {
      if (map.getLayer(HILLSHADE_DETAIL_LAYER)) {
        map.setPaintProperty(
          HILLSHADE_DETAIL_LAYER,
          "hillshade-exaggeration",
          detailHillshadeExaggerationExpression(),
        );
      }
      syncZoom(map.getZoom());
    },
    [syncZoom],
  );

  const syncScale = useCallback((latitude: number, zoom: number) => {
    if (scaleLabelRef.current) scaleLabelRef.current.textContent = scaleLabel(latitude, zoom);
  }, []);

  const syncCameraReadouts = useCallback(
    (map: MapLibreMap) => {
      const zoom = map.getZoom();
      syncZoom(zoom);
      syncScale(map.getCenter().lat, zoom);
      rootRef.current?.style.setProperty("--bearing", `${-map.getBearing()}deg`);
      setIsTilted(isTiltedPitch(map.getPitch()));
    },
    [syncZoom, syncScale],
  );

  const constrainLiveCamera = useCallback(
    (
      map: MapLibreMap,
      center: readonly [number, number],
      zoom: number,
      pitch: number,
      bearing: number,
    ) => {
      const canvas = map.getCanvas();
      return constrainCameraToBounds({
        center,
        zoom,
        pitch,
        bearing,
        width: canvas.clientWidth,
        height: canvas.clientHeight,
        fov: map.getVerticalFieldOfView(),
        bounds: ATLAS_BOUNDS,
        maxZoom: MAX_ZOOM,
      });
    },
    [],
  );

  const installCameraBounds = useCallback(
    (map: MapLibreMap) => {
      if (constrainedMapRef.current === map) return;
      constrainedMapRef.current = map;
      map.setTransformCameraUpdate((next) => {
        const constrained = constrainLiveCamera(
          map,
          [next.center.lng, next.center.lat],
          next.zoom,
          next.pitch,
          next.bearing,
        );
        if (!constrained.changed) return {};
        const update: { center?: LngLat; zoom?: number } = {};
        if (
          constrained.center[0] !== next.center.lng ||
          constrained.center[1] !== next.center.lat
        ) {
          const LngLatCtor = next.center.constructor as new (lng: number, lat: number) => LngLat;
          update.center = new LngLatCtor(constrained.center[0], constrained.center[1]);
        }
        if (constrained.zoom !== next.zoom) {
          update.zoom = constrained.zoom;
        }
        return update;
      });
    },
    [constrainLiveCamera],
  );

  const enforceCameraBounds = useCallback(
    (map: MapLibreMap) => {
      if (enforcingBoundsRef.current) return;
      const center = map.getCenter();
      const constrained = constrainLiveCamera(
        map,
        [center.lng, center.lat],
        map.getZoom(),
        map.getPitch(),
        map.getBearing(),
      );
      if (!constrained.changed) return;
      enforcingBoundsRef.current = true;
      try {
        map.jumpTo({ center: constrained.center, zoom: constrained.zoom });
      } finally {
        enforcingBoundsRef.current = false;
      }
      syncCameraReadouts(map);
    },
    [constrainLiveCamera, syncCameraReadouts],
  );

  // Measures wrapped site labels via a single hidden offscreen probe styled identically to rendered markers.
  const measureSiteLabel = useCallback<LabelMeasurer>((label, isSelected) => {
    const cacheKey = `${isSelected ? "1" : "0"}:${label}`;
    const cached = labelSizeCacheRef.current.get(cacheKey);
    if (cached) return cached;

    const probe = labelMeasureRef.current;
    if (probe) {
      if (isSelected) {
        probe.dataset.selected = "true";
      } else {
        delete probe.dataset.selected;
      }
      probe.textContent = label;
      const rect = probe.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const size: LabelSize = {
          width: Math.ceil(rect.width),
          height: Math.ceil(rect.height),
        };
        labelSizeCacheRef.current.set(cacheKey, size);
        return size;
      }
    }

    return estimateSiteLabelSize(label, isSelected);
  }, []);

  const measureCity = useCallback((text: string): LabelSize => {
    const key = `city:${text}`;
    const cached = labelSizeCacheRef.current.get(key);
    if (cached) return cached;
    const probe = cityMeasureRef.current;
    if (!probe) return estimateSiteLabelSize(text, false);
    // Measure at the historical name's full weight to reserve a small
    // margin around the lighter, smaller modern name.
    probe.textContent = text;
    const { width, height } = probe.getBoundingClientRect();
    const size = { width, height };
    labelSizeCacheRef.current.set(key, size);
    return size;
  }, []);

  const syncSiteLabels = useCallback(
    () => {
      const map = mapRef.current?.getMap();
      if (!map) return;

      const zoom = map.getZoom();
      const pitch = map.getPitch();
      const selGroupId = selectedGroupIdRef.current;
      const hoveredId = hoveredGroupIdRef.current;
      const groups = filteredSiteGroupsRef.current;
      const motifCounts = motifCountByGroupIdRef.current;
      const { viewport, safeInsets, occludedRects } = measureViewportLayout(map);

      const projected: ProjectedSite[] = [];
      for (const group of groups) {
        const pt = map.project(group.coordinates);
        projected.push({
          id: group.id,
          label: group.label,
          coordinates: group.coordinates,
          x: pt.x,
          y: pt.y,
          entryCount: group.entryIds.length,
          isUnesco: group.isUnesco,
          motifCount: motifCounts.get(group.id) ?? 1,
        });
      }

      const next = layoutSiteLabels({
        sites: projected,
        zoom,
        pitch,
        selectedGroupId: selGroupId,
        hoveredGroupId: hoveredId,
        viewport,
        safeInsets,
        occludedRects,
        measureLabel: measureSiteLabel,
      });

      setVisibleSiteLabels((prev) => {
        if (
          prev.length === next.length &&
          prev.every(
            (item, i) =>
              item.id === next[i].id &&
              item.isSelected === next[i].isSelected &&
              item.isHovered === next[i].isHovered &&
              item.offsetX === next[i].offsetX &&
              item.offsetY === next[i].offsetY &&
              item.label === next[i].label &&
              item.coordinates[0] === next[i].coordinates[0] &&
              item.coordinates[1] === next[i].coordinates[1],
          )
        ) {
          return prev;
        }
        return next;
      });

      const { rivers: nextRivers, cities: nextCities } = layoutLandmarks({
        measureCity,
        map,
        zoom,
        pitch,
        bearing: map.getBearing(),
        sites: projected,
        selectedGroupId: selGroupId,
        placedSiteLabels: next,
        viewport,
        safeInsets,
        occludedRects,
      });

      setCityLabels((prev) =>
        prev.length === nextCities.length && prev.every((item, i) => {
          const next = nextCities[i];
          return item.city === next.city && item.text === next.text &&
            item.dx === next.dx && item.dy === next.dy;
        }) ? prev : nextCities,
      );
      setVisibleRiverLabels((prev) => {
        if (
          prev.length === nextRivers.length &&
          prev.every(
            (item, i) =>
              item.name === nextRivers[i].name &&
              item.rotate === nextRivers[i].rotate &&
              item.coordinates[0] === nextRivers[i].coordinates[0] &&
              item.coordinates[1] === nextRivers[i].coordinates[1] &&
              item.offset[0] === nextRivers[i].offset[0] &&
              item.offset[1] === nextRivers[i].offset[1],
          )
        ) {
          return prev;
        }
        return nextRivers;
      });
    },
    [measureCity, measureSiteLabel, measureViewportLayout],
  );

  // Invalidate cached label sizes once web fonts finish loading so Spectral metrics govern collisions.
  useEffect(() => {
    const fontSet = document.fonts;
    if (!fontSet) return;
    let active = true;
    const handleFontsReady = () => {
      if (!active) return;
      labelSizeCacheRef.current.clear();
      syncSiteLabels();
    };
    void fontSet.ready.then(handleFontsReady);
    fontSet.addEventListener?.("loadingdone", handleFontsReady);
    return () => {
      active = false;
      fontSet.removeEventListener?.("loadingdone", handleFontsReady);
    };
  }, [syncSiteLabels]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => syncSiteLabels());
    return () => window.cancelAnimationFrame(raf);
  }, [filteredSiteGroups, filtersOpen, selectedSceneGroupId, syncSiteLabels]);

  const handleSheetMetricsChange = useCallback(
    ({ heightCss, dragging, coversControls }: SheetMetrics) => {
      sheetHeightCssRef.current = heightCss;
      const root = rootRef.current;
      if (root) {
        if (heightCss) root.style.setProperty("--sheet-live-height", heightCss);
        else root.style.removeProperty("--sheet-live-height");
        root.dataset.sheetDragging = String(dragging);
      }
      setSheetExpanded(coversControls);
      if (dragging || coversControls) {
        setSiteChooser(null);
      }
      if (coversControls) {
        setCreditsOpen(false);
        setFiltersOpen(false);
      }
      if (!dragging) {
        window.requestAnimationFrame(() => syncSiteLabels());
      }
    },
    [syncSiteLabels],
  );

  const lastPanelOffset = useRef(panelOffset(window.innerWidth, window.innerHeight));
  const onMapResize = useCallback(() => {
    labelSizeCacheRef.current.clear();
    setSiteChooser(null);
    const map = mapRef.current?.getMap();
    if (map) {
      enforceCameraBounds(map);
    }
    const offset = panelOffset(window.innerWidth, window.innerHeight);
    if (offset[0] !== lastPanelOffset.current[0] || offset[1] !== lastPanelOffset.current[1]) {
      lastPanelOffset.current = offset;
      if (selectedRef.current?.coordinates) focusSite(selectedRef.current);
    }
    syncSiteLabels();
  }, [enforceCameraBounds, focusSite, syncSiteLabels]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (siteChooserRef.current !== null) {
        setSiteChooser(null);
        return;
      }
      setHoverPreview(null);
      if (creditsOpenRef.current) {
        setCreditsOpen(false);
        return;
      }
      if (filtersOpenRef.current) {
        setFiltersOpen(false);
        filterTriggerRef.current?.focus();
        return;
      }
      select(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [select]);

  useEffect(() => {
    if (!filtersOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (filterWrapRef.current?.contains(target)) return;
      // Map clicks are handled by onMapClick so hadOverlay avoids deselecting an open site.
      if (mapRef.current?.getMap()?.getContainer().contains(target)) return;
      setFiltersOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [filtersOpen]);

  const revealIfLandReady = useCallback(
    (map: MapLibreMap) => {
      if (revealedMapRef.current === map) return;
      if (!map.getSource(STARTUP_SOURCE) || !map.isSourceLoaded(STARTUP_SOURCE)) {
        return;
      }
      // Mark revealed before attaching the scene so any synchronous styledata/sourcedata events
      // emitted while registering the custom scene layer cannot re-enter revealIfLandReady.
      revealedMapRef.current = map;
      setMapReady(true);
      if (map.getSource(SATELLITE_SOURCE) && map.isSourceLoaded(SATELLITE_SOURCE)) {
        setSatelliteReady(true);
      }
      ensureScene(map);
      installCameraBounds(map);
      applySatelliteTuning(map);
      syncCameraReadouts(map);
      syncSiteLabels();
      if (selectedRef.current?.coordinates) {
        focusSite(selectedRef.current);
      } else if (pendingIntroGlideRef.current) {
        pendingIntroGlideRef.current = false;
        const cam = overviewResetCamera(window.innerWidth);
        map.fitBounds(cam.bounds, {
          padding: cam.padding,
          pitch: OVERVIEW_PITCH,
          bearing: OVERVIEW_BEARING,
          duration: cam.animate ? 2300 : 0,
          animate: cam.animate,
        });
      }
    },
    [
      applySatelliteTuning,
      ensureScene,
      focusSite,
      installCameraBounds,
      syncCameraReadouts,
      syncSiteLabels,
    ],
  );

  const onMapLoad = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    ensureScene(map);
    installCameraBounds(map);
    applySatelliteTuning(map);
    syncCameraReadouts(map);
    revealIfLandReady(map);
    map.resize();
    enforceCameraBounds(map);
  }, [
    applySatelliteTuning,
    enforceCameraBounds,
    ensureScene,
    installCameraBounds,
    revealIfLandReady,
    syncCameraReadouts,
  ]);

  const onStyleData = useCallback(
    (event: MapStyleDataEvent) => {
      if (revealedMapRef.current === event.target) return;
      revealIfLandReady(event.target);
    },
    [revealIfLandReady],
  );

  // Never let slow/offline satellite tiles stall the cloud reveal indefinitely.
  useEffect(() => {
    if (!mapReady || satelliteReady) return;
    const timer = window.setTimeout(() => setSatelliteReady(true), 950);
    return () => window.clearTimeout(timer);
  }, [mapReady, satelliteReady]);

  const onSourceData = useCallback(
    (event: MapSourceDataEvent) => {
      if (event.sourceId === SATELLITE_SOURCE && event.isSourceLoaded) {
        setSatelliteReady(true);
        event.target.triggerRepaint();
      }
      if (
        revealedMapRef.current === event.target ||
        event.sourceId !== STARTUP_SOURCE ||
        !event.isSourceLoaded
      ) {
        return;
      }
      revealIfLandReady(event.target);
    },
    [revealIfLandReady],
  );

  const onMoveStart = useCallback(() => {
    if (siteChooserRef.current !== null) setSiteChooser(null);
    setHoverPreview(null);
    syncCanvasTooltip(null);
    if (hoveredGroupIdRef.current !== null) {
      hoveredGroupIdRef.current = null;
      syncSiteLabels();
    }
  }, [syncCanvasTooltip, syncSiteLabels]);

  const onMove = useCallback(
    (event: ViewStateChangeEvent) => {
      syncCameraReadouts(event.target);
      if (hoveredGroupIdRef.current !== null) {
        hoveredGroupIdRef.current = null;
      }
    },
    [syncCameraReadouts],
  );

  const onMoveEnd = useCallback(() => {
    syncSiteLabels();
  }, [syncSiteLabels]);

  const onMouseMove = useCallback(
    (event: MapLayerMouseEvent) => {
      if (selectedRef.current !== null || siteChooserRef.current !== null) {
        setHoverPreview(null);
        return;
      }

      const hitIds = sceneRef.current?.hits(event.point.x, event.point.y) ?? [];
      const hits = uniqueHitGroups(hitIds, filteredGroupByIdRef.current);
      setCursor(hits.length > 0 ? "pointer" : "");

      const nextHovered = hits.length === 1 ? hits[0].id : null;
      if (nextHovered !== hoveredGroupIdRef.current) {
        hoveredGroupIdRef.current = nextHovered;
        syncSiteLabels();
      }

      let nextTooltip: string | null = null;
      if (hits.length === 1) {
        const group = hits[0];
        const primaryEntry = sitesById.get(group.entryIds[0]);
        if (primaryEntry) {
          const map = event.target;
          const container = map.getContainer();
          const vw = container.clientWidth || window.innerWidth;
          const pt = map.project(group.coordinates);
          const zoomedIn = map.getZoom() >= SITE_OPEN_MIN_ZOOM;
          const photoSrc =
            primaryEntry.image?.src ??
            group.entryIds.map((id) => sitesById.get(id)?.image?.src).find(Boolean) ??
            null;
          const clampedX = Math.max(
            HOVER_CARD_MARGIN + HOVER_CARD_WIDTH / 2,
            Math.min(vw - HOVER_CARD_MARGIN - HOVER_CARD_WIDTH / 2, pt.x),
          );
          const placeBelow = pt.y < 252;
          setHoverPreview((prev) =>
            prev &&
            prev.group.id === group.id &&
            prev.zoomedIn === zoomedIn &&
            Math.abs(prev.x - clampedX) < 1 &&
            Math.abs(prev.y - pt.y) < 1
              ? prev
              : {
                  group,
                  entry: primaryEntry,
                  photoSrc,
                  x: clampedX,
                  y: pt.y,
                  zoomedIn,
                  placeBelow,
                },
          );
        }
      } else {
        setHoverPreview(null);
        if (hits.length > 1) {
          const map = event.target;
          const container = map.getContainer();
          const resolution = resolveMapClick(hits, map.getZoom(), MAX_ZOOM, {
            width: container.clientWidth || window.innerWidth,
            height: container.clientHeight || window.innerHeight,
          });
          nextTooltip =
            resolution.action === "choose"
              ? `${hits.length} nearby sites · Choose a site`
              : `${hits.length} nearby sites · Zoom in to separate these sites`;
        }
      }
      syncCanvasTooltip(nextTooltip);
    },
    [sitesById, syncCanvasTooltip, syncSiteLabels],
  );

  const onMouseLeave = useCallback(() => {
    setCursor("");
    setHoverPreview(null);
    syncCanvasTooltip(null);
    if (hoveredGroupIdRef.current !== null) {
      hoveredGroupIdRef.current = null;
      syncSiteLabels();
    }
  }, [syncCanvasTooltip, syncSiteLabels]);

  const onMapClick = useCallback(
    (event: MapLayerMouseEvent) => {
      setHoverPreview(null);
      const hadOverlay =
        creditsOpenRef.current ||
        filtersOpenRef.current ||
        siteChooserRef.current !== null;
      if (creditsOpenRef.current) setCreditsOpen(false);
      if (filtersOpenRef.current) setFiltersOpen(false);
      if (siteChooserRef.current !== null) setSiteChooser(null);
      syncCanvasTooltip(null);

      const map = mapRef.current?.getMap();
      if (!map) return;

      const hitIds = sceneRef.current?.hits(event.point.x, event.point.y) ?? [];
      const hits = uniqueHitGroups(hitIds, filteredGroupByIdRef.current);
      const { viewport, chooserInsets } = measureViewportLayout(map);
      const resolution = resolveMapClick(hits, map.getZoom(), MAX_ZOOM, viewport);

      if (resolution.action === "open") {
        const group = resolution.group;
        const primaryEntryId = group.entryIds[0];
        if (!primaryEntryId) return;
        const primaryEntry = sitesById.get(primaryEntryId);
        // When zoomed out, clicking a monument glides down into its 3D diorama first;
        // clicking once zoomed in opens the centered monument showcase.
        if (map.getZoom() < SITE_OPEN_MIN_ZOOM && primaryEntry?.coordinates) {
          focusSite(primaryEntry, { resetZoom: true });
          setLiveStatus(`Zoomed to ${group.label}. Click again to open monument details.`);
          return;
        }
        if (selectedGroupIdRef.current === group.id) {
          if (group.entryIds.length === 1) {
            select(null);
          } else if (selectedRef.current) {
            focusSite(selectedRef.current);
          }
        } else {
          select(primaryEntryId);
        }
        return;
      }

      if (resolution.action === "zoom") {
        map.easeTo({
          center: resolution.center,
          zoom: resolution.zoom,
          pitch: SITE_FOCUS_PITCH,
          ...(selectedRef.current
            ? { offset: panelOffset(window.innerWidth, window.innerHeight) }
            : {}),
          ...cameraMotionOptions(550),
        });
        setLiveStatus("Zoomed closer to nearby sites");
        return;
      }

      if (resolution.action === "choose") {
        setSiteChooser({
          candidates: resolution.candidates,
          anchor: { x: event.point.x, y: event.point.y },
          viewport,
          safeInsets: chooserInsets,
        });
        setLiveStatus(`${resolution.candidates.length} nearby sites — choose one`);
        return;
      }

      if (hadOverlay) return;
      select(null);
    },
    [focusSite, measureViewportLayout, select, sitesById, syncCanvasTooltip],
  );

  const handleChooserSelect = useCallback(
    (group: SiteGroup) => {
      setSiteChooser(null);
      const primaryEntryId = group.entryIds[0];
      if (primaryEntryId) select(primaryEntryId);
    },
    [select],
  );

  const waterbodyLabels = useMemo(
    () =>
      WATERBODY_LABELS.map((body) => (
        <Marker
          key={body.name}
          longitude={body.coordinates[0]}
          latitude={body.coordinates[1]}
          anchor="center"
          style={{ pointerEvents: "none" }}
        >
          <span className={styles.waterbodyLabel} aria-hidden="true">
            {body.name}
          </span>
        </Marker>
      )),
    [],
  );

  const handleIntroPartStart = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) {
      pendingIntroGlideRef.current = true;
      return;
    }
    if (selectedRef.current) return;
    pendingIntroGlideRef.current = false;
    const cam = overviewResetCamera(window.innerWidth);
    map.fitBounds(cam.bounds, {
      padding: cam.padding,
      pitch: OVERVIEW_PITCH,
      bearing: OVERVIEW_BEARING,
      duration: cam.animate ? 2300 : 0,
      animate: cam.animate,
    });
  }, []);

  const handleMusicPlayingChange = useCallback((isPlaying: boolean) => {
    sfxEnabledRef.current = isPlaying;
  }, []);

  if (failure) return <MapFailure reason={failure} />;

  return (
    <div
      ref={rootRef}
      className={styles.root}
      data-imagery="active"
      data-panel-open={selected !== null}
      data-sheet-expanded={selected !== null && sheetExpanded}
      style={{ "--controls-width": `${SCALE_WIDTH_PX}px`, "--imagery": "1" } as React.CSSProperties}
    >
      <div className={styles.mapStage} inert={selected !== null}>
        <Map
          key={mapInstance.key}
          ref={mapRef}
          mapLib={MAP_LIB}
          mapStyle={MAP_STYLE}
          transformRequest={transformTerrainRequest}
          canvasContextAttributes={CANVAS_CONTEXT_ATTRIBUTES}
          initialViewState={initialViewState}
          maxBounds={ATLAS_BOUNDS}
          renderWorldCopies={false}
          maxZoom={MAX_ZOOM}
          maxPitch={MAX_PITCH}
          maxTileCacheSize={256}
          cursor={cursor}
          dragRotate
          touchZoomRotate
          touchPitch
          attributionControl={false}
          onLoad={onMapLoad}
          onStyleData={onStyleData}
          onRemove={destroyScene}
          onMoveStart={onMoveStart}
          onMove={onMove}
          onMoveEnd={onMoveEnd}
          onIdle={onMoveEnd}
          onResize={onMapResize}
          onSourceData={onSourceData}
          onError={onMapError}
          onMouseMove={onMouseMove}
          onMouseLeave={onMouseLeave}
          onClick={onMapClick}
          style={{ width: "100%", height: "100%" }}
        >
          {waterbodyLabels}
          {visibleRiverLabels.map((river) => (
            <Marker
              key={river.name}
              longitude={river.coordinates[0]}
              latitude={river.coordinates[1]}
              anchor="center"
              offset={river.offset}
              style={{ pointerEvents: "none" }}
            >
              <span
                className={styles.riverLabel}
                data-tier={river.tier}
                aria-hidden="true"
                style={
                  {
                    "--min-zoom": river.minZoom,
                    "--river-rotate": `${river.rotate}deg`,
                  } as React.CSSProperties
                }
              >
                {river.name}
              </span>
            </Marker>
          ))}
          {cities.map((city) => {
            const label = cityLabels.find((item) => item.city === city);
            return (
              <Marker
                key={city.name}
                longitude={city.coordinates[0]}
                latitude={city.coordinates[1]}
                anchor="center"
                style={{ pointerEvents: "none" }}
              >
                <span className={styles.cityPoint} aria-hidden="true">
                  {label && (
                    <span className={styles.cityLabel} style={{ left: label.dx, top: label.dy }}>
                      {city.name}
                      {label.text !== city.name && <small> ({city.modern})</small>}
                    </span>
                  )}
                </span>
              </Marker>
            );
          })}
          {visibleSiteLabels.map((item) => (
            <Marker
              key={item.id}
              longitude={item.coordinates[0]}
              latitude={item.coordinates[1]}
              anchor="top"
              offset={[item.offsetX, item.offsetY]}
              style={{ pointerEvents: "none" }}
            >
              <span
                className={styles.siteLabel}
                data-selected={item.isSelected || undefined}
                style={item.isHovered ? { opacity: 1 } : undefined}
                aria-hidden="true"
              >
                {item.label}
              </span>
            </Marker>
          ))}
        </Map>
        <div className={styles.paperGrain} aria-hidden="true" />
      </div>

      {/* Collapsible site-family and period filter drawer anchored beneath the title cartouche */}
      <nav
        ref={filterWrapRef}
        className={styles.filterStripWrap}
        aria-label="Filter sites"
        inert={selected !== null}
      >
        <ExploreSites
          open={filtersOpen}
          onOpenChange={handleFiltersOpenChange}
          triggerRef={filterTriggerRef}
          selected={selectedFamilies}
          onToggle={toggleFamilyFilter}
          period={periodFilter}
          onPeriodToggle={togglePeriodFilter}
          total={sites.length}
          count={filteredSites.length}
          onReset={clearFilters}
        />
      </nav>

      <MapControls
        onZoomIn={() => mapRef.current?.zoomIn(cameraMotionOptions(300))}
        onZoomOut={() => mapRef.current?.zoomOut(cameraMotionOptions(300))}
        onReset={showWholeRegion}
        scaleLabelRef={scaleLabelRef}
      />

      <Compass onReset={resetNorth} />

      <div
        ref={bottomBarRef}
        className={styles.bottomBar}
        inert={selected !== null}
      >
        <button
          type="button"
          className={styles.randomButton}
          disabled={filteredSiteGroups.length === 0}
          onClick={openRandomSite}
          aria-label="Visit a random site"
          data-tooltip="Visit a random site"
        >
          <svg
            className={styles.randomDice}
            viewBox="0 0 20 20"
            width="18"
            height="18"
            aria-hidden="true"
          >
            <rect
              x="2.25"
              y="2.25"
              width="15.5"
              height="15.5"
              rx="2.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <circle cx="6.25" cy="6.25" r="1.25" fill="currentColor" />
            <circle cx="13.75" cy="6.25" r="1.25" fill="currentColor" />
            <circle cx="10" cy="10" r="1.25" fill="currentColor" />
            <circle cx="6.25" cy="13.75" r="1.25" fill="currentColor" />
            <circle cx="13.75" cy="13.75" r="1.25" fill="currentColor" />
          </svg>
        </button>

        <button
          type="button"
          className={styles.creditsButton}
          aria-pressed={isTilted}
          aria-label={isTilted ? "Reset map to overhead view" : "Tilt map to 3D view"}
          data-tooltip={isTilted ? "Reset to overhead view" : "Tilt to 3D view"}
          onClick={toggleTilt}
          style={
            isTilted
              ? {
                  borderColor: "var(--geru)",
                  color: "var(--geru)",
                  background: "color-mix(in srgb, var(--geru) 8%, var(--paper))",
                }
              : undefined
          }
        >
          {isTilted ? (
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="4.5" y="4.5" width="15" height="15" rx="1.5" />
              <path d="M12 4.5v3M12 16.5v3M4.5 12h3M16.5 12h3" />
              <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5.5 11.5L2.5 18.5h19l-3-7h-13Z" />
              <path d="M12 4.5l3.2 4.5H8.8L12 4.5Z" />
              <path d="M12 9v5.5" />
            </svg>
          )}
        </button>

        <AmbientMusic
          ready={introDone}
          ducked={selected !== null}
          onPlayingChange={handleMusicPlayingChange}
        />

        <Credits
          open={creditsOpen}
          onOpenChange={(open) => {
            if (open) {
              setSiteChooser(null);
              setFiltersOpen(false);
            }
            setCreditsOpen(open);
          }}
        />
      </div>

      <p className={styles.srOnly} role="status" aria-live="polite">
        {liveStatus}
      </p>

      <div className={styles.siteLabelMeasure} aria-hidden="true">
        <span ref={cityMeasureRef} className={styles.cityLabel} />
        <span ref={labelMeasureRef} className={styles.siteLabel} />
      </div>

      {/* Rich stationary photo preview card when hovering an unambiguous monument on desktop. */}
      {hoverPreview && selected === null && siteChooser === null ? (
        <div
          className={styles.hoverCard}
          data-placement={hoverPreview.placeBelow ? "below" : "above"}
          data-zoomed={hoverPreview.zoomedIn || undefined}
          style={{
            left: `${Math.round(hoverPreview.x)}px`,
            top: `${Math.round(hoverPreview.y)}px`,
          }}
          aria-hidden="true"
        >
          <div className={styles.hoverCardMedia}>
            {hoverPreview.photoSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={hoverPreview.photoSrc}
                alt=""
                className={styles.hoverCardImg}
              />
            ) : (
              <div className={styles.hoverCardFallback}>
                <MotifCanvas motif={resolveMotif(hoverPreview.entry)} size={64} />
              </div>
            )}
            {hoverPreview.group.entryIds.length > 1 ? (
              <span className={styles.hoverCardCount}>
                {hoverPreview.group.entryIds.length} monuments
              </span>
            ) : null}
          </div>
          <div className={styles.hoverCardBody}>
            <p className={styles.hoverCardTitle}>{hoverPreview.group.label}</p>
            <p className={styles.hoverCardDating}>{hoverPreview.entry.dating}</p>
            <p className={styles.hoverCardAction}>
              {hoverPreview.zoomedIn ? "Click to view photos" : "Click to zoom in"}
              <svg viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">
                <path
                  d="M3 7h8M7.5 3.5 11 7l-3.5 3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </p>
          </div>
        </div>
      ) : null}

      <PlacePanel
        entry={selected}
        siblings={siblings}
        groupLabel={groupLabel}
        currentIndex={selectedIndex}
        totalSites={navSites.length}
        sectionsById={sectionsById}
        sourcesByCode={sourcesByCode}
        groupTabLabels={groupTabLabels}
        preserveFocusRef={keepControlFocusRef}
        onSelectEntry={select}
        onPrevEntry={onPrevEntry}
        onNextEntry={onNextEntry}
        onSheetMetricsChange={handleSheetMetricsChange}
        onClose={() => select(null)}
      />

      {/* Rendered after PlacePanel so the max-zoom chooser always stacks above an open mobile sheet. */}
      {siteChooser ? (
        <SiteChooser
          candidates={siteChooser.candidates}
          sitesById={sitesById}
          anchor={siteChooser.anchor}
          viewport={siteChooser.viewport}
          safeInsets={siteChooser.safeInsets}
          onSelect={handleChooserSelect}
          onClose={() => setSiteChooser(null)}
        />
      ) : null}

      {!introDone ? (
        <CloudIntro
          mapReady={mapReady && satelliteReady}
          skip={skipIntro}
          onPartStart={handleIntroPartStart}
          onComplete={() => setIntroDone(true)}
        />
      ) : null}
    </div>
  );
}
