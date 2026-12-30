"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import Image from "next/image";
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
import {
  attachScene,
  type ScenePoint,
  type TemporalState,
} from "@/lib/atlas-scene";
import {
  ZOOM_3D_SWITCH,
  ZOOM_CLUSTER_MAX,
  clusterPoints2D,
  parseClusterId,
  symbolSizeForZoom,
} from "@/lib/atlas-scene-layout";
import {
  deriveCatalogue,
  type CatalogueDocument,
  type CatalogueEntry,
  type SiteGroup,
} from "@/lib/catalogue";
import {
  ATLAS_BOUNDS,
  cameraMotionOptions,
  constrainCameraToBounds,
  isDesktopWidth,
  isTiltedPitch,
  MAX_PITCH,
  MAX_ZOOM,
  nextTogglePitch,
  OPENING_PITCH,
  OVERVIEW_BEARING,
  OVERVIEW_PITCH,
  overviewBounds,
  overviewFitPadding,
  overviewResetCamera,
  panelOffset,
  prefersReducedMotion,
  SITE_FOCUS_PITCH,
  siteFocusCamera,
} from "@/lib/camera";
import {
  chooserSafeInsets,
  estimateModelFootprint,
  estimateSiteLabelSize,
  layoutSiteLabels,
  rectsOverlap,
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
  EMPIRE_EDGE_BLUR_LAYER,
  EMPIRE_EDGE_DASH_LAYER,
  EMPIRE_FILL_LAYER,
  EMPIRE_MORPH_SOURCE,
  INDIA_STATES_OUTLINE_LAYER,
  INDIA_STATE_HIGHLIGHT_FILL_LAYER,
  INDIA_STATE_HIGHLIGHT_LINE_LAYER,
  RELIEF_DEM_SOURCE,
  RIVERS_SOURCE,
  SATELLITE_CONTRAST,
  SATELLITE_FAR_LAYER,
  SATELLITE_FAR_SOURCE,
  SATELLITE_LAYER,
  SATELLITE_SATURATION,
  SATELLITE_SOURCE,
  STARTUP_SOURCE,
  buildMapStyle,
  buildSkySpec,
} from "@/lib/map-style";
import {
  MOTIF_FAMILIES,
  entryIsInscription,
  entryIsMonument,
  familiesForEntry,
  familyForEntry,
  matchesSiteFilters,
  periodBucketForEntry,
  type MotifFamily,
  type PeriodBucket,
  type PeriodFilter,
} from "@/lib/motif-families";
import {
  INDIA_STATE_BOUNDS,
  buildStateFilterOptions,
  isModernIndianState,
} from "@/lib/indian-states";
import { groupMotifs, isGreatSiteGroup, resolveMotif } from "@/lib/motifs";
import { filterGroupsForReign, RandomSiteDeck } from "@/lib/random-site";
import { SCALE_WIDTH_PX, scaleMetrics } from "@/lib/scale";
import { evaluateSiteForReign, parseSiteDate, type SiteDateInfo } from "@/lib/site-dates";
import { formatMapSiteLabel } from "@/lib/site-labels";
import { transformTerrainRequest } from "@/lib/terrain-detail";
import { TERRAIN_EXAGGERATION, terrainExaggerationForZoom } from "@/lib/terrain";
import { buildTerrainSpec, TERRAIN_MESH_OFF_ZOOM, TERRAIN_MESH_ON_ZOOM } from "@/lib/terrain-style";
import { webglAvailable } from "@/lib/webgl";
import { cities, REGIONAL_CITY_MIN_ZOOM, type City } from "@/data/cities";
import { ANCIENT_REGIONS, RANGE_NAMES } from "@/data/regions";
import { NEIGHBOUR_LABELS_BY_ID, REIGNS, REIGNS_BY_ID, type ReignId } from "@/data/reigns";
import {
  classifyCityDotVisibility,
  layoutCityLabels,
  type CityDotState,
  type CityLabel,
  type CityLabelSiteObstacle,
} from "@/lib/city-labels";
import {
  hasGuideBypassParam,
  hasSeenAtlasGuide,
  markAtlasGuideSeen,
  shouldAutoOpenAtlasGuide,
  type AtlasGuideMode,
} from "@/lib/atlas-guide";
import { playMonumentChimeSfx } from "@/lib/intro-sfx";
import { noteSiteOpened } from "@/lib/reader-lists";
import {
  alignRing,
  blendRings,
  easeInOutCubic,
  resampleRing,
  shrinkRing,
  type Ring,
} from "@/lib/ring-morph";
import {
  PEAK_REIGN_ID,
  resetAtlasViewMode,
  selectReignStop,
  setPoliticalOverlayLayer,
  setTimelineDrawerExpanded,
  togglePeakPoliticalView,
  toggleReignPlayback,
  type AtlasViewModeState,
} from "@/lib/atlas-view-mode";
import MapLayers, {
  ALL_SITES_LAYERS,
  LayersControl,
  isPoliticalView,
  type LayerId,
  type LayerState,
} from "./MapLayers";
import NowPlaying from "./NowPlaying";
import AtlasGuide from "./AtlasGuide";
import Compass from "./Compass";
import Credits from "./Credits";
import ExploreSites from "./ExploreSites";
import Genealogy from "./Genealogy";
import MapControls from "./MapControls";
import MapFailure, { type MapFailureReason } from "./MapFailure";
import { MotifCanvas } from "./MotifCanvas";
import PlacePanel, { type SheetMetrics } from "./PlacePanel";
import ReaderLists from "./ReaderLists";
import ReignTimeline from "./ReignTimeline";
import SiteChooser from "./SiteChooser";
import SiteSearch from "./SiteSearch";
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
/** Minimum map zoom before clicking a monument opens its showcase directly (aligned with 3D miniature switch). */
const SITE_OPEN_MIN_ZOOM = ZOOM_3D_SWITCH;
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
      { coordinates: [82.9, 25.68], rotate: -6, offset: [0, -10] },
      { coordinates: [80.2, 26.62], rotate: 22, offset: [6, -9] },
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
  {
    name: "Betwa",
    minZoom: 5.3,
    tier: "principal",
    anchors: [
      { coordinates: [78.265, 24.584], rotate: -52, offset: [-8, -6] },
      { coordinates: [78.858, 25.536], rotate: -38, offset: [-7, -7] },
      { coordinates: [77.711, 23.333], rotate: -48, offset: [8, 6] },
    ],
  },
  {
    name: "Son",
    minZoom: 5.3,
    tier: "principal",
    anchors: [
      { coordinates: [82.911, 24.611], rotate: -18, offset: [0, 9] },
      { coordinates: [84.446, 25.097], rotate: -26, offset: [6, 8] },
      { coordinates: [81.328, 24.195], rotate: -34, offset: [8, 6] },
    ],
  },
  {
    name: "Ken",
    minZoom: 5.5,
    tier: "principal",
    anchors: [
      { coordinates: [80.01, 24.71], rotate: -68, offset: [10, 0] },
      { coordinates: [80.26, 25.19], rotate: -62, offset: [10, 0] },
      { coordinates: [80.02, 24.21], rotate: -64, offset: [-10, 0] },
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

function layoutRivers(params: {
  map: MapLibreMap;
  zoom: number;
  bearing: number;
  safeBounds: Rect;
  obstacles: readonly Rect[];
  tiers?: readonly ("primary" | "principal")[];
}): { rivers: PlacedRiverLabel[]; boxes: Rect[] } {
  const { map, zoom, bearing, safeBounds, tiers } = params;
  const obstacles: Rect[] = [...params.obstacles];
  const rivers: PlacedRiverLabel[] = [];
  const boxes: Rect[] = [];

  for (const river of RIVER_LABELS) {
    if (tiers && !tiers.includes(river.tier)) continue;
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
      const padded: Rect = {
        left: aabb.left - 4,
        right: aabb.right + 4,
        top: aabb.top - 4,
        bottom: aabb.bottom + 4,
      };
      obstacles.push(padded);
      boxes.push(padded);
      break;
    }
  }

  return { rivers, boxes };
}

type PlacedRegionLabel = {
  name: string;
  coordinates: [number, number];
  rotate: number;
  minZoom: number;
  maxZoom: number;
};

function layoutRegions(params: {
  map: MapLibreMap;
  zoom: number;
  bearing: number;
  safeBounds: Rect;
  obstacles: readonly Rect[];
}): { regions: PlacedRegionLabel[]; boxes: Rect[] } {
  const { map, zoom, bearing, safeBounds } = params;
  const obstacles: Rect[] = [...params.obstacles];
  const regions: PlacedRegionLabel[] = [];
  const boxes: Rect[] = [];

  for (const region of ANCIENT_REGIONS) {
    if (zoom < region.minZoom - 0.1 || zoom >= region.maxZoom) continue;
    // Approximate wide-tracked uppercase region label footprint in CSS px.
    const hw = (region.name.length * 10.4 + 8) / 2;
    const hh = 10;
    const anchors = region.anchors && region.anchors.length > 0 ? region.anchors : [region.coordinates];

    for (const anchor of anchors) {
      const pt = map.project(anchor);
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;

      const theta = ((region.rotate - bearing) * Math.PI) / 180;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const aabbHalfW = Math.abs(cos) * hw + Math.abs(sin) * hh;
      const aabbHalfH = Math.abs(sin) * hw + Math.abs(cos) * hh;
      const aabb: Rect = {
        left: pt.x - aabbHalfW,
        right: pt.x + aabbHalfW,
        top: pt.y - aabbHalfH,
        bottom: pt.y + aabbHalfH,
      };

      if (
        aabb.left < safeBounds.left ||
        aabb.right > safeBounds.right ||
        aabb.top < safeBounds.top ||
        aabb.bottom > safeBounds.bottom
      ) {
        continue;
      }

      if (obstacles.some((rect) => orientedBoxOverlapsRect(pt.x, pt.y, hw, hh, cos, sin, aabb, rect))) {
        continue;
      }

      regions.push({
        name: region.name,
        coordinates: [anchor[0], anchor[1]],
        rotate: region.rotate,
        minZoom: region.minZoom,
        maxZoom: region.maxZoom,
      });
      const padded: Rect = {
        left: aabb.left - 4,
        right: aabb.right + 4,
        top: aabb.top - 4,
        bottom: aabb.bottom + 4,
      };
      obstacles.push(padded);
      boxes.push(padded);
      break;
    }
  }

  return { regions, boxes };
}

const WATERBODY_LABELS: readonly { name: string; coordinates: [number, number] }[] = [
  { name: "Arabian Sea", coordinates: [69.3, 14.0] },
  { name: "Bay of Bengal", coordinates: [88.4, 15.0] },
];

/** How long the map may take to start before it is declared failed; slow connections need several seconds. */
const LOAD_TIMEOUT_MS = 30_000;
const AUTO_OPEN_GUIDE = true;

/** "5 temples · 3 caves · 2 inscriptions" for the sites inside a cluster seal. */
function clusterTypeSummary(
  groups: readonly SiteGroup[],
  sitesById: ReadonlyMap<string, CatalogueEntry>,
): string {
  const counts: Partial<Record<MotifFamily, number>> = {};
  for (const group of groups) {
    for (const id of group.entryIds) {
      const entry = sitesById.get(id);
      if (!entry) continue;
      const family = familyForEntry(entry);
      counts[family] = (counts[family] ?? 0) + 1;
    }
  }
  return MOTIF_FAMILIES.filter((family) => counts[family.id])
    .map((family) => {
      const count = counts[family.id] ?? 0;
      const word = count === 1 ? family.singularLabel : family.label;
      return `${count} ${word.toLowerCase()}`;
    })
    .join(" · ");
}
const REIGN_PLAY_ORDER: readonly ReignId[] = REIGNS.map((reign) => reign.id).filter((id) => id !== "all");
function politicalCaptionTitle(reignId: ReignId): string {
  if (reignId === PEAK_REIGN_ID) return "The Gupta empire at its height";
  if (reignId === "chandragupta-i") return "The Gupta kingdom under Chandragupta I";
  if (reignId === "later-imperial") return "The empire of the later Guptas";
  if (reignId === "post-imperial") return "After the empire";
  return `The Gupta empire under ${REIGNS_BY_ID.get(reignId)?.label ?? ""}`;
}

/** West, south, east, north: the frame for the political maps (Gandhara to Kamarupa, Kashmir to Lanka). */
const POLITICAL_BOUNDS: [number, number, number, number] = [66.5, 5.5, 96.5, 36.5];
const REIGN_PLAY_STEP_MS = 3800;
/** How long the extent takes to slide from one reign's outline to the next. */
const EMPIRE_MORPH_MS = 1900;
const EMPIRE_MORPH_POINTS = 128;

// Built once: a new style object would make the map re-diff its whole style.
const MAP_STYLE = buildMapStyle();
/**
 * Very dense screens (most phones) would otherwise draw three times as many pixels per frame for
 * little visible gain: every name on the map is ordinary text drawn above the canvas.
 */
const MAP_PIXEL_RATIO =
  typeof window === "undefined"
    ? 1
    : Math.min(window.devicePixelRatio || 1, isDesktopWidth(window.innerWidth) ? 2 : 1.6);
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

type HoverPlacement = "above" | "below" | "left" | "right";

type HoverPreviewState =
  | {
      kind: "site";
      group: SiteGroup;
      entry: CatalogueEntry;
      photoSrc: string | null;
      x: number;
      y: number;
      zoomedIn: boolean;
      placement: HoverPlacement;
      datedLabel?: string;
      mixedDating?: boolean;
    }
  | {
      kind: "cluster";
      clusterId: string;
      groups: readonly SiteGroup[];
      x: number;
      y: number;
      placement: HoverPlacement;
    };

type PlacedEmpireLabel = {
  coordinates: [number, number];
  offsetX: number;
  offsetY: number;
  dateRange: string;
  compact: boolean;
};

type PlacedNeighbourLabel = {
  id: string;
  name: string;
  coordinates: [number, number];
};

type FocusedArrivalState = {
  group: SiteGroup;
  entry: CatalogueEntry;
};

type CityCardPlacement = {
  anchor: "bottom" | "top" | "bottom-left" | "bottom-right" | "top-left" | "top-right";
  offset: [number, number];
};

const DEFAULT_CITY_CARD_PLACEMENT: CityCardPlacement = {
  anchor: "bottom",
  offset: [0, -16],
};

function computeCityCardPlacement(map: MapLibreMap, city: City): CityCardPlacement {
  const pt = map.project(city.coordinates);
  const canvas = map.getCanvas();
  const width = canvas.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1200);
  const headerBottom = isDesktopWidth(width) ? 84 : 66;
  const CARD_HEIGHT_ESTIMATE = 232;
  const CARD_HALF_WIDTH = 166;
  const placeBelow = pt.y < headerBottom + CARD_HEIGHT_ESTIMATE;
  const nearLeft = pt.x < CARD_HALF_WIDTH;
  const nearRight = pt.x > width - CARD_HALF_WIDTH;
  const vertical = placeBelow ? "top" : "bottom";
  const horizontal = nearLeft ? "-left" : nearRight ? "-right" : "";
  const anchor = `${vertical}${horizontal}` as CityCardPlacement["anchor"];
  const offsetX = nearLeft ? -12 : nearRight ? 12 : 0;
  const offsetY = placeBelow ? 16 : -16;
  return { anchor, offset: [offsetX, offsetY] };
}

const HOVER_CARD_WIDTH = 252;
const HOVER_CARD_HEIGHT_SITE = 248;
const HOVER_CARD_HEIGHT_CLUSTER = 165;
const HOVER_CARD_MARGIN = 14;

/** Candidate geographic anchors per Gupta reign extent so labels avoid clusters, cities, and mobile edges. */
const EMPIRE_LABEL_CANDIDATES: Readonly<Record<string, readonly [number, number][]>> = {
  "gupta-chandragupta-i": [
    [84.6, 26.8],
    [83.8, 25.0],
    [85.2, 24.4],
  ],
  "gupta-samudragupta": [
    [79.6, 28.0],
    [81.8, 26.8],
    [83.6, 24.6],
    [78.6, 26.4],
  ],
  "gupta-chandragupta-ii": [
    [75.4, 26.2],
    [79.8, 27.4],
    [76.4, 25.5],
    [82.6, 26.4],
    [74.8, 24.5],
  ],
  "gupta-kumaragupta-i": [
    [75.6, 26.2],
    [79.8, 27.4],
    [76.6, 25.6],
    [82.8, 26.4],
  ],
  "gupta-skandagupta": [
    [75.4, 26.2],
    [79.8, 27.4],
    [76.4, 25.5],
    [82.6, 26.4],
  ],
  "gupta-later-imperial": [
    [85.0, 26.8],
    [86.6, 24.4],
    [83.8, 25.2],
  ],
};

/** Candidate anchors per neighbouring kingdom keeping clear of river & city lettering. */
const NEIGHBOUR_LABEL_CANDIDATES: Readonly<Record<string, readonly [number, number][]>> = {
  "western-gangas": [
    [77.1, 12.6],
    [76.6, 11.9],
    [77.3, 13.0],
  ],
  "shakas-gujarat": [
    [71.1, 23.5],
    [70.4, 23.5],
    [72.0, 23.5],
  ],
  "sarva-bhattaraka": [
    [70.9, 21.75],
    [70.5, 21.5],
    [71.3, 22.0],
  ],
  "later-kushans": [
    [72.3, 33.4],
    [71.8, 33.1],
    [72.9, 32.8],
  ],
  malavas: [
    [75.2, 26.1],
    [75.0, 25.6],
    [75.5, 26.5],
  ],
  kalabhras: [
    [78.5, 9.8],
    [78.6, 10.3],
    [78.3, 9.2],
  ],
  cheras: [
    [76.35, 10.15],
    [76.4, 10.7],
    [76.6, 9.4],
  ],
  pandyas: [
    [78.35, 9.5],
    [78.4, 10.1],
    [78.0, 9.0],
  ],
  "dakshina-kosala": [
    [82.4, 21.15],
    [82.6, 20.8],
    [82.1, 21.5],
  ],
  kalachuris: [
    [75.8, 21.8],
    [76.3, 21.5],
    [75.2, 22.3],
  ],
  "nezak-huns": [
    [70.8, 33.9],
    [70.2, 34.1],
    [71.4, 33.5],
  ],
  kashmir: [
    [75.0, 34.0],
    [74.6, 33.6],
    [75.4, 34.2],
  ],
  salankayanas: [
    [81.2, 16.5],
    [82.2, 16.2],
    [80.6, 17.0],
  ],
  vishnukundins: [
    [80.9, 16.6],
    [82.0, 16.2],
    [80.2, 17.1],
  ],
  kalinga: [
    [84.3, 18.6],
    [85.0, 18.1],
    [83.8, 19.2],
  ],
  samatata: [
    [91.9, 22.8],
    [92.4, 22.3],
    [91.6, 23.3],
  ],
  anuradhapura: [
    [80.7, 7.8],
    [81.6, 7.4],
    [80.7, 8.6],
  ],
  traikutakas: [
    [73.0, 19.6],
    [72.4, 19.1],
    [73.4, 20.2],
  ],
  vakatakas: [
    [78.0, 19.6],
    [77.2, 20.1],
    [78.6, 20.4],
  ],
  "western-kshatrapas": [
    [71.2, 22.1],
    [71.4, 23.3],
    [72.2, 21.7],
  ],
  kamarupa: [
    [92.7, 25.7],
    [93.6, 27.1],
    [91.4, 25.8],
  ],
  licchavis: [
    [85.8, 28.4],
    [84.6, 28.3],
    [86.5, 27.9],
  ],
  aulikaras: [
    [74.3, 24.4],
    [75.2, 24.5],
    [74.4, 23.5],
  ],
  yaudheyas: [
    [75.8, 29.7],
    [75.4, 30.4],
    [76.2, 29.0],
  ],
  nagas: [
    [78.0, 24.9],
    [77.6, 25.8],
    [78.6, 23.8],
  ],
};

function rectOverlapArea(a: Rect, b: Rect): number {
  const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  if (ox <= 0) return 0;
  const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  if (oy <= 0) return 0;
  return ox * oy;
}

type AtlasMapProps = {
  catalogue: CatalogueDocument;
  versionHash: string;
  /** True once the opening screen has begun to open onto the map. */
  openingRevealed?: boolean;
  /** Called when the map is drawn and ready to be shown. */
  onMapDrawn?: () => void;
};

export default function AtlasMap({
  catalogue,
  versionHash,
  openingRevealed = false,
  onMapDrawn,
}: AtlasMapProps) {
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
  const [selectedState, setSelectedState] = useState<string>("all");
  const selectedStateRef = useRef<string>("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeReignId, setActiveReignId] = useState<ReignId>("all");

  // Map layers. Territory outlines stay off until the reader asks for them.
  const [layers, setLayers] = useState<LayerState>(ALL_SITES_LAYERS);
  const layersRef = useRef<LayerState>(ALL_SITES_LAYERS);
  const [cityCard, setCityCard] = useState<City | null>(null);
  const cityCardRef = useRef<City | null>(null);
  const cityCardElRef = useRef<HTMLDivElement>(null);
  const [cityCardPlacement, setCityCardPlacement] = useState<CityCardPlacement>(
    DEFAULT_CITY_CARD_PLACEMENT,
  );
  const [timelinePlaying, setTimelinePlaying] = useState(false);
  const [empireRingsReady, setEmpireRingsReady] = useState(false);
  const timelinePlayingRef = useRef(false);
  const timelineExpandedRef = useRef(false);
  const politicalView = isPoliticalView(layers);
  const hasActiveFilters =
    selectedFamilies.length > 0 ||
    periodFilter !== "all" ||
    selectedState !== "all" ||
    !layers.monuments ||
    !layers.inscriptions;
  const activeReign = useMemo(
    () => REIGNS_BY_ID.get(activeReignId) ?? REIGNS[0],
    [activeReignId],
  );

  const siteDateById = useMemo(() => {
    const map = new globalThis.Map<string, SiteDateInfo>();
    for (const entry of sites) {
      map.set(entry.id, parseSiteDate(entry));
    }
    return map;
  }, [sites]);

  const greatSiteGroupIds = useMemo(
    () => new Set(siteGroups.filter((group) => isGreatSiteGroup(group)).map((group) => group.id)),
    [siteGroups],
  );

  const familyCounts = useMemo<Readonly<Record<MotifFamily, number>>>(() => {
    const counts: Record<MotifFamily, number> = {
      temples: 0,
      caves: 0,
      stupas: 0,
      monasteries: 0,
      pillars: 0,
      inscriptions: 0,
      remains: 0,
    };
    for (const entry of sites) {
      if (!matchesSiteFilters(entry, [], periodFilter, selectedState)) continue;
      for (const fam of familiesForEntry(entry)) {
        counts[fam] += 1;
      }
    }
    return counts;
  }, [periodFilter, selectedState, sites]);

  const stateOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const entry of sites) {
      if (!entry.state) continue;
      if (!matchesSiteFilters(entry, selectedFamilies, periodFilter, "all")) continue;
      counts[entry.state] = (counts[entry.state] ?? 0) + 1;
    }
    // Keep the currently selected state visible in the selector even if another filter yields 0 matches.
    if (selectedState !== "all" && !(selectedState in counts)) {
      counts[selectedState] = 0;
    }
    return buildStateFilterOptions(counts);
  }, [periodFilter, selectedFamilies, selectedState, sites]);

  const periodCounts = useMemo<Readonly<Record<PeriodBucket, number>>>(() => {
    const counts: Record<PeriodBucket, number> = {
      gupta: 0,
      regional: 0,
      later: 0,
    };
    for (const entry of sites) {
      if (!matchesSiteFilters(entry, selectedFamilies, "all", selectedState)) continue;
      counts[periodBucketForEntry(entry)] += 1;
    }
    return counts;
  }, [selectedFamilies, selectedState, sites]);

  const filteredSites = useMemo(() => {
    if (!hasActiveFilters) return sites;
    return sites.filter((entry) => {
      const visibleByLayer =
        (layers.inscriptions && entryIsInscription(entry)) ||
        (layers.monuments && entryIsMonument(entry));
      if (!visibleByLayer) return false;
      return matchesSiteFilters(entry, selectedFamilies, periodFilter, selectedState);
    });
  }, [
    hasActiveFilters,
    layers.inscriptions,
    layers.monuments,
    periodFilter,
    selectedFamilies,
    selectedState,
    sites,
  ]);

  const filteredSiteIdSet = useMemo(
    () => new Set(filteredSites.map((s) => s.id)),
    [filteredSites],
  );

  const countedSites = useMemo(
    () =>
      selectedFamilies.length > 0 || periodFilter !== "all" || selectedState !== "all"
        ? sites.filter((entry) =>
            matchesSiteFilters(entry, selectedFamilies, periodFilter, selectedState),
          )
        : sites,
    [periodFilter, selectedFamilies, selectedState, sites],
  );

  const siteDatesList = useMemo(
    () =>
      countedSites.map((entry) => ({
        id: entry.id,
        info: siteDateById.get(entry.id) ?? parseSiteDate(entry),
      })),
    [countedSites, siteDateById],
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
      const buckets = matchingEntries.map((item) => periodBucketForEntry(item));
      const periodBucket: PeriodBucket = buckets.includes("gupta")
        ? "gupta"
        : buckets.includes("regional")
          ? "regional"
          : "later";
      groups.push({
        ...group,
        entryIds: matchingIds,
        label: matchingEntries.length > 1 ? group.label : first.name,
        category: keepGroupCategory ? group.category : first.category,
        isNonGupta: matchingEntries.every((item) => Boolean(item.factCheck.commissionLabel)),
        periodBucket,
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

  // Filter site groups first, then resolve distinct architectural motifs, temporal reign state,
  // and the specific entry that owns an active reign's dated inscription (e.g. Udayagiri Cave 6 #022).
  const { scenePoints, primaryEntryIdByGroupId, exactBadgeByGroupId, mixedDatingGroupIds } =
    useMemo(() => {
      const points: ScenePoint[] = [];
      const primaryMap = new globalThis.Map<string, string>();
      const badgeMap = new globalThis.Map<string, string>();
      const mixedSet = new Set<string>();

      for (const group of filteredSiteGroups) {
        let temporalState: TemporalState | undefined;
        let exactYearLabel: string | undefined;
        let primaryEntryId = group.entryIds[0];

        if (activeReignId !== "all") {
          let firstExactId: string | null = null;
          let firstRangeId: string | null = null;
          let exactCountInGroup = 0;
          let rangeCountInGroup = 0;

          for (const entryId of group.entryIds) {
            const info = siteDateById.get(entryId);
            if (!info) continue;
            const status = evaluateSiteForReign(info, activeReign.startYear, activeReign.endYear);
            if (status === "exact") {
              exactCountInGroup += 1;
              if (!firstExactId) {
                firstExactId = entryId;
                exactYearLabel = info.shortLabel;
                badgeMap.set(group.id, info.eraIntervalLabel ?? info.shortLabel);
              }
            } else if (status === "range") {
              rangeCountInGroup += 1;
              if (!firstRangeId) firstRangeId = entryId;
            }
          }

          if (exactCountInGroup > 0 && rangeCountInGroup > 0) {
            mixedSet.add(group.id);
          }

          temporalState =
            exactCountInGroup > 0 ? "exact" : rangeCountInGroup > 0 ? "range" : "outside";
          primaryEntryId = firstExactId ?? firstRangeId ?? group.entryIds[0];
        }

        if (primaryEntryId) primaryMap.set(group.id, primaryEntryId);
        points.push({
          id: group.id,
          coordinates: group.coordinates,
          motifs: groupMotifs(group, sitesById),
          isNonGupta: group.isNonGupta,
          periodBucket: group.periodBucket,
          isGreatSite: greatSiteGroupIds.has(group.id),
          isApproximate: group.isApproximate,
          temporalState,
          exactYearLabel,
        });
      }

      return {
        scenePoints: points,
        primaryEntryIdByGroupId: primaryMap,
        exactBadgeByGroupId: badgeMap,
        mixedDatingGroupIds: mixedSet,
      };
    }, [activeReign, activeReignId, filteredSiteGroups, greatSiteGroupIds, siteDateById, sitesById]);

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
  const [menuOpen, setMenuOpen] = useState(false);
  const [listsOpen, setListsOpen] = useState(false);
  const [genealogyOpen, setGenealogyOpen] = useState(false);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [timelineExpanded, setTimelineExpanded] = useState(false);
  const nowPlayingInitRef = useRef(false);
  const bottomLeftDockRef = useRef<HTMLDivElement>(null);

  // Default Tunes before war card to expanded on desktop, minimised on narrow mobile viewports.
  useEffect(() => {
    if (nowPlayingInitRef.current) return;
    nowPlayingInitRef.current = true;
    setNowPlayingOpen(isDesktopWidth(window.innerWidth));
  }, []);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [guideMode, setGuideMode] = useState<AtlasGuideMode | null>(null);
  const [guideStep, setGuideStep] = useState(0);
  const guideModeRef = useRef<AtlasGuideMode | null>(guideMode);
  const guideButtonRef = useRef<HTMLButtonElement>(null);
  const guideAutoCheckedRef = useRef(false);
  const [initialHasSite] = useState(() => Boolean(siteId));
  const [mapReady, setMapReady] = useState(false);
  const [, setLandLoaded] = useState(false);
  const [, setRiversLoaded] = useState(false);
  const [, setReliefLoaded] = useState(false);
  const [satelliteReady, setSatelliteReady] = useState(false);
  // Show the opening screen on every full load / hard reload; only direct `?site=` links skip straight to the map.
  const [skipIntro] = useState(() => Boolean(siteId));
  const [introDone, setIntroDone] = useState(skipIntro);
  const [focusedArrival, setFocusedArrival] = useState<FocusedArrivalState | null>(null);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
  const searchNoticeTimerRef = useRef<number | null>(null);
  const openerElRef = useRef<HTMLElement | null>(null);
  const pendingIntroGlideRef = useRef<"animate" | "instant" | false>(false);
  const sfxEnabledRef = useRef(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  if (!selected && sheetExpanded) {
    setSheetExpanded(false);
  }
  const [isTilted, setIsTilted] = useState(() => isTiltedPitch(OPENING_PITCH));
  const [cursor, setCursor] = useState<string>("");
  const [liveStatus, setLiveStatus] = useState<string>("");
  const [visibleSiteLabels, setVisibleSiteLabels] = useState<readonly PlacedSiteLabel[]>([]);
  const [cityLabels, setCityLabels] = useState<CityLabel[]>([]);
  const [cityDotStates, setCityDotStates] = useState<Record<string, CityDotState>>({});
  const cityMeasureRef = useRef<HTMLSpanElement>(null);
  const [visibleRegionLabels, setVisibleRegionLabels] = useState<readonly PlacedRegionLabel[]>([]);
  const [visibleRiverLabels, setVisibleRiverLabels] = useState<readonly PlacedRiverLabel[]>([]);
  const [placedEmpireLabel, setPlacedEmpireLabel] = useState<PlacedEmpireLabel | null>(null);
  const [placedNeighbourLabels, setPlacedNeighbourLabels] = useState<readonly PlacedNeighbourLabel[]>([]);
  const [currentZoom, setCurrentZoom] = useState<number>(4);
  const [isZoomedPastOverview, setIsZoomedPastOverview] = useState(false);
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
  const scaleBarRef = useRef<SVGSVGElement>(null);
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
  const listsOpenRef = useRef(listsOpen);
  const filtersOpenRef = useRef(filtersOpen);
  const siteChooserRef = useRef<ChooserState | null>(siteChooser);
  const filteredSiteGroupsRef = useRef<readonly SiteGroup[]>(filteredSiteGroups);
  const filteredGroupByIdRef = useRef(filteredGroupById);
  const scenePointsRef = useRef<ScenePoint[]>(scenePoints);
  const primaryEntryIdByGroupIdRef = useRef(primaryEntryIdByGroupId);
  const exactBadgeByGroupIdRef = useRef(exactBadgeByGroupId);
  const mixedDatingGroupIdsRef = useRef(mixedDatingGroupIds);
  const motifCountByGroupIdRef = useRef(motifCountByGroupId);
  const greatSiteGroupIdsRef = useRef(greatSiteGroupIds);
  const activeReignIdRef = useRef<ReignId>(activeReignId);
  const versionHashRef = useRef(versionHash);

  useEffect(() => {
    selectedRef.current = selected;
    selectedGroupIdRef.current = selectedSceneGroupId;
  }, [selected, selectedSceneGroupId]);
  useEffect(() => {
    creditsOpenRef.current = creditsOpen;
  }, [creditsOpen]);
  useEffect(() => {
    listsOpenRef.current = listsOpen;
  }, [listsOpen]);
  useEffect(() => {
    filtersOpenRef.current = filtersOpen;
  }, [filtersOpen]);
  useEffect(() => {
    siteChooserRef.current = siteChooser;
  }, [siteChooser]);
  useEffect(() => {
    cityCardRef.current = cityCard;
    if (!cityCard) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    setCityCardPlacement(computeCityCardPlacement(map, cityCard));
  }, [cityCard]);
  useEffect(() => {
    filteredSiteGroupsRef.current = filteredSiteGroups;
    filteredGroupByIdRef.current = filteredGroupById;
    scenePointsRef.current = scenePoints;
    primaryEntryIdByGroupIdRef.current = primaryEntryIdByGroupId;
    exactBadgeByGroupIdRef.current = exactBadgeByGroupId;
    mixedDatingGroupIdsRef.current = mixedDatingGroupIds;
    motifCountByGroupIdRef.current = motifCountByGroupId;
    greatSiteGroupIdsRef.current = greatSiteGroupIds;
  }, [
    exactBadgeByGroupId,
    filteredSiteGroups,
    filteredGroupById,
    greatSiteGroupIds,
    mixedDatingGroupIds,
    motifCountByGroupId,
    primaryEntryIdByGroupId,
    scenePoints,
  ]);
  useEffect(() => {
    activeReignIdRef.current = activeReignId;
  }, [activeReignId]);
  useEffect(() => {
    versionHashRef.current = versionHash;
  }, [versionHash]);
  const reignEligibleGroups = useMemo(() => {
    if (activeReignId === "all") return filteredSiteGroups;
    const reign = REIGNS_BY_ID.get(activeReignId);
    if (!reign) return filteredSiteGroups;
    return filterGroupsForReign(filteredSiteGroups, (id) => {
      const info = siteDateById.get(id);
      return info
        ? evaluateSiteForReign(info, reign.startYear, reign.endYear) !== "outside"
        : true;
    });
  }, [activeReignId, filteredSiteGroups, siteDateById]);

  useEffect(() => {
    randomDeckRef.current = new RandomSiteDeck(reignEligibleGroups);
  }, [reignEligibleGroups]);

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
            bounds: overviewBounds(typeof window !== "undefined" ? window.innerWidth : 1280),
            fitBoundsOptions: {
              padding: overviewFitPadding(typeof window !== "undefined" ? window.innerWidth : 1280),
            },
            pitch: OPENING_PITCH,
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

  const flashSearchNotice = useCallback((message: string) => {
    setSearchNotice(message);
    if (searchNoticeTimerRef.current !== null) {
      window.clearTimeout(searchNoticeTimerRef.current);
    }
    searchNoticeTimerRef.current = window.setTimeout(() => {
      setSearchNotice(null);
      searchNoticeTimerRef.current = null;
    }, 4200);
  }, []);

  useEffect(() => {
    return () => {
      if (searchNoticeTimerRef.current !== null) {
        window.clearTimeout(searchNoticeTimerRef.current);
      }
    };
  }, []);

  const select = useCallback((id: string | null) => {
    setSiteChooser(null);
    setFocusedArrival(null);
    const wasOpen = selectedRef.current !== null;
    if (!id) {
      setSheetExpanded(false);
      sheetHeightCssRef.current = null;
    } else {
      setFiltersOpen(false);
      if (!wasOpen) {
        const activeEl = document.activeElement;
        openerElRef.current =
          activeEl instanceof HTMLElement && activeEl !== document.body ? activeEl : null;
      }
      if (sfxEnabledRef.current) {
        void playMonumentChimeSfx();
      }
    }
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("site", id);
    else url.searchParams.delete("site");
    // Push history entry when opening from the map so Browser Back returns cleanly to the map;
    // replace when stepping prev/next or closing via UI.
    if (id && !wasOpen) {
      window.history.pushState({ atlasSite: id }, "", url);
    } else {
      window.history.replaceState(null, "", url);
    }
  }, []);

  /** Reconcile open selection & pending arrival bar when filters change so panel, bar, and scene stay unified. */
  const reconcileSelectionWithFilters = useCallback(
    (nextFamilies: readonly MotifFamily[], nextPeriod: PeriodFilter, nextState: string) => {
      setSiteChooser(null);
      setFocusedArrival((prev) => {
        if (!prev) return null;
        if (matchesSiteFilters(prev.entry, nextFamilies, nextPeriod, nextState)) return prev;
        const fullGroup = groupByEntryId.get(prev.entry.id);
        const replacement = fullGroup?.entryIds
          .map((id) => sitesById.get(id))
          .find((entry): entry is CatalogueEntry =>
            Boolean(entry && matchesSiteFilters(entry, nextFamilies, nextPeriod, nextState)),
          );
        return replacement ? { ...prev, entry: replacement } : null;
      });
      const current = selectedRef.current;
      if (!current) return;
      if (matchesSiteFilters(current, nextFamilies, nextPeriod, nextState)) return;
      const fullGroup = groupByEntryId.get(current.id);
      if (fullGroup) {
        const replacement = fullGroup.entryIds
          .map((id) => sitesById.get(id))
          .find((entry): entry is CatalogueEntry =>
            Boolean(entry && matchesSiteFilters(entry, nextFamilies, nextPeriod, nextState)),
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
      reconcileSelectionWithFilters(nextFamilies, periodFilter, selectedState);
      // Choosing a site type means the reader wants to see sites: leave the clean political view,
      // stop any reign animation, and put the monuments back on the map.
      setTimelinePlaying(false);
      const current = layersRef.current;
      if (!current.monuments || !current.inscriptions) setLayers(ALL_SITES_LAYERS);
    },
    [periodFilter, reconcileSelectionWithFilters, selectedFamilies, selectedState],
  );

  const togglePeriodFilter = useCallback(
    (period: PeriodBucket) => {
      const nextPeriod: PeriodFilter = periodFilter === period ? "all" : period;
      setPeriodFilter(nextPeriod);
      reconcileSelectionWithFilters(selectedFamilies, nextPeriod, selectedState);
    },
    [periodFilter, reconcileSelectionWithFilters, selectedFamilies, selectedState],
  );

  const handleSelectState = useCallback(
    (nextState: string) => {
      selectedStateRef.current = nextState;
      setSelectedState(nextState);
      reconcileSelectionWithFilters(selectedFamilies, periodFilter, nextState);
      setTimelinePlaying(false);
      const current = layersRef.current;
      if (!current.monuments || !current.inscriptions) {
        setLayers({ ...ALL_SITES_LAYERS, modernStates: current.modernStates });
      }
      const map = mapRef.current?.getMap();
      if (!map) return;
      if (nextState !== "all") {
        const bounds = INDIA_STATE_BOUNDS[nextState];
        if (bounds) {
          const padding = overviewFitPadding(map.getCanvas().clientWidth);
          map.fitBounds(
            [
              [bounds[0], bounds[1]],
              [bounds[2], bounds[3]],
            ],
            {
              padding,
              maxZoom: 8.4,
              pitch: 0,
              bearing: 0,
              ...cameraMotionOptions(850),
            },
          );
        } else {
          // Non-Indian country (Bangladesh, Nepal, Pakistan): fit to matching sites.
          const matching = sites.filter((s) => s.state === nextState && s.coordinates);
          if (matching.length > 0) {
            let minLng = Infinity;
            let minLat = Infinity;
            let maxLng = -Infinity;
            let maxLat = -Infinity;
            for (const s of matching) {
              const [lng, lat] = s.coordinates!;
              if (lng < minLng) minLng = lng;
              if (lat < minLat) minLat = lat;
              if (lng > maxLng) maxLng = lng;
              if (lat > maxLat) maxLat = lat;
            }
            const pad = 1.2;
            map.fitBounds(
              [
                [minLng - pad, minLat - pad],
                [maxLng + pad, maxLat + pad],
              ],
              {
                padding: overviewFitPadding(map.getCanvas().clientWidth),
                maxZoom: 8.2,
                pitch: 0,
                bearing: 0,
                ...cameraMotionOptions(850),
              },
            );
          }
        }
        setLiveStatus(`Filtered monuments to ${nextState}`);
      } else {
        setLiveStatus("Showing monuments across all states and regions");
      }
    },
    [periodFilter, reconcileSelectionWithFilters, selectedFamilies, sites],
  );

  useEffect(() => {
    guideModeRef.current = guideMode;
  }, [guideMode]);

  const closeGuide = useCallback(() => {
    markAtlasGuideSeen();
    setGuideMode(null);
    setGuideStep(0);
  }, []);

  // Automatically present the Reader's Key overview once on first visit after the clouds part.
  useEffect(() => {
    if (!introDone || guideAutoCheckedRef.current) return;
    const timer = window.setTimeout(() => {
      guideAutoCheckedRef.current = true;
      const activeEl = document.activeElement as HTMLElement | null;
      const typingInField = Boolean(
        activeEl &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.tagName === "SELECT" ||
            activeEl.isContentEditable),
      );
      const canOpen = shouldAutoOpenAtlasGuide({
        introDone: true,
        hasInitialSite: initialHasSite,
        hasSeen: hasSeenAtlasGuide(),
        hasBypassParam: hasGuideBypassParam(window.location.search),
        hasSelectedSite: selectedRef.current !== null,
        hasActiveOverlay:
          typingInField ||
          creditsOpenRef.current ||
          filtersOpenRef.current ||
          siteChooserRef.current !== null,
      });
      // Open the guide automatically on unobstructed first visits after the opening clears.
      if (canOpen && AUTO_OPEN_GUIDE) {
        setGuideStep(0);
        setGuideMode("overview");
      }
    }, 480);
    return () => window.clearTimeout(timer);
  }, [introDone, initialHasSite]);

  const applyViewMode = useCallback((next: AtlasViewModeState) => {
    layersRef.current = next.layers;
    activeReignIdRef.current = next.activeReignId;
    timelineExpandedRef.current = next.timelineExpanded;
    timelinePlayingRef.current = next.timelinePlaying;
    setLayers(next.layers);
    setActiveReignId(next.activeReignId);
    setTimelineExpanded(next.timelineExpanded);
    setTimelinePlaying(next.timelinePlaying);
    if (next.timelineExpanded) {
      if (window.innerWidth < 1420) setNowPlayingOpen(false);
      if (!isDesktopWidth(window.innerWidth)) setLayersOpen(false);
    }
  }, []);

  const handleLayersOpenChange = useCallback((open: boolean) => {
    setLayersOpen(open);
    if (open && !isDesktopWidth(window.innerWidth)) {
      setNowPlayingOpen(false);
      setFiltersOpen(false);
      setMenuOpen(false);
      setListsOpen(false);
      if (timelineExpandedRef.current) {
        timelineExpandedRef.current = false;
        setTimelineExpanded(false);
      }
    }
  }, []);

  const handleNowPlayingOpenChange = useCallback((open: boolean) => {
    setNowPlayingOpen(open);
    if (open && window.innerWidth < 1420) {
      if (timelineExpandedRef.current) {
        timelineExpandedRef.current = false;
        setTimelineExpanded(false);
      }
    }
    if (open && !isDesktopWidth(window.innerWidth)) {
      setLayersOpen(false);
      setFiltersOpen(false);
      setMenuOpen(false);
      setListsOpen(false);
    }
  }, []);

  const readViewMode = useCallback(
    (): AtlasViewModeState => ({
      layers: layersRef.current,
      activeReignId: activeReignIdRef.current,
      timelineExpanded: timelineExpandedRef.current,
      timelinePlaying: timelinePlayingRef.current,
    }),
    [],
  );

  const handleSelectReign = useCallback(
    (id: ReignId, options?: { fromPlayback?: boolean }) => {
      setGuideMode((prev) => {
        if (prev !== null) markAtlasGuideSeen();
        return null;
      });
      setFocusedArrival(null);
      const next = selectReignStop(readViewMode(), id, options);
      applyViewMode(next);
      const reign = REIGNS_BY_ID.get(next.activeReignId);
      if (reign) {
        setLiveStatus(`Chronology set to ${reign.label} (${reign.dateRange})`);
      }
    },
    [applyViewMode, readViewMode],
  );

  const handleResetAll = useCallback(() => {
    setFocusedArrival(null);
    selectedStateRef.current = "all";
    setSelectedState("all");
    applyViewMode(resetAtlasViewMode());
    setLiveStatus("Reset to all eras and monuments");
  }, [applyViewMode]);

  const getSiteName = useCallback((id: string) => sitesById.get(id)?.name, [sitesById]);

  // The political maps are shown flat and north-up, with the whole subcontinent in view, so every
  // kingdom of the time can be read at once and the Gupta extent can be watched as it changes.
  const frameSubcontinent = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const wide = isDesktopWidth(window.innerWidth);
    map.fitBounds(POLITICAL_BOUNDS, {
      padding: wide
        ? { top: 96, bottom: 84, left: 40, right: 40 }
        : { top: 120, bottom: 150, left: 12, right: 12 },
      pitch: 0,
      bearing: 0,
      duration: prefersReducedMotion() ? 0 : 1100,
    });
  }, []);

  const togglePolitical = useCallback(() => {
    setFocusedArrival(null);
    selectedStateRef.current = "all";
    setSelectedState("all");
    const { next, shouldFrameSubcontinent } = togglePeakPoliticalView(readViewMode());
    applyViewMode(next);
    if (shouldFrameSubcontinent) {
      frameSubcontinent();
      setLiveStatus("Showing India at the peak of the Gupta Empire (375–415 CE)");
    } else {
      setLiveStatus("Returned to all monuments across all eras");
    }
  }, [applyViewMode, frameSubcontinent, readViewMode]);

  const toggleLayer = useCallback(
    (id: LayerId) => {
      const nextLayers = { ...layersRef.current, [id]: !layersRef.current[id] };
      layersRef.current = nextLayers;
      setLayers(nextLayers);
      if ((id === "boundaries" || id === "kingdoms") && nextLayers[id] && activeReignIdRef.current === "all") {
        handleSelectReign(PEAK_REIGN_ID);
      }
    },
    [handleSelectReign],
  );

  const handlePoliticalOverlayChange = useCallback(
    (overlay: Extract<LayerId, "boundaries" | "kingdoms">, show: boolean) => {
      const next = setPoliticalOverlayLayer(readViewMode(), overlay, show);
      applyViewMode(next);
    },
    [applyViewMode, readViewMode],
  );

  const toggleTimelinePlay = useCallback(() => {
    const { next, shouldFrameSubcontinent } = toggleReignPlayback(
      readViewMode(),
      REIGN_PLAY_ORDER,
    );
    applyViewMode(next);
    if (shouldFrameSubcontinent) frameSubcontinent();
  }, [applyViewMode, frameSubcontinent, readViewMode]);

  useEffect(() => {
    timelinePlayingRef.current = timelinePlaying;
  }, [timelinePlaying]);

  useEffect(() => {
    timelineExpandedRef.current = timelineExpanded;
  }, [timelineExpanded]);

  // While playing, the atlas moves to the next reign every few seconds and stops at the last one.
  useEffect(() => {
    if (!timelinePlaying) return;
    const timer = window.setInterval(() => {
      const at = REIGN_PLAY_ORDER.indexOf(activeReignIdRef.current);
      if (at === -1 || at >= REIGN_PLAY_ORDER.length - 1) {
        setTimelinePlaying(false);
        return;
      }
      handleSelectReign(REIGN_PLAY_ORDER[at + 1], { fromPlayback: true });
    }, REIGN_PLAY_STEP_MS);
    return () => window.clearInterval(timer);
  }, [handleSelectReign, timelinePlaying]);

  const clearFilters = useCallback(() => {
    setSiteChooser(null);
    setFocusedArrival(null);
    setSelectedFamilies([]);
    setPeriodFilter("all");
    selectedStateRef.current = "all";
    setSelectedState("all");
  }, []);

  const handleFiltersOpenChange = useCallback((open: boolean) => {
    if (open) {
      setGuideMode((prev) => {
        if (prev !== null) markAtlasGuideSeen();
        return null;
      });
      setCreditsOpen(false);
      setListsOpen(false);
      setSiteChooser(null);
      setMenuOpen(false);
      if (!isDesktopWidth(window.innerWidth)) {
        setNowPlayingOpen(false);
        setLayersOpen(false);
      }
    }
    setFiltersOpen(open);
  }, []);

  const showWholeRegion = useCallback(() => {
    setSiteChooser(null);
    setFocusedArrival(null);
    setCreditsOpen(false);
    setFiltersOpen(false);
    setIsZoomedPastOverview(false);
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
        : "Reset map to flat 2D view",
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
    if (reignEligibleGroups.length === 0) return;
    if (!randomDeckRef.current) {
      randomDeckRef.current = new RandomSiteDeck(reignEligibleGroups);
    }
    const nextId = randomDeckRef.current.nextEntryId(selectedGroupIdRef.current || null);
    if (!nextId || nextId === selectedRef.current?.id) return;
    const entry = sitesById.get(nextId);
    if (!layersRef.current.monuments || !layersRef.current.inscriptions) {
      const restored = { ...layersRef.current, monuments: true, inscriptions: true, cities: true };
      layersRef.current = restored;
      setLayers(restored);
      setTimelinePlaying(false);
    }
    setCreditsOpen(false);
    setFiltersOpen(false);
    setSiteChooser(null);
    nextFocusResetZoom.current = true;
    keepControlFocusRef.current = true;
    if (entry) setLiveStatus(`Opened random site: ${entry.name}`);
    select(nextId);
  }, [reignEligibleGroups, select, sitesById]);

  const handleSearchSelectSite = useCallback(
    (id: string) => {
      const entry = sitesById.get(id);
      if (!entry) return;
      const cleared: string[] = [];
      if (!matchesSiteFilters(entry, selectedFamilies, periodFilter, selectedState)) {
        setSelectedFamilies([]);
        setPeriodFilter("all");
        selectedStateRef.current = "all";
        setSelectedState("all");
        cleared.push("filters");
      }
      if (!layersRef.current.monuments || !layersRef.current.inscriptions) {
        const restored = { ...layersRef.current, monuments: true, inscriptions: true, cities: true };
        layersRef.current = restored;
        setLayers(restored);
        setTimelinePlaying(false);
        cleared.push("political map");
      }
      if (activeReignIdRef.current !== "all") {
        const info = siteDateById.get(id);
        const reign = REIGNS_BY_ID.get(activeReignIdRef.current);
        if (
          info &&
          reign &&
          evaluateSiteForReign(info, reign.startYear, reign.endYear) === "outside"
        ) {
          setActiveReignId("all");
          cleared.push("reign view");
        }
      }
      if (cleared.length > 0) {
        flashSearchNotice(`Cleared ${cleared.join(" & ")} to show ${entry.name}`);
      }
      setCreditsOpen(false);
      setFiltersOpen(false);
      setSiteChooser(null);
      nextFocusResetZoom.current = true;
      setLiveStatus(`Selected ${entry.name}`);
      select(id);
    },
    [
      flashSearchNotice,
      periodFilter,
      select,
      selectedFamilies,
      selectedState,
      siteDateById,
      sitesById,
    ],
  );

  const handleSearchSelectCity = useCallback(
    (city: City) => {
      const map = mapRef.current?.getMap();
      if (!map) return;
      if (!layersRef.current.cities) {
        const restored = { ...layersRef.current, cities: true };
        layersRef.current = restored;
        setLayers(restored);
      }
      setCreditsOpen(false);
      setFiltersOpen(false);
      setSiteChooser(null);
      select(null);
      map.flyTo({
        center: city.coordinates,
        zoom: 9.2,
        pitch: 38,
        ...cameraMotionOptions(900),
      });
      setCityCard(city);
      setLiveStatus(`Centered map on ${city.name}`);
    },
    [select],
  );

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
      addElRect(bottomLeftDockRef.current, 6);
      addElRect(
        rootRef.current?.querySelector('section[aria-label="Reign timeline"]') ?? null,
        6,
      );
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
    const value = zoom.toFixed(2);
    if (root.style.getPropertyValue("--zoom") !== value) root.style.setProperty("--zoom", value);
  }, []);

  const applyEmpireFilter = useCallback((map: MapLibreMap) => {
    const reignId = activeReignIdRef.current;
    const reign = REIGNS_BY_ID.get(reignId);
    const activeIds: string[] = [];
    if (reignId !== "all" && reign) {
      // The Gupta extent is drawn by the morphing source (see showEmpireExtent); only the
      // neighbouring kingdoms use this filter.
      if (layersRef.current.kingdoms) {
        for (const nId of reign.neighbourFeatureIds) activeIds.push(nId);
      }
    }
    const filterExpr =
      activeIds.length > 0
        ? (["in", ["get", "id"], ["literal", activeIds]] as const)
        : (["==", ["get", "id"], "__none__"] as const);
    for (const layerId of [EMPIRE_FILL_LAYER, EMPIRE_EDGE_BLUR_LAYER, EMPIRE_EDGE_DASH_LAYER]) {
      if (map.getLayer(layerId)) {
        map.setFilter(layerId, filterExpr as never);
      }
    }
  }, []);

  const applyIndianStateLayers = useCallback((map: MapLibreMap) => {
    const political = isPoliticalView(layersRef.current);
    const activeState = selectedStateRef.current;
    const activeIsIndian = !political && isModernIndianState(activeState);
    const showOutlines = layersRef.current.modernStates || activeIsIndian;
    if (map.getLayer(INDIA_STATES_OUTLINE_LAYER)) {
      map.setLayoutProperty(
        INDIA_STATES_OUTLINE_LAYER,
        "visibility",
        showOutlines ? "visible" : "none",
      );
    }
    const highlightFilter = activeIsIndian
      ? (["==", ["get", "name"], activeState] as const)
      : (["==", ["get", "name"], "__none__"] as const);
    for (const layerId of [INDIA_STATE_HIGHLIGHT_FILL_LAYER, INDIA_STATE_HIGHLIGHT_LINE_LAYER]) {
      if (map.getLayer(layerId)) {
        map.setFilter(layerId, highlightFilter as never);
      }
    }
  }, []);

  // The 3D terrain mesh is costly to load and to draw, and adds nothing to the wide view of the
  // subcontinent or to the flat political maps, so it is on only once the reader has zoomed in.
  const syncTerrainMesh = useCallback((map: MapLibreMap, settled = true) => {
    const zoom = map.getZoom();
    const active = map.getTerrain();
    const political = isPoliticalView(layersRef.current);
    const want = !political && zoom >= (active ? TERRAIN_MESH_OFF_ZOOM : TERRAIN_MESH_ON_ZOOM);
    if (!want) {
      if (active) map.setTerrain(null);
      return;
    }
    const targetExag = terrainExaggerationForZoom(zoom);
    // MapLibre recreates the terrain and its render-to-texture pipeline on setTerrain.
    // Keep the active exaggeration until the camera stops crossing the zoom threshold.
    if (!active || (settled && (active.exaggeration ?? TERRAIN_EXAGGERATION) !== targetExag)) {
      map.setTerrain(buildTerrainSpec(targetExag));
    }
  }, []);

  // ── The Gupta extent, sliding from one reign's outline to the next ──
  const empireRingsRef = useRef<Record<string, { ring: Ring; fillColor: string; edgeColor: string }> | null>(null);
  const morphStateRef = useRef<{ ring: Ring | null; frame: number }>({ ring: null, frame: 0 });

  const showEmpireExtent = useCallback((map: MapLibreMap, featureId: string | null) => {
    type MorphSource = { setData: (data: unknown) => void };
    const source = map.getSource(EMPIRE_MORPH_SOURCE) as unknown as MorphSource | undefined;
    const rings = empireRingsRef.current;
    const state = morphStateRef.current;
    if (!source) return;
    window.cancelAnimationFrame(state.frame);
    const target = featureId && rings ? rings[featureId] : undefined;
    if (!target) {
      state.ring = null;
      source.setData({ type: "FeatureCollection", features: [] });
      return;
    }
    const draw = (ring: Ring) =>
      source.setData({
        type: "Feature",
        properties: { fillColor: target.fillColor, edgeColor: target.edgeColor },
        geometry: { type: "Polygon", coordinates: [ring] },
      });
    // From nothing, the extent grows out of its own middle; otherwise it slides from the last outline.
    const from = state.ring ?? shrinkRing(target.ring, 0.55);
    const to = state.ring ? alignRing(state.ring, target.ring) : target.ring;
    if (prefersReducedMotion()) {
      state.ring = to;
      draw(blendRings(to, to, 1));
      return;
    }
    const duration = state.ring ? EMPIRE_MORPH_MS : 900;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const ring = blendRings(from, to, easeInOutCubic(t));
      draw(ring);
      state.ring = ring.slice(0, -1) as Ring;
      if (t < 1) state.frame = window.requestAnimationFrame(step);
    };
    state.frame = window.requestAnimationFrame(step);
  }, []);

  // Load the outlines once, resampled to the same number of points so any two can be blended.
  useEffect(() => {
    let cancelled = false;
    fetch("/geo/empires.geojson")
      .then((response) => response.json())
      .then((data: { features: { properties: { id: string; kind: string; fillColor: string; edgeColor: string }; geometry: { coordinates: number[][][] } }[] }) => {
        if (cancelled) return;
        const rings: Record<string, { ring: Ring; fillColor: string; edgeColor: string }> = {};
        for (const feature of data.features) {
          if (feature.properties.kind !== "empire") continue;
          rings[feature.properties.id] = {
            ring: resampleRing(feature.geometry.coordinates[0], EMPIRE_MORPH_POINTS),
            fillColor: feature.properties.fillColor,
            edgeColor: feature.properties.edgeColor,
          };
        }
        empireRingsRef.current = rings;
        setEmpireRingsReady(true);
      })
      .catch(() => {
        // Without the outlines the extent is simply not drawn.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const applySatelliteTuning = useCallback(
    (map: MapLibreMap) => {
      try {
        map.setSky(buildSkySpec());
      } catch {
        // Sky may not be ready before style load completes; retried on load/styledata.
      }
      for (const imageryLayer of [SATELLITE_FAR_LAYER, SATELLITE_LAYER]) {
        if (!map.getLayer(imageryLayer)) continue;
        map.setPaintProperty(imageryLayer, "raster-brightness-max", 1);
        map.setPaintProperty(imageryLayer, "raster-saturation", SATELLITE_SATURATION);
        map.setPaintProperty(imageryLayer, "raster-contrast", SATELLITE_CONTRAST);
      }
      applyEmpireFilter(map);
      applyIndianStateLayers(map);
      const currentZoomVal = map.getZoom();
      syncTerrainMesh(map);
      syncZoom(currentZoomVal);
    },
    [applyEmpireFilter, applyIndianStateLayers, syncTerrainMesh, syncZoom],
  );

  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    layersRef.current = layers;
    selectedStateRef.current = selectedState;
    applyEmpireFilter(map);
    applyIndianStateLayers(map);
    syncTerrainMesh(map);
    const reign = REIGNS_BY_ID.get(activeReignId);
    showEmpireExtent(
      map,
      layers.boundaries && activeReignId !== "all" ? (reign?.empireFeatureId ?? null) : null,
    );
  }, [
    activeReignId,
    layers,
    selectedState,
    applyEmpireFilter,
    applyIndianStateLayers,
    showEmpireExtent,
    syncTerrainMesh,
    empireRingsReady,
    mapReady,
  ]);

  // Shrink the freestanding title cartouche once the user begins actively exploring.
  const isCompactCartouche =
    introDone &&
    (isZoomedPastOverview ||
      activeReignId !== "all" ||
      filtersOpen ||
      focusedArrival !== null ||
      selected !== null);

  useEffect(() => {
    const header = document.querySelector("header");
    if (!header) return;
    header.dataset.compact = isCompactCartouche ? "true" : "false";
    return () => {
      delete header.dataset.compact;
    };
  }, [isCompactCartouche]);

  const syncScale = useCallback((latitude: number, zoom: number, pitched: boolean) => {
    const metrics = scaleMetrics(latitude, zoom);
    const label = pitched ? `${metrics.label} approx.` : metrics.label;
    if (scaleLabelRef.current && scaleLabelRef.current.textContent !== label) {
      scaleLabelRef.current.textContent = label;
    }
    if (scaleBarRef.current) scaleBarRef.current.style.width = `${metrics.widthPx}px`;
  }, []);

  const syncCameraReadouts = useCallback(
    (map: MapLibreMap, commitState = true) => {
      const zoom = map.getZoom();
      const pitched = isTiltedPitch(map.getPitch());
      syncTerrainMesh(map, commitState);
      syncZoom(zoom);
      syncScale(map.getCenter().lat, zoom, pitched);
      rootRef.current?.style.setProperty("--bearing", `${-map.getBearing()}deg`);
      if (commitState) {
        setIsTilted((prev) => (prev === pitched ? prev : pitched));
        setCurrentZoom((prev) => (Math.abs(prev - zoom) >= 0.2 ? zoom : prev));
        setIsZoomedPastOverview((prev) => (prev ? zoom >= 4.9 : zoom >= 5.2));
      }
    },
    [syncTerrainMesh, syncZoom, syncScale],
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

      const safeBounds: Rect = {
        left: safeInsets.left,
        right: Math.max(safeInsets.left, viewport.width - safeInsets.right),
        top: safeInsets.top,
        bottom: Math.max(safeInsets.top, viewport.height - safeInsets.bottom),
      };

      const projected: ProjectedSite[] = [];
      const siteObstacles: CityLabelSiteObstacle[] = [];
      for (const group of groups) {
        const pt = map.project(group.coordinates);
        const motifCount = motifCounts.get(group.id) ?? 1;
        projected.push({
          id: group.id,
          label: formatMapSiteLabel(group.label),
          coordinates: group.coordinates,
          x: pt.x,
          y: pt.y,
          entryCount: group.entryIds.length,
          isUnesco: group.isUnesco,
          motifCount,
        });
        if (
          Number.isFinite(pt.x) &&
          Number.isFinite(pt.y) &&
          pt.x >= -LABEL_MODEL_CULL_MARGIN_PX &&
          pt.x <= viewport.width + LABEL_MODEL_CULL_MARGIN_PX &&
          pt.y >= -LABEL_MODEL_CULL_MARGIN_PX &&
          pt.y <= viewport.height + LABEL_MODEL_CULL_MARGIN_PX
        ) {
          const footprint = estimateModelFootprint({
            zoom,
            pitch,
            motifCount,
            isSelected: group.id === selGroupId,
          });
          siteObstacles.push({
            x: pt.x,
            y: pt.y,
            box: {
              left: pt.x - footprint.halfWidth - LABEL_SITE_CLEARANCE_PX,
              right: pt.x + footprint.halfWidth + LABEL_SITE_CLEARANCE_PX,
              top: pt.y - footprint.heightAbove - LABEL_SITE_CLEARANCE_PX,
              bottom: pt.y + footprint.baseBelow + LABEL_SITE_CLEARANCE_PX,
            },
          });
        }
      }

      // 1. Compute actual rendered 2D cluster/icon boxes below z6.5 so city & region labels
      // avoid real cluster seals and unclustered icons without being crowded out by hidden sites.
      const softIconBoxes: Rect[] = [];
      const absorbedClusterMemberIds = new Set<string>();
      if (zoom < ZOOM_CLUSTER_MAX) {
        const currentScenePoints = scenePointsRef.current;
        const pointById = new globalThis.Map<string, ScenePoint>(
          currentScenePoints.map((p) => [p.id, p]),
        );
        const clusterInputs = projected
          .filter((s) => {
            const sp = pointById.get(s.id);
            return !sp || sp.temporalState !== "outside" || s.id === selGroupId;
          })
          .map((s) => {
            const sp = pointById.get(s.id);
            return {
              id: s.id,
              x: s.x,
              y: s.y,
              coordinates: s.coordinates,
              isGreatSite: Boolean(sp?.isGreatSite) || sp?.temporalState === "exact",
              periodBucket: sp?.periodBucket,
            };
          });
        const clustered = clusterPoints2D(clusterInputs, zoom, selGroupId, {
          minRadiusPx: viewport.width < 600 ? 34 : undefined,
        });
        const halfIcon = symbolSizeForZoom(zoom) * 0.54;
        for (const node of clustered) {
          if (node.kind === "cluster") {
            for (const memberId of node.memberIds) {
              absorbedClusterMemberIds.add(memberId);
            }
            const r = Math.min(15.5, 10.5 + Math.sqrt(node.memberIds.length) * 1.5) + 4;
            softIconBoxes.push({
              left: node.x - r,
              right: node.x + r,
              top: node.y - r,
              bottom: node.y + r,
            });
          } else {
            softIconBoxes.push({
              left: node.x - halfIcon,
              right: node.x + halfIcon,
              top: node.y - halfIcon,
              bottom: node.y + halfIcon,
            });
          }
        }
      }

      // 1b. Place active reign Empire & Neighbour labels first with multi-candidate anchors
      // and strict viewport clamping so mobile never clips "GUPTA EMPIRE" and rivers/cities avoid them.
      const politicalObstacles: Rect[] = [];
      let nextEmpireLabel: PlacedEmpireLabel | null = null;
      const nextNeighbours: PlacedNeighbourLabel[] = [];
      const currentReignId = activeReignIdRef.current;
      const currentReign = REIGNS_BY_ID.get(currentReignId);

      if (currentReignId !== "all" && currentReign && zoom < 7.8) {
        const compactEmpire = viewport.width < 520;
        const empId = currentReign.empireFeatureId;
        const candidates = empId ? EMPIRE_LABEL_CANDIDATES[empId] : undefined;
        if (candidates && candidates.length > 0) {
          const hw = compactEmpire ? 68 : 96;
          const hh = compactEmpire ? 14 : 20;
          let best: {
            coords: [number, number];
            offsetX: number;
            offsetY: number;
            box: Rect;
            penalty: number;
          } | null = null;

          for (const coords of candidates) {
            const pt = map.project(coords);
            if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
            const minCx = safeBounds.left + hw + 4;
            const maxCx = Math.max(minCx, safeBounds.right - hw - 4);
            const minCy = safeBounds.top + hh + 4;
            const maxCy = Math.max(minCy, safeBounds.bottom - hh - 4);
            const cx = Math.max(minCx, Math.min(maxCx, pt.x));
            const cy = Math.max(minCy, Math.min(maxCy, pt.y));
            const box: Rect = {
              left: cx - hw,
              right: cx + hw,
              top: cy - hh,
              bottom: cy + hh,
            };
            let penalty = Math.hypot(cx - pt.x, cy - pt.y) * 14;
            for (const obs of occludedRects) penalty += rectOverlapArea(box, obs) * 8;
            for (const soft of softIconBoxes) penalty += rectOverlapArea(box, soft) * 20;
            if (!best || penalty < best.penalty) {
              best = {
                coords: [coords[0], coords[1]],
                offsetX: Math.round(cx - pt.x),
                offsetY: Math.round(cy - pt.y),
                box,
                penalty,
              };
            }
          }

          if (best) {
            nextEmpireLabel = {
              coordinates: best.coords,
              offsetX: best.offsetX,
              offsetY: best.offsetY,
              dateRange: currentReign.dateRange,
              compact: compactEmpire,
            };
            politicalObstacles.push({
              left: best.box.left - 4,
              right: best.box.right + 4,
              top: best.box.top - 4,
              bottom: best.box.bottom + 4,
            });
          }
        }

        for (const nId of currentReign.neighbourFeatureIds) {
          const meta = NEIGHBOUR_LABELS_BY_ID.get(nId);
          if (!meta) continue;
          const nCandidates = NEIGHBOUR_LABEL_CANDIDATES[nId] ?? [meta.coordinates];
          const hw = Math.ceil((meta.name.length * 8.4 + 10) / 2);
          const hh = 11;
          let chosen: { coords: [number, number]; box: Rect; penalty: number } | null = null;

          for (const coords of nCandidates) {
            const pt = map.project([coords[0], coords[1]]);
            if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
            const box: Rect = {
              left: pt.x - hw,
              right: pt.x + hw,
              top: pt.y - hh,
              bottom: pt.y + hh,
            };
            if (
              box.left < safeBounds.left ||
              box.right > safeBounds.right ||
              box.top < safeBounds.top ||
              box.bottom > safeBounds.bottom
            ) {
              continue;
            }
            if (occludedRects.some((r) => rectsOverlap(box, r))) continue;
            if (politicalObstacles.some((r) => rectsOverlap(box, r))) continue;
            let penalty = 0;
            for (const soft of softIconBoxes) penalty += rectOverlapArea(box, soft);
            if (!chosen || penalty < chosen.penalty) {
              chosen = { coords: [coords[0], coords[1]], box, penalty };
            }
          }

          if (chosen) {
            nextNeighbours.push({
              id: meta.id,
              name: meta.name,
              coordinates: chosen.coords,
            });
            politicalObstacles.push({
              left: chosen.box.left - 4,
              right: chosen.box.right + 4,
              top: chosen.box.top - 4,
              bottom: chosen.box.bottom + 4,
            });
          }
        }
      }

      setPlacedEmpireLabel((prev) => {
        if (prev === null && nextEmpireLabel === null) return prev;
        if (
          prev &&
          nextEmpireLabel &&
          prev.coordinates[0] === nextEmpireLabel.coordinates[0] &&
          prev.coordinates[1] === nextEmpireLabel.coordinates[1] &&
          prev.offsetX === nextEmpireLabel.offsetX &&
          prev.offsetY === nextEmpireLabel.offsetY &&
          prev.dateRange === nextEmpireLabel.dateRange &&
          prev.compact === nextEmpireLabel.compact
        ) {
          return prev;
        }
        return nextEmpireLabel;
      });

      setPlacedNeighbourLabels((prev) => {
        if (
          prev.length === nextNeighbours.length &&
          prev.every(
            (item, i) =>
              item.id === nextNeighbours[i].id &&
              item.coordinates[0] === nextNeighbours[i].coordinates[0] &&
              item.coordinates[1] === nextNeighbours[i].coordinates[1],
          )
        ) {
          return prev;
        }
        return nextNeighbours;
      });

      // 2. Place ancient cities FIRST (capital Pataliputra first) with co-located site exclusion
      // and soft avoidance of rendered cluster circles while clearing empire/neighbour labels.
      const cityPoints = cities
        .filter((city) => city.tier !== "regional" || zoom >= REGIONAL_CITY_MIN_ZOOM)
        .map((city) => {
          const pt = map.project(city.coordinates);
          return { city, x: pt.x, y: pt.y };
        })
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

      const cityDotBoxes: Rect[] = cityPoints.map(({ city, x, y }) => {
        const radius = city.tier === "capital" ? 12 : 10;
        return {
          left: x - radius,
          right: x + radius,
          top: y - radius,
          bottom: y + radius,
        };
      });

      const nextCities = layoutCityLabels(
        cityPoints,
        zoom,
        safeBounds,
        [...occludedRects, ...politicalObstacles, ...cityDotBoxes],
        measureCity,
        zoom >= ZOOM_CLUSTER_MAX ? { siteObstacles } : { softObstacles: softIconBoxes },
      );

      const nextCityDotStates = classifyCityDotVisibility(
        cityPoints,
        nextCities,
        zoom < ZOOM_CLUSTER_MAX ? softIconBoxes : [],
        zoom,
      );

      // 3. Pass visible city dots + placed city label boxes + political labels as hard obstacles.
      const visibleCityDotBoxes = cityDotBoxes.filter(
        (_, i) => nextCityDotStates[cityPoints[i].city.name] === "visible",
      );
      const cityObstacles: Rect[] = [
        ...politicalObstacles,
        ...visibleCityDotBoxes,
        ...nextCities.map((item) => item.box),
      ];

      // 3b. Reserve primary sacred rivers (Ganga, Yamuna, Narmada) BEFORE regions & minor labels
      // so the Ganga is reliably labelled at overview.
      const { rivers: primaryRivers, boxes: primaryRiverBoxes } = layoutRivers({
        map,
        zoom,
        bearing: map.getBearing(),
        safeBounds,
        obstacles: [
          ...occludedRects,
          ...cityObstacles,
          ...(zoom < ZOOM_CLUSTER_MAX ? softIconBoxes : siteObstacles.map((o) => o.box)),
        ],
        tiers: ["primary"],
      });

      // 4. Place ancient regions only in All-eras overview (hidden when a reign empire wash is active).
      // Only avoid hard UI chrome and major city labels so region names like Dakshinapatha stay visible.
      const { regions: nextRegions, boxes: regionBoxes } =
        currentReignId === "all"
          ? layoutRegions({
              map,
              zoom,
              bearing: map.getBearing(),
              safeBounds,
              obstacles: [...occludedRects, ...politicalObstacles],
            })
          : { regions: [], boxes: [] };

      const labelCandidates =
        zoom < ZOOM_CLUSTER_MAX && absorbedClusterMemberIds.size > 0
          ? projected.filter((s) => !absorbedClusterMemberIds.has(s.id))
          : projected;

      const next = layoutSiteLabels({
        sites: labelCandidates,
        zoom,
        pitch,
        selectedGroupId: selGroupId,
        hoveredGroupId: hoveredId,
        viewport,
        safeInsets,
        occludedRects,
        cityObstacles,
        greatSiteIds: greatSiteGroupIdsRef.current,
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

      setVisibleRegionLabels((prev) => {
        if (
          prev.length === nextRegions.length &&
          prev.every(
            (item, i) =>
              item.name === nextRegions[i].name &&
              item.coordinates[0] === nextRegions[i].coordinates[0] &&
              item.coordinates[1] === nextRegions[i].coordinates[1],
          )
        ) {
          return prev;
        }
        return nextRegions;
      });

      // 5. Place principal rivers (Indus, Brahmaputra, Godavari, Krishna, Mahanadi) in remaining open corridors.
      const riverObstacles: Rect[] = [
        ...occludedRects,
        ...(zoom < ZOOM_CLUSTER_MAX ? softIconBoxes : siteObstacles.map((o) => o.box)),
        ...cityObstacles,
        ...primaryRiverBoxes,
        ...regionBoxes,
      ];
      for (const item of next) {
        const pt = map.project(item.coordinates);
        if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
        const left = pt.x + item.offsetX - item.width / 2;
        const top = pt.y + item.offsetY;
        riverObstacles.push({
          left: left - 5,
          right: left + item.width + 5,
          top: top - 4,
          bottom: top + item.height + 4,
        });
      }

      const { rivers: principalRivers } = layoutRivers({
        map,
        zoom,
        bearing: map.getBearing(),
        safeBounds,
        obstacles: riverObstacles,
        tiers: ["principal"],
      });
      const nextRivers = [...primaryRivers, ...principalRivers];

      setCityLabels((prev) =>
        prev.length === nextCities.length &&
        prev.every((item, i) => {
          const nextItem = nextCities[i];
          return (
            item.city === nextItem.city &&
            item.text === nextItem.text &&
            item.dx === nextItem.dx &&
            item.dy === nextItem.dy
          );
        })
          ? prev
          : nextCities,
      );
      setCityDotStates((prev) => {
        const nextKeys = Object.keys(nextCityDotStates);
        const prevKeys = Object.keys(prev);
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every((k) => prev[k] === nextCityDotStates[k])
        ) {
          return prev;
        }
        return nextCityDotStates;
      });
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
  }, [activeReignId, filteredSiteGroups, filtersOpen, layers, selectedSceneGroupId, syncSiteLabels, timelineExpanded]);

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
      if (guideModeRef.current !== null) return;
      if (siteChooserRef.current !== null) {
        setSiteChooser(null);
        return;
      }
      if (cityCardRef.current !== null) {
        setCityCard(null);
        return;
      }
      setHoverPreview(null);
      if (creditsOpenRef.current) {
        setCreditsOpen(false);
        return;
      }
      if (listsOpenRef.current) {
        setListsOpen(false);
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

  useEffect(() => {
    if (!cityCard) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (cityCardElRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('[data-city-label="true"]')) return;
      // Map clicks are handled by onMapClick so dragging or clicking another monument stays smooth.
      if (mapRef.current?.getMap()?.getContainer().contains(target)) return;
      setCityCard(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [cityCard]);

  useEffect(() => {
    if (!creditsOpen && !listsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (target instanceof Element && target.closest('[role="dialog"]')) return;
      if (bottomBarRef.current?.contains(target) || menuButtonRef.current?.contains(target)) return;
      if (mapRef.current?.getMap()?.getContainer().contains(target)) return;
      if (creditsOpen) setCreditsOpen(false);
      if (listsOpen) setListsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [creditsOpen, listsOpen]);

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
      if (
        (map.getSource(SATELLITE_FAR_SOURCE) && map.isSourceLoaded(SATELLITE_FAR_SOURCE)) ||
        (map.getSource(SATELLITE_SOURCE) && map.isSourceLoaded(SATELLITE_SOURCE))
      ) {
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
        const shouldAnimate = pendingIntroGlideRef.current === "animate";
        pendingIntroGlideRef.current = false;
        const cam = overviewResetCamera(window.innerWidth);
        map.fitBounds(cam.bounds, {
          padding: cam.padding,
          pitch: cam.pitch,
          bearing: cam.bearing,
          duration: shouldAnimate && cam.animate ? 2300 : 0,
          animate: shouldAnimate && cam.animate,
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
      if (event.isSourceLoaded) {
        if (event.sourceId === STARTUP_SOURCE) setLandLoaded(true);
        else if (event.sourceId === RIVERS_SOURCE) setRiversLoaded(true);
        else if (event.sourceId === RELIEF_DEM_SOURCE) setReliefLoaded(true);
        else if (event.sourceId === SATELLITE_SOURCE || event.sourceId === SATELLITE_FAR_SOURCE) {
          setSatelliteReady(true);
          event.target.triggerRepaint();
        }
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
      syncCameraReadouts(event.target, false);
      if (cityCardRef.current) {
        const next = computeCityCardPlacement(event.target, cityCardRef.current);
        setCityCardPlacement((prev) =>
          prev.anchor === next.anchor &&
          prev.offset[0] === next.offset[0] &&
          prev.offset[1] === next.offset[1]
            ? prev
            : next,
        );
      }
      if (event.originalEvent && event.target.getZoom() < SITE_OPEN_MIN_ZOOM - 0.8) {
        setFocusedArrival(null);
      }
      if (hoveredGroupIdRef.current !== null) {
        hoveredGroupIdRef.current = null;
      }
    },
    [syncCameraReadouts],
  );

  const onMoveEnd = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (map) syncCameraReadouts(map, true);
    syncSiteLabels();
  }, [syncCameraReadouts, syncSiteLabels]);

  const onMouseMove = useCallback(
    (event: MapLayerMouseEvent) => {
      if (selectedRef.current !== null || siteChooserRef.current !== null) {
        setHoverPreview(null);
        return;
      }

      const hitIds = sceneRef.current?.hits(event.point.x, event.point.y) ?? [];
      const clusterMemberIds = hitIds.length > 0 ? parseClusterId(hitIds[0]) : null;

      if (clusterMemberIds && clusterMemberIds.length > 0) {
        const memberGroups = clusterMemberIds
          .map((id) => filteredGroupByIdRef.current.get(id))
          .filter((g): g is SiteGroup => Boolean(g));
        setCursor(memberGroups.length > 0 ? "pointer" : "");
        if (hoveredGroupIdRef.current !== null) {
          hoveredGroupIdRef.current = null;
          syncSiteLabels();
        }
        syncCanvasTooltip(null);
        if (memberGroups.length > 0) {
          const map = event.target;
          const container = map.getContainer();
          const vw = container.clientWidth || window.innerWidth;
          const clampedX = Math.max(
            HOVER_CARD_MARGIN + HOVER_CARD_WIDTH / 2,
            Math.min(vw - HOVER_CARD_MARGIN - HOVER_CARD_WIDTH / 2, event.point.x),
          );
          const placement: HoverPlacement =
            event.point.y < HOVER_CARD_HEIGHT_CLUSTER + 34 ? "below" : "above";
          setHoverPreview((prev) =>
            prev?.kind === "cluster" &&
            prev.clusterId === hitIds[0] &&
            prev.placement === placement &&
            Math.abs(prev.x - clampedX) < 1 &&
            Math.abs(prev.y - event.point.y) < 1
              ? prev
              : {
                  kind: "cluster",
                  clusterId: hitIds[0],
                  groups: memberGroups,
                  x: clampedX,
                  y: event.point.y,
                  placement,
                },
          );
        } else {
          setHoverPreview(null);
        }
        return;
      }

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
        const targetEntryId =
          primaryEntryIdByGroupIdRef.current.get(group.id) ?? group.entryIds[0];
        const primaryEntry = sitesById.get(targetEntryId);
        if (primaryEntry) {
          const map = event.target;
          const container = map.getContainer();
          const vw = container.clientWidth || window.innerWidth;
          const vh = container.clientHeight || window.innerHeight;
          const pt = map.project(group.coordinates);
          const zoomedIn = map.getZoom() >= SITE_OPEN_MIN_ZOOM;
          const photoSrc =
            primaryEntry.image?.src ??
            group.entryIds.map((id) => sitesById.get(id)?.image?.src).find(Boolean) ??
            null;

          // Evaluate 4 card quadrants against nearby monuments & viewport so hover cards
          // avoid obscuring neighbouring 3D models (e.g. Behti Math beside Deogarh).
          const nearbyPoints: Rect[] = [];
          for (const other of filteredSiteGroupsRef.current) {
            if (other.id === group.id) continue;
            const opt = map.project(other.coordinates);
            if (Math.abs(opt.x - pt.x) > 320 || Math.abs(opt.y - pt.y) > 320) continue;
            const pad = zoomedIn ? 46 : 22;
            nearbyPoints.push({
              left: opt.x - pad,
              right: opt.x + pad,
              top: opt.y - pad,
              bottom: opt.y + pad,
            });
          }

          const gapY = zoomedIn ? 62 : 26;
          const gapX = zoomedIn ? 66 : 30;
          const cardH = HOVER_CARD_HEIGHT_SITE;
          const cardW = HOVER_CARD_WIDTH;
          const candidates: { placement: HoverPlacement; x: number; y: number; box: Rect }[] = [
            {
              placement: "above",
              x: Math.max(HOVER_CARD_MARGIN + cardW / 2, Math.min(vw - HOVER_CARD_MARGIN - cardW / 2, pt.x)),
              y: pt.y,
              box: {
                left: pt.x - cardW / 2,
                right: pt.x + cardW / 2,
                top: pt.y - gapY - cardH,
                bottom: pt.y - gapY,
              },
            },
            {
              placement: "right",
              x: pt.x,
              y: Math.max(HOVER_CARD_MARGIN + cardH / 2, Math.min(vh - HOVER_CARD_MARGIN - cardH / 2, pt.y)),
              box: {
                left: pt.x + gapX,
                right: pt.x + gapX + cardW,
                top: pt.y - cardH / 2,
                bottom: pt.y + cardH / 2,
              },
            },
            {
              placement: "left",
              x: pt.x,
              y: Math.max(HOVER_CARD_MARGIN + cardH / 2, Math.min(vh - HOVER_CARD_MARGIN - cardH / 2, pt.y)),
              box: {
                left: pt.x - gapX - cardW,
                right: pt.x - gapX,
                top: pt.y - cardH / 2,
                bottom: pt.y + cardH / 2,
              },
            },
            {
              placement: "below",
              x: Math.max(HOVER_CARD_MARGIN + cardW / 2, Math.min(vw - HOVER_CARD_MARGIN - cardW / 2, pt.x)),
              y: pt.y,
              box: {
                left: pt.x - cardW / 2,
                right: pt.x + cardW / 2,
                top: pt.y + gapY,
                bottom: pt.y + gapY + cardH,
              },
            },
          ];

          let chosen = candidates[0];
          let bestScore = Infinity;
          for (let i = 0; i < candidates.length; i++) {
            const c = candidates[i];
            const outOfBounds =
              c.box.left < HOVER_CARD_MARGIN ||
              c.box.right > vw - HOVER_CARD_MARGIN ||
              c.box.top < HOVER_CARD_MARGIN ||
              c.box.bottom > vh - HOVER_CARD_MARGIN;
            let score = outOfBounds ? 1_000_000 : i * 10;
            for (const near of nearbyPoints) {
              score += rectOverlapArea(c.box, near) * 4;
            }
            if (score < bestScore) {
              bestScore = score;
              chosen = c;
            }
          }

          const datedLabel = exactBadgeByGroupIdRef.current.get(group.id);
          const mixedDating = mixedDatingGroupIdsRef.current.has(group.id);
          setHoverPreview((prev) =>
            prev?.kind === "site" &&
            prev.group.id === group.id &&
            prev.entry.id === primaryEntry.id &&
            prev.zoomedIn === zoomedIn &&
            prev.placement === chosen.placement &&
            Math.abs(prev.x - chosen.x) < 1 &&
            Math.abs(prev.y - chosen.y) < 1
              ? prev
              : {
                  kind: "site",
                  group,
                  entry: primaryEntry,
                  photoSrc,
                  x: chosen.x,
                  y: chosen.y,
                  zoomedIn,
                  placement: chosen.placement,
                  datedLabel,
                  mixedDating,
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
        listsOpenRef.current ||
        filtersOpenRef.current ||
        cityCardRef.current !== null ||
        siteChooserRef.current !== null;
      if (creditsOpenRef.current) setCreditsOpen(false);
      if (listsOpenRef.current) setListsOpen(false);
      if (filtersOpenRef.current) setFiltersOpen(false);
      if (cityCardRef.current !== null) setCityCard(null);
      if (siteChooserRef.current !== null) setSiteChooser(null);
      syncCanvasTooltip(null);

      const map = mapRef.current?.getMap();
      if (!map) return;

      const hitIds = sceneRef.current?.hits(event.point.x, event.point.y) ?? [];
      const clusterMemberIds = hitIds.length > 0 ? parseClusterId(hitIds[0]) : null;
      if (clusterMemberIds && clusterMemberIds.length > 0) {
        const memberGroups = clusterMemberIds
          .map((id) => filteredGroupByIdRef.current.get(id))
          .filter((g): g is SiteGroup => Boolean(g));
        if (memberGroups.length > 0) {
          setFocusedArrival(null);
          let west = Infinity;
          let east = -Infinity;
          let south = Infinity;
          let north = -Infinity;
          for (const g of memberGroups) {
            const [lng, lat] = g.coordinates;
            if (lng < west) west = lng;
            if (lng > east) east = lng;
            if (lat < south) south = lat;
            if (lat > north) north = lat;
          }
          const declutterMinZoom = Math.max(ZOOM_CLUSTER_MAX + 0.35, 6.85);
          const center: [number, number] = [(west + east) / 2, (south + north) / 2];
          const camForBounds = map.cameraForBounds(
            [
              [west, south],
              [east, north],
            ],
            { padding: 92, maxZoom: 9.2 },
          );
          const targetZoom = Math.min(
            9.2,
            Math.max(declutterMinZoom, camForBounds?.zoom ?? declutterMinZoom),
          );
          map.easeTo({
            center: camForBounds?.center ?? center,
            zoom: targetZoom,
            pitch: map.getPitch(),
            ...cameraMotionOptions(600),
          });
          setLiveStatus(`Expanded ${memberGroups.length} grouped sites`);
          return;
        }
      }

      const hits = uniqueHitGroups(hitIds, filteredGroupByIdRef.current);
      const { viewport, chooserInsets } = measureViewportLayout(map);
      const resolution = resolveMapClick(hits, map.getZoom(), MAX_ZOOM, viewport);

      if (resolution.action === "open") {
        const group = resolution.group;
        const primaryEntryId =
          primaryEntryIdByGroupIdRef.current.get(group.id) ?? group.entryIds[0];
        if (!primaryEntryId) return;
        const primaryEntry = sitesById.get(primaryEntryId);
        // When zoomed out below the 3D miniature switch, glide down to the 3D diorama first
        // and display a persistent tappable arrival bar to open photos & history.
        if (map.getZoom() < SITE_OPEN_MIN_ZOOM && primaryEntry?.coordinates) {
          focusSite(primaryEntry, { resetZoom: true });
          setFocusedArrival({ group, entry: primaryEntry });
          setLiveStatus(
            `Zoomed to ${group.label}. Click again or press View photos & history to open monument details.`,
          );
          return;
        }
        setFocusedArrival(null);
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
        setFocusedArrival(null);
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
        setFocusedArrival(null);
        setSiteChooser({
          candidates: resolution.candidates,
          anchor: { x: event.point.x, y: event.point.y },
          viewport,
          safeInsets: chooserInsets,
        });
        setLiveStatus(`${resolution.candidates.length} nearby sites — choose one`);
        return;
      }

      setFocusedArrival(null);
      if (hadOverlay) return;
      select(null);
    },
    [focusSite, measureViewportLayout, select, sitesById, syncCanvasTooltip],
  );

  const handleChooserSelect = useCallback(
    (group: SiteGroup) => {
      setSiteChooser(null);
      const primaryEntryId =
        primaryEntryIdByGroupIdRef.current.get(group.id) ?? group.entryIds[0];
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

  const handleTimelineExpandedChange = useCallback(
    (expanded: boolean) => {
      const next = setTimelineDrawerExpanded(readViewMode(), expanded);
      applyViewMode(next);
    },
    [applyViewMode, readViewMode],
  );

  const settleOverviewCamera = useCallback((animate: boolean) => {
    const map = mapRef.current?.getMap();
    if (!map) {
      pendingIntroGlideRef.current = animate ? "animate" : "instant";
      return;
    }
    if (selectedRef.current) return;
    pendingIntroGlideRef.current = false;
    const cam = overviewResetCamera(window.innerWidth);
    const shouldAnimate = animate && cam.animate;
    map.fitBounds(cam.bounds, {
      padding: cam.padding,
      pitch: cam.pitch,
      bearing: cam.bearing,
      duration: shouldAnimate ? 2300 : 0,
      animate: shouldAnimate,
    });
  }, []);

  // The opening screen (outside this component) waits for the map to be drawn, then opens. As it
  // opens, the map glides in from its distant starting view to the whole subcontinent.
  const mapDrawn = mapReady && satelliteReady;
  useEffect(() => {
    if (mapDrawn) onMapDrawn?.();
  }, [mapDrawn, onMapDrawn]);

  const [seenOpeningRevealed, setSeenOpeningRevealed] = useState(false);
  if (openingRevealed && !seenOpeningRevealed) {
    setSeenOpeningRevealed(true);
    if (!introDone) setIntroDone(true);
  }
  useEffect(() => {
    if (seenOpeningRevealed && !skipIntro) settleOverviewCamera(true);
  }, [seenOpeningRevealed, skipIntro, settleOverviewCamera]);

  // Keep the reader's "recently explored" list.
  const selectedId = selected?.id ?? null;
  useEffect(() => {
    if (selectedId) noteSiteOpened(selectedId);
  }, [selectedId]);

  // The menu closes on Escape or on a press anywhere outside it.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (bottomBarRef.current?.contains(target) || menuButtonRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || creditsOpenRef.current) return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const handleMusicPlayingChange = useCallback((isPlaying: boolean) => {
    sfxEnabledRef.current = isPlaying;
  }, []);

  if (failure) return <MapFailure reason={failure} sites={sites} />;

  return (
    <div
      ref={rootRef}
      className={styles.root}
      data-imagery="active"
      data-panel-open={selected !== null}
      data-sheet-expanded={selected !== null && sheetExpanded}
      style={{ "--controls-width": `${SCALE_WIDTH_PX}px`, "--imagery": "1" } as React.CSSProperties}
    >
      <div className={styles.mapStage} inert={selected !== null || !introDone}>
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
          pixelRatio={MAP_PIXEL_RATIO}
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
          {visibleRegionLabels.map((region) => (
            <Marker
              key={region.name}
              longitude={region.coordinates[0]}
              latitude={region.coordinates[1]}
              anchor="center"
              style={{ pointerEvents: "none", zIndex: 1 }}
            >
              <span
                className={styles.regionLabel}
                data-kind={RANGE_NAMES.has(region.name) ? "range" : undefined}
                aria-hidden="true"
                style={
                  {
                    "--region-rotate": `${region.rotate}deg`,
                    "--min-zoom": region.minZoom,
                    "--max-zoom": region.maxZoom,
                  } as React.CSSProperties
                }
              >
                {region.name}
              </span>
            </Marker>
          ))}
          {layers.boundaries && placedEmpireLabel ? (
            <Marker
              longitude={placedEmpireLabel.coordinates[0]}
              latitude={placedEmpireLabel.coordinates[1]}
              anchor="center"
              offset={[placedEmpireLabel.offsetX, placedEmpireLabel.offsetY]}
              style={{ pointerEvents: "none" }}
            >
              <span
                className={styles.empireMapLabel}
                data-compact={placedEmpireLabel.compact ? "true" : undefined}
                aria-hidden="true"
              >
                <strong>Gupta Empire</strong>
                <small>
                  {placedEmpireLabel.compact
                    ? `approx. · ${placedEmpireLabel.dateRange}`
                    : `approximate extent · ${placedEmpireLabel.dateRange}`}
                </small>
              </span>
            </Marker>
          ) : null}
          {(layers.kingdoms ? placedNeighbourLabels : []).map((neighbour) => (
            <Marker
              key={neighbour.id}
              longitude={neighbour.coordinates[0]}
              latitude={neighbour.coordinates[1]}
              anchor="center"
              style={{ pointerEvents: "none" }}
            >
              <span className={styles.neighbourMapLabel} aria-hidden="true">
                {neighbour.name}
              </span>
            </Marker>
          ))}
          {(politicalView ? [] : visibleRiverLabels).map((river) => (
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
            const dotState = cityDotStates[city.name] ?? "visible";
            if (!layers.cities) return null;
            if (city.tier === "regional" && currentZoom < REGIONAL_CITY_MIN_ZOOM) return null;
            if (dotState === "hidden" && !label) return null;
            return (
              <Marker
                key={city.name}
                longitude={city.coordinates[0]}
                latitude={city.coordinates[1]}
                anchor="center"
                style={{ pointerEvents: "none" }}
              >
                <span
                  className={styles.cityPoint}
                  data-tier={city.tier}
                  data-dot-hidden={dotState === "dot-hidden" ? "true" : undefined}
                  aria-hidden="true"
                >
                  {label && (
                    <span
                      className={styles.cityLabel}
                      data-city-label="true"
                      data-tier={city.tier}
                      style={{ left: label.dx, top: label.dy }}
                      role="button"
                      tabIndex={0}
                      aria-label={`${city.name}: why the city mattered`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setCityCard(city);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          event.stopPropagation();
                          setCityCard(city);
                        }
                      }}
                    >
                      {city.name}
                      {label.text !== city.name && <small> ({city.modern})</small>}
                    </span>
                  )}
                </span>
              </Marker>
            );
          })}
          {cityCard && layers.cities ? (
            <Marker
              longitude={cityCard.coordinates[0]}
              latitude={cityCard.coordinates[1]}
              anchor={cityCardPlacement.anchor}
              offset={cityCardPlacement.offset}
              style={{ zIndex: 12 }}
            >
              <div
                ref={cityCardElRef}
                className={styles.cityCard}
                role="dialog"
                aria-label={`${cityCard.name}, ancient city`}
                onClick={(event) => event.stopPropagation()}
                onPointerDown={(event) => event.stopPropagation()}
              >
                <button
                  type="button"
                  className={styles.cityCardClose}
                  aria-label="Close"
                  onClick={() => setCityCard(null)}
                >
                  ×
                </button>
                <p className={styles.cityCardName}>{cityCard.name}</p>
                <p className={styles.cityCardModern}>
                  {cityCard.modern ? `Ancient city · today ${cityCard.modern}` : "Ancient city · the name is still in use"}
                </p>
                {cityCard.significance ? (
                  <p className={styles.cityCardText}>{cityCard.significance}</p>
                ) : null}
                <button
                  type="button"
                  className={styles.cityCardZoom}
                  onClick={() => handleSearchSelectCity(cityCard)}
                >
                  Zoom to the city
                </button>
              </div>
            </Marker>
          ) : null}
          {visibleSiteLabels.map((item) => {
            const isGreat = greatSiteGroupIds.has(item.id) || filteredGroupById.get(item.id)?.isUnesco;
            const exactBadge =
              activeReignId !== "all" && currentZoom >= ZOOM_3D_SWITCH
                ? exactBadgeByGroupId.get(item.id)
                : undefined;
            return (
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
                  data-great={isGreat ? "true" : undefined}
                  style={item.isHovered ? { opacity: 1 } : undefined}
                  aria-hidden="true"
                >
                  {exactBadge ? (
                    <span className={styles.siteLabelYearBadge}>{exactBadge}</span>
                  ) : null}
                  {item.label}
                </span>
              </Marker>
            );
          })}
        </Map>
        <div className={styles.paperGrain} aria-hidden="true" />
      </div>

      {/* Instant atlas search + collapsible site-family and period filter drawer */}
      <nav
        ref={filterWrapRef}
        className={styles.filterStripWrap}
        aria-label="Search and filter sites"
        inert={selected !== null || !introDone}
      >
        <div className={styles.topControlsRow} data-tour-target="search-filter">
          <SiteSearch
            sites={sites}
            cities={cities}
            onSelectSite={handleSearchSelectSite}
            onSelectCity={handleSearchSelectCity}
            disabled={selected !== null || !introDone || guideMode !== null}
          />
          <ExploreSites
            open={filtersOpen}
            onOpenChange={handleFiltersOpenChange}
            triggerRef={filterTriggerRef}
            selected={selectedFamilies}
            onToggle={toggleFamilyFilter}
            period={periodFilter}
            onPeriodToggle={togglePeriodFilter}
            selectedState={selectedState}
            onSelectState={handleSelectState}
            stateOptions={stateOptions}
            familyCounts={familyCounts}
            periodCounts={periodCounts}
            total={sites.length}
            locationCount={siteGroups.length}
            count={filteredSites.length}
            filteredSites={filteredSites}
            onSelectSite={handleSearchSelectSite}
            onReset={clearFilters}
          />
        </div>
      </nav>

      <button
        ref={menuButtonRef}
        type="button"
        className={styles.menuButton}
        aria-label="Menu"
        aria-haspopup="true"
        aria-expanded={menuOpen}
        aria-controls="atlas-menu"
        disabled={selected !== null || !introDone}
        onClick={() => {
          setFiltersOpen(false);
          setCreditsOpen(false);
          setListsOpen(false);
          setMenuOpen((value) => !value);
        }}
      >
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
          <path d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      </button>

      {/* Brief toast when search clears active filters or reign view */}
      {searchNotice ? (
        <div className={styles.searchNotice} role="status" aria-live="polite">
          {searchNotice}
        </div>
      ) : null}

      {/* Persistent tappable arrival bar after clicking a monument from overview into 3D */}
      {focusedArrival && selected === null ? (
        <div className={styles.arrivalBar} role="region" aria-label="Focused monument">
          <div className={styles.arrivalCopy}>
            <p className={styles.arrivalTitle}>{focusedArrival.group.label}</p>
            <p className={styles.arrivalDating}>
              {exactBadgeByGroupId.get(focusedArrival.group.id)
                ? `${exactBadgeByGroupId.get(focusedArrival.group.id)} · ${focusedArrival.entry.dating}`
                : focusedArrival.entry.dating}
            </p>
          </div>
          <button
            type="button"
            className={styles.arrivalAction}
            onClick={() => select(focusedArrival.entry.id)}
          >
            View photos &amp; history
          </button>
          <button
            type="button"
            className={styles.arrivalDismiss}
            aria-label="Dismiss focused monument bar"
            onClick={() => setFocusedArrival(null)}
          >
            ×
          </button>
        </div>
      ) : null}

      <MapControls
        onZoomIn={() => mapRef.current?.zoomIn(cameraMotionOptions(300))}
        onZoomOut={() => mapRef.current?.zoomOut(cameraMotionOptions(300))}
        onReset={showWholeRegion}
        scaleLabelRef={scaleLabelRef}
        scaleBarRef={scaleBarRef}
      />

      <Compass onReset={resetNorth} />

      <MapLayers
        political={politicalView}
        onTogglePolitical={togglePolitical}
        disabled={selected !== null || !introDone}
      />

      {politicalView && introDone && selected === null && activeReignId !== "all" && !timelineExpanded ? (
        <div className={styles.politicalCaption} role="status" aria-live="polite">
          <span className={styles.politicalCaptionTitle}>{politicalCaptionTitle(activeReignId)}</span>
          <span className={styles.politicalCaptionSub}>
            {REIGNS_BY_ID.get(activeReignId)?.dateRange}
            {layers.kingdoms ? " · with the kingdoms of the time" : ""}
          </span>
          {timelinePlaying ? (
            <span
              key={activeReignId}
              className={styles.politicalCaptionProgress}
              style={{ animationDuration: `${REIGN_PLAY_STEP_MS}ms` }}
              aria-hidden="true"
            />
          ) : null}
        </div>
      ) : null}

      <ReignTimeline
        reigns={REIGNS}
        activeReignId={activeReignId}
        onSelectReign={handleSelectReign}
        expanded={timelineExpanded}
        onExpandedChange={handleTimelineExpandedChange}
        onResetAll={handleResetAll}
        siteDates={siteDatesList}
        showBoundaries={layers.boundaries}
        onShowBoundariesChange={(show) => handlePoliticalOverlayChange("boundaries", show)}
        showKingdoms={layers.kingdoms}
        onShowKingdomsChange={(show) => handlePoliticalOverlayChange("kingdoms", show)}
        isPlaying={timelinePlaying}
        onTogglePlay={toggleTimelinePlay}
        getSiteName={getSiteName}
        onOpenSite={select}
        disabled={selected !== null || !introDone || guideMode !== null}
      />

      {/* Bottom-left instrument cluster: Layers above Random & 3D/2D view, with Tunes before war rightmost */}
      <div
        ref={bottomLeftDockRef}
        className={styles.bottomLeftDock}
        data-tour-target="bottom-tools"
        inert={selected !== null || !introDone}
      >
        <div className={styles.bottomLeftToolsCol}>
          <LayersControl
            layers={layers}
            onToggleLayer={toggleLayer}
            open={layersOpen}
            onOpenChange={handleLayersOpenChange}
            disabled={selected !== null || !introDone}
          />

          <div className={styles.dockActions}>
            <button
              type="button"
              className={styles.dockButton}
              disabled={reignEligibleGroups.length === 0}
              onClick={openRandomSite}
              aria-label="Visit a random site"
              data-tooltip={
                reignEligibleGroups.length === 0
                  ? "No monuments match the active reign and filters"
                  : activeReignId === "all"
                    ? "Visit a random monument"
                    : `Visit a random ${activeReign.shortLabel}-era monument`
              }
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
              className={styles.dockButton}
              data-active={isTilted ? "true" : undefined}
              aria-pressed={isTilted}
              aria-label={isTilted ? "Switch to flat 2D view" : "Switch to 3D tilted view"}
              data-tooltip={isTilted ? "Switch to flat view" : "Switch to 3D view"}
              onClick={toggleTilt}
            >
              {isTilted ? (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5.5 11.5L2.5 18.5h19l-3-7h-13Z" />
                  <path d="M12 4.5l3.2 4.5H8.8L12 4.5Z" />
                  <path d="M12 9v5.5" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="4.5" y="4.5" width="15" height="15" rx="1.5" />
                  <path d="M12 4.5v3M12 16.5v3M4.5 12h3M16.5 12h3" />
                  <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
                </svg>
              )}
            </button>
          </div>
        </div>

        <NowPlaying
          open={nowPlayingOpen}
          onOpenChange={handleNowPlayingOpenChange}
          autoPlay
          ducked={selected !== null}
          onPlayingChange={handleMusicPlayingChange}
          disabled={selected !== null || !introDone}
        />
      </div>

      <div
        ref={bottomBarRef}
        id="atlas-menu"
        className={styles.bottomBar}
        data-menu="true"
        data-open={menuOpen}
        role="group"
        aria-label="Menu"
        inert={selected !== null || !introDone}
      >
        <button
          type="button"
          className={styles.labeledBarButton}
          aria-expanded={listsOpen}
          onClick={() => {
            setMenuOpen(false);
            setCreditsOpen(false);
            setListsOpen(true);
          }}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
            <path d="M5.5 3.5h9v13l-4.5-3-4.5 3v-13Z" />
          </svg>
          <span className={styles.barButtonText}>Saved &amp; recent</span>
        </button>

        <button
          type="button"
          className={styles.labeledBarButton}
          onClick={() => {
            setMenuOpen(false);
            setCreditsOpen(false);
            setListsOpen(false);
            setGenealogyOpen(true);
          }}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="10" cy="4.5" r="2" />
            <circle cx="4.5" cy="15.5" r="2" />
            <circle cx="15.5" cy="15.5" r="2" />
            <path d="M10 6.5v4M4.5 13.5v-3h11v3" />
          </svg>
          <span className={styles.barButtonText}>Family tree</span>
        </button>

        <button
          ref={guideButtonRef}
          type="button"
          className={styles.guideButton}
          aria-label="Atlas guide and tour"
          aria-haspopup="dialog"
          aria-expanded={guideMode !== null}
          data-tooltip={guideMode ? "Close atlas guide" : "How to navigate & 4-step tour"}
          onClick={() => {
            setMenuOpen(false);
            if (guideMode) {
              closeGuide();
            } else {
              setCreditsOpen(false);
              setListsOpen(false);
              setFiltersOpen(false);
              setSiteChooser(null);
              setHoverPreview(null);
              setGuideStep(0);
              setGuideMode("overview");
            }
          }}
        >
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.6" fill="none" />
            <path
              d="M7.9 7.8a2.2 2.2 0 1 1 3.3 1.9c-.8.45-1.2.95-1.2 1.85"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="10" cy="14.1" r="1.05" fill="currentColor" />
          </svg>
          <span className={styles.barButtonText}>Guide</span>
        </button>

        <button
          type="button"
          className={styles.creditsButton}
          aria-label="Credits and sources"
          aria-haspopup="dialog"
          aria-expanded={creditsOpen}
          data-tooltip={creditsOpen ? "Close credits & sources" : "Credits & sources"}
          onClick={() => {
            setMenuOpen(false);
            setListsOpen(false);
            setGuideMode((prev) => {
              if (prev !== null) markAtlasGuideSeen();
              return null;
            });
            setSiteChooser(null);
            setFiltersOpen(false);
            setCreditsOpen(true);
          }}
        >
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.6" fill="none" />
            <circle cx="10" cy="6.2" r="1.15" fill="currentColor" />
            <path d="M10 9v5.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span className={styles.barButtonText}>Credits</span>
        </button>
      </div>

      {listsOpen && selected === null ? (
        <ReaderLists
          getSiteName={getSiteName}
          onOpenSite={(id) => {
            setListsOpen(false);
            select(id);
          }}
          onClose={() => setListsOpen(false)}
        />
      ) : null}

      {creditsOpen && selected === null ? (
        <Credits
          onClose={() => {
            setCreditsOpen(false);
            menuButtonRef.current?.focus({ preventScroll: true });
          }}
        />
      ) : null}

      {genealogyOpen ? (
        <Genealogy
          onSelectReign={(id) => {
            const next = selectReignStop({ ...readViewMode(), timelineExpanded: true }, id);
            applyViewMode(next);
          }}
          onClose={() => setGenealogyOpen(false)}
        />
      ) : null}

      <p className={styles.srOnly} role="status" aria-live="polite">
        {liveStatus}
      </p>

      <div className={styles.siteLabelMeasure} aria-hidden="true">
        <span ref={cityMeasureRef} className={styles.cityLabel} />
        <span ref={labelMeasureRef} className={styles.siteLabel} />
      </div>

      {/* Warm parchment preview card when hovering a monument or overview cluster on desktop. */}
      {hoverPreview && selected === null && siteChooser === null ? (
        hoverPreview.kind === "site" ? (
          <div
            className={styles.hoverCard}
            data-period={hoverPreview.group.periodBucket}
            data-placement={hoverPreview.placement}
            data-zoomed={hoverPreview.zoomedIn || undefined}
            style={{
              left: `${Math.round(hoverPreview.x)}px`,
              top: `${Math.round(hoverPreview.y)}px`,
            }}
            aria-hidden="true"
          >
            <div className={styles.hoverCardMedia}>
              {hoverPreview.photoSrc ? (
                <Image
                  src={hoverPreview.photoSrc}
                  alt=""
                  className={styles.hoverCardImg}
                  fill
                  sizes={`${HOVER_CARD_WIDTH}px`}
                />
              ) : (
                <div className={styles.hoverCardFallback}>
                  <MotifCanvas motif={resolveMotif(hoverPreview.entry)} size={64} />
                </div>
              )}
              <span
                className={styles.hoverCardEraBadge}
                data-period={hoverPreview.group.periodBucket}
              >
                {hoverPreview.group.periodBucket === "gupta"
                  ? "Imperial Gupta"
                  : hoverPreview.group.periodBucket === "regional"
                    ? "Regional"
                    : "Post-Gupta"}
              </span>
              {hoverPreview.datedLabel ? (
                <span className={styles.hoverCardDatedBadge}>
                  {hoverPreview.datedLabel}
                </span>
              ) : hoverPreview.group.entryIds.length > 1 ? (
                <span className={styles.hoverCardCount}>
                  {hoverPreview.group.entryIds.length} monuments
                </span>
              ) : null}
            </div>
            <div className={styles.hoverCardBody}>
              <p className={styles.hoverCardTitle}>
                {hoverPreview.datedLabel && hoverPreview.group.entryIds.length > 1
                  ? hoverPreview.entry.name
                  : hoverPreview.group.label}
              </p>
              <p className={styles.hoverCardDating}>
                {hoverPreview.mixedDating
                  ? `Dated record + other phases · ${hoverPreview.entry.dating}`
                  : hoverPreview.entry.dating}
              </p>
              <p className={styles.hoverCardAction}>
                {hoverPreview.zoomedIn
                  ? "Click monument to open details"
                  : "Click monument to inspect in 3D"}
              </p>
            </div>
          </div>
        ) : (
          <div
            className={`${styles.hoverCard} ${styles.hoverCardCluster}`}
            data-placement={hoverPreview.placement}
            style={{
              left: `${Math.round(hoverPreview.x)}px`,
              top: `${Math.round(hoverPreview.y)}px`,
            }}
            aria-hidden="true"
          >
            <div className={styles.hoverCardBody}>
              <p className={styles.hoverCardClusterKicker}>
                {hoverPreview.groups.length} places in this group
              </p>
              <p className={styles.hoverCardClusterCounts}>
                {clusterTypeSummary(hoverPreview.groups, sitesById)}
              </p>
              <ul className={styles.hoverCardClusterList}>
                {hoverPreview.groups.slice(0, 4).map((group) => (
                  <li key={group.id}>{group.label}</li>
                ))}
                {hoverPreview.groups.length > 4 ? (
                  <li className={styles.hoverCardClusterMore}>
                    +{hoverPreview.groups.length - 4} more locations
                  </li>
                ) : null}
              </ul>
              <p className={styles.hoverCardAction}>Click seal to expand cluster</p>
            </div>
          </div>
        )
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
        returnFocusToRef={openerElRef}
        onSelectEntry={select}
        onPrevEntry={onPrevEntry}
        onNextEntry={onNextEntry}
        allSites={sites}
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

      <AtlasGuide
        mode={selected === null ? guideMode : null}
        stepIndex={guideStep}
        onChangeStep={setGuideStep}
        onStartTour={() => {
          setFiltersOpen(false);
          setCreditsOpen(false);
          setSiteChooser(null);
          setHoverPreview(null);
          setGuideStep(0);
          setGuideMode("tour");
        }}
        onBackToOverview={() => {
          setGuideStep(0);
          setGuideMode("overview");
        }}
        onClose={closeGuide}
        returnFocusToRef={guideButtonRef}
      />

    </div>
  );
}
