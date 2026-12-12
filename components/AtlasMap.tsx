"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, MapGeoJSONFeature, Map as MapLibreMap } from "maplibre-gl";
import {
  Map,
  Marker,
  type ErrorEvent,
  type MapLayerMouseEvent,
  type MapEvent,
  type MapSourceDataEvent,
  type MapRef,
  type ViewStateChangeEvent,
} from "@vis.gl/react-maplibre";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import stateLabelData from "@/public/geo/state-labels.json";
import countryLabelData from "@/public/geo/country-labels.json";
import {
  buildSitesGeoJson,
  deriveCatalogue,
  type CatalogueDocument,
  type CatalogueEntry,
  type SiteGroup,
} from "@/lib/catalogue";
import {
  CLUSTER_MAX_EXPANSION_ZOOM,
  MAX_ZOOM,
  REGION_BOUNDS,
  REGION_FIT_PADDING,
  SITE_FOCUS_ZOOM,
  panelOffset,
} from "@/lib/camera";
import {
  buildMapStyle,
  COUNTRIES_SOURCE,
  MODERN_OVERLAY_LAYERS,
  SITES_CLUSTERS_LAYER,
  SITES_POINTS_LAYER,
  SITES_SELECTED_LAYER,
  SITES_SOURCE,
  STATES_FILL_LAYER,
  STATES_SOURCE,
} from "@/lib/map-style";
import {
  CATEGORY_LABEL,
  SITE_CATEGORIES,
  createCountLabelImage,
  createSiteMarkerImage,
  type MarkerVariant,
  type SiteCategory,
} from "@/lib/site-icons";
import { RandomSiteDeck } from "@/lib/random-site";
import { SCALE_WIDTH_PX, scaleLabel } from "@/lib/scale";
import { webglAvailable } from "@/lib/webgl";
import Compass from "./Compass";
import Credits from "./Credits";
import MapControls from "./MapControls";
import MapFailure, { type MapFailureReason } from "./MapFailure";
import PlacePanel, { type SheetMetrics } from "./PlacePanel";
import SiteCategoryIcon from "./SiteCategoryIcon";
import styles from "./AtlasMap.module.css";

type StateLabel = { name: string; label: string; coordinates: [number, number]; minZoom: number };
const STATE_LABELS = stateLabelData as StateLabel[];

/** Nudge country labels whose polygon centroid collides with dense site clusters. */
const COUNTRY_LABEL_OVERRIDES: Readonly<Record<string, [number, number]>> = {
  Bangladesh: [90.45, 23.15],
};
const COUNTRY_LABELS = (
  countryLabelData as { name: string; coordinates: [number, number] }[]
).map((country) => ({
  ...country,
  coordinates: COUNTRY_LABEL_OVERRIDES[country.name] ?? country.coordinates,
}));

type RiverLabel = {
  name: string;
  coordinates: [number, number];
  minZoom: number;
  rotate?: number;
  tier: "primary" | "principal";
};

/** Major river orientation labels anchored directly on the bundled rivers.geojson mid-courses. */
const RIVER_LABELS: readonly RiverLabel[] = [
  { name: "Ganga", coordinates: [80.814, 26.03], minZoom: 3.4, rotate: 8, tier: "primary" },
  { name: "Yamuna", coordinates: [78.306, 27.125], minZoom: 3.6, rotate: 16, tier: "primary" },
  { name: "Narmada", coordinates: [77.639, 22.732], minZoom: 3.4, rotate: -30, tier: "primary" },
  { name: "Indus", coordinates: [69.016, 27.984], minZoom: 3.6, rotate: -44, tier: "principal" },
  { name: "Brahmaputra", coordinates: [92.508, 26.516], minZoom: 3.7, rotate: -22, tier: "principal" },
  { name: "Godavari", coordinates: [78.378, 18.99], minZoom: 4.1, rotate: 10, tier: "principal" },
  { name: "Krishna", coordinates: [75.568, 16.429], minZoom: 4.2, rotate: 15, tier: "principal" },
  { name: "Mahanadi", coordinates: [81.697, 21.63], minZoom: 4.2, rotate: -53, tier: "principal" },
];

const WATERBODY_LABELS: readonly { name: string; coordinates: [number, number] }[] = [
  { name: "Arabian Sea", coordinates: [65.8, 15.2] },
  { name: "Bay of Bengal", coordinates: [88.4, 15.0] },
];

type PeriodFilter = "all" | "gupta" | "regional";

const FILTER_SHORT_LABELS: Readonly<Record<SiteCategory, string>> = {
  temple: "Temples",
  cave: "Caves",
  inscription: "Inscriptions",
  archaeological_site: "Archaeological",
};

const SITE_LABEL_MIN_ZOOM = 5.6;
const MAX_VISIBLE_SITE_LABELS = 40;

/** How long the map may take to start before it is declared failed; slow connections need several seconds. */
const LOAD_TIMEOUT_MS = 30_000;
const STARTUP_SOURCES = [STATES_SOURCE, COUNTRIES_SOURCE];
const PIN_LAYERS = [SITES_SELECTED_LAYER, SITES_POINTS_LAYER, SITES_CLUSTERS_LAYER];
const PIN_HIT_RADIUS_PX = 10;
const INTERACTIVE_LAYERS = [...PIN_LAYERS, STATES_FILL_LAYER];
const VALID_SITE_CATEGORIES = new Set<string>(SITE_CATEGORIES.map((c) => c.id));
const PRESEED_ENTRY_COUNTS = [1, 2, 3, 4, 6] as const;
const MARKER_VARIANTS: readonly MarkerVariant[] = [
  "gupta",
  "regional",
  "selected_gupta",
  "selected_regional",
];

type PinHit = {
  kind: "site" | "cluster";
  feature: MapGeoJSONFeature;
};

function pinLayerPriority(layerId: string): number {
  if (layerId === SITES_SELECTED_LAYER) return 0;
  if (layerId === SITES_POINTS_LAYER) return 1;
  return 2;
}

/**
 * Prefer an exact pixel hit on a site or cluster, then fall back to the nearest rendered
 * pin/cluster within a 20×20px box so badges are forgiving to tap and click.
 */
function findNearestPinHit(
  map: MapLibreMap,
  point: { x: number; y: number },
  exactFeatures: readonly MapGeoJSONFeature[],
): PinHit | null {
  const exactSite = exactFeatures.find(
    (f) => f.layer.id === SITES_SELECTED_LAYER || f.layer.id === SITES_POINTS_LAYER,
  );
  if (exactSite) return { kind: "site", feature: exactSite };

  const exactCluster = exactFeatures.find((f) => f.layer.id === SITES_CLUSTERS_LAYER);
  if (exactCluster) return { kind: "cluster", feature: exactCluster };

  const activePinLayers = PIN_LAYERS.filter((layerId) => Boolean(map.getLayer(layerId)));
  if (activePinLayers.length === 0) return null;

  const candidates = map.queryRenderedFeatures(
    [
      [point.x - PIN_HIT_RADIUS_PX, point.y - PIN_HIT_RADIUS_PX],
      [point.x + PIN_HIT_RADIUS_PX, point.y + PIN_HIT_RADIUS_PX],
    ],
    { layers: activePinLayers },
  );
  if (candidates.length === 0) return null;

  let best: MapGeoJSONFeature | null = null;
  let bestDistSq = Number.POSITIVE_INFINITY;
  let bestPriority = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    let distSq = Number.POSITIVE_INFINITY;
    if (candidate.geometry.type === "Point") {
      const [lng, lat] = candidate.geometry.coordinates;
      const projected = map.project([lng, lat]);
      const dx = projected.x - point.x;
      const dy = projected.y - point.y;
      distSq = dx * dx + dy * dy;
    }
    const priority = pinLayerPriority(candidate.layer.id);
    if (
      !best ||
      distSq < bestDistSq - 0.25 ||
      (Math.abs(distSq - bestDistSq) <= 0.25 && priority < bestPriority)
    ) {
      best = candidate;
      bestDistSq = distSq;
      bestPriority = priority;
    }
  }

  if (!best) return null;
  return {
    kind: best.layer.id === SITES_CLUSTERS_LAYER ? "cluster" : "site",
    feature: best,
  };
}

// Built once: a new style object would make the map re-diff its whole style.
const MAP_STYLE = buildMapStyle();

const INITIAL_VIEW_STATE = {
  bounds: REGION_BOUNDS,
  fitBoundsOptions: { padding: REGION_FIT_PADDING },
};

// MapLibre locates its worker relative to its own module URL, which the bundler relocates, so
// the worker is served from public/vendor (see scripts/copy-maplibre-worker.ts) and set explicitly.
// The library is imported here, not by the React wrapper, so the URL is set before any map exists.
const MAP_LIB = import("maplibre-gl").then((lib) => {
  lib.setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${lib.getVersion()}`);
  return lib;
});

type HoverTip = {
  x: number;
  y: number;
  title: string;
  subtitle?: string;
};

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

  const [selectedCategories, setSelectedCategories] = useState<SiteCategory[]>([]);
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("all");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const hasActiveFilters = selectedCategories.length > 0 || periodFilter !== "all";

  const filterMatchesEntry = useCallback(
    (entry: CatalogueEntry, cats: readonly SiteCategory[], period: PeriodFilter): boolean => {
      if (cats.length > 0 && !cats.includes(entry.category)) return false;
      const isRegional = Boolean(entry.factCheck.commissionLabel);
      if (period === "gupta" && isRegional) return false;
      if (period === "regional" && !isRegional) return false;
      return true;
    },
    [],
  );

  const filteredSites = useMemo(() => {
    if (!hasActiveFilters) return sites;
    return sites.filter((entry) => filterMatchesEntry(entry, selectedCategories, periodFilter));
  }, [filterMatchesEntry, hasActiveFilters, periodFilter, selectedCategories, sites]);

  const filteredSiteIdSet = useMemo(
    () => new Set(filteredSites.map((s) => s.id)),
    [filteredSites],
  );

  const filteredSiteGroups = useMemo<readonly SiteGroup[]>(() => {
    if (!hasActiveFilters) return siteGroups;
    const catSet = selectedCategories.length > 0 ? new Set(selectedCategories) : null;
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
      // Preserve a complex's override category only if it is allowed by the active category filter
      // and matches at least one remaining entry; otherwise derive from the matching entries.
      const keepGroupCategory =
        matchingEntries.length > 1 &&
        (!catSet || catSet.has(group.category)) &&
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
  }, [filteredSiteIdSet, hasActiveFilters, selectedCategories, siteGroups, sitesById]);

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

  const filteredSitesGeoJson = useMemo(
    () => buildSitesGeoJson(filteredSiteGroups),
    [filteredSiteGroups],
  );

  const siteId = searchParams.get("site");
  const selected = siteId ? (sitesById.get(siteId) ?? null) : null;
  const selectedGroup = selected
    ? (filteredGroupByEntryId.get(selected.id) ?? groupByEntryId.get(selected.id) ?? null)
    : null;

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

  const [showModernBorders, setShowModernBorders] = useState(true);
  const [activePopover, setActivePopover] = useState<"settings" | "credits" | null>(null);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  if (!selected && sheetExpanded) {
    setSheetExpanded(false);
  }
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);
  const [cursor, setCursor] = useState<string>("");
  const [liveStatus, setLiveStatus] = useState<string>("");
  const [visibleSiteLabels, setVisibleSiteLabels] = useState<
    readonly { id: string; label: string; coordinates: [number, number]; isSelected: boolean }[]
  >([]);

  const mapRef = useRef<MapRef>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const scaleLabelRef = useRef<HTMLSpanElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const settingsCloseRef = useRef<HTMLButtonElement>(null);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const settingsTitleId = useId();
  const settingsPopoverId = useId();
  const filterStripId = useId();
  const hoveredState = useRef<number | null>(null);
  // Scope map lifecycle tracking to the actual MapLibre instance so Next.js <Activity> hide/show
  // cleanly re-initializes icons, sources, and filters when @vis.gl/react-maplibre recreates the map.
  const revealedMapRef = useRef<MapLibreMap | null>(null);
  const seededMapRef = useRef<MapLibreMap | null>(null);
  const loadedSources = useRef(new Set<string>());
  const registeredIcons = useRef(new Set<string>());
  const randomDeckRef = useRef<RandomSiteDeck | null>(null);
  const nextFocusResetZoom = useRef(false);
  const keepControlFocusRef = useRef(false);

  // Callbacks handed to the map (onSourceData, onResize) outlive a render, so they read latest values here.
  const selectedRef = useRef<CatalogueEntry | null>(selected);
  const selectedGroupIdRef = useRef<string>(selectedGroup?.id ?? "");
  const showModernBordersRef = useRef(showModernBorders);
  const activePopoverRef = useRef(activePopover);
  const mobileFiltersOpenRef = useRef(mobileFiltersOpen);
  const sitesGeoJsonRef = useRef(filteredSitesGeoJson);
  const filteredGroupByIdRef = useRef(filteredGroupById);
  const siteCountRef = useRef(sites.length);
  const versionHashRef = useRef(versionHash);
  useEffect(() => {
    selectedRef.current = selected;
    selectedGroupIdRef.current = selectedGroup?.id ?? "";
  }, [selected, selectedGroup]);
  useEffect(() => {
    showModernBordersRef.current = showModernBorders;
  }, [showModernBorders]);
  useEffect(() => {
    activePopoverRef.current = activePopover;
    if (activePopover === "settings") settingsCloseRef.current?.focus();
  }, [activePopover]);
  useEffect(() => {
    mobileFiltersOpenRef.current = mobileFiltersOpen;
  }, [mobileFiltersOpen]);
  useEffect(() => {
    sitesGeoJsonRef.current = filteredSitesGeoJson;
    filteredGroupByIdRef.current = filteredGroupById;
    siteCountRef.current = sites.length;
  }, [filteredSitesGeoJson, filteredGroupById, sites.length]);
  useEffect(() => {
    versionHashRef.current = versionHash;
  }, [versionHash]);
  useEffect(() => {
    randomDeckRef.current = new RandomSiteDeck(filteredSiteGroups);
  }, [filteredSiteGroups]);

  const [failure, setFailure] = useState<MapFailureReason | null>(() =>
    webglAvailable() ? null : "webgl",
  );

  useEffect(() => {
    if (failure) return;
    // Reset per-instance lifecycle tracking on mount / Activity reactivation so a newly created
    // MapLibre instance never inherits stale readiness from a previously destroyed instance.
    revealedMapRef.current = null;
    seededMapRef.current = null;
    loadedSources.current = new Set<string>();
    const timer = window.setTimeout(() => {
      if (!revealedMapRef.current) setFailure("load");
    }, LOAD_TIMEOUT_MS);
    return () => {
      window.clearTimeout(timer);
      revealedMapRef.current = null;
      seededMapRef.current = null;
      loadedSources.current = new Set<string>();
    };
  }, [failure]);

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

    // Immediate freshness check when mounting or reactivating from hidden Activity state.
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
    if (
      event.target === null ||
      (typeof sourceId === "string" && (STARTUP_SOURCES.includes(sourceId) || sourceId === "ocean"))
    ) {
      setFailure("load");
    }
  }, []);

  const select = useCallback((id: string | null) => {
    if (!id) setSheetExpanded(false);
    else setMobileFiltersOpen(false);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("site", id);
    else url.searchParams.delete("site");
    // Next.js routes history.replaceState through its router, so useSearchParams updates.
    window.history.replaceState(null, "", url);
  }, []);

  /** Reconcile an open selection when filters change so panel, complex list, and pins stay unified. */
  const reconcileSelectionWithFilters = useCallback(
    (nextCats: readonly SiteCategory[], nextPeriod: PeriodFilter) => {
      const current = selectedRef.current;
      if (!current) return;
      if (filterMatchesEntry(current, nextCats, nextPeriod)) return;
      const fullGroup = groupByEntryId.get(current.id);
      if (fullGroup) {
        const replacement = fullGroup.entryIds
          .map((id) => sitesById.get(id))
          .find((entry): entry is CatalogueEntry =>
            Boolean(entry && filterMatchesEntry(entry, nextCats, nextPeriod)),
          );
        if (replacement) {
          select(replacement.id);
          return;
        }
      }
      select(null);
    },
    [filterMatchesEntry, groupByEntryId, select, sitesById],
  );

  const toggleCategoryFilter = useCallback(
    (cat: SiteCategory) => {
      const nextCats = selectedCategories.includes(cat)
        ? selectedCategories.filter((item) => item !== cat)
        : [...selectedCategories, cat];
      setSelectedCategories(nextCats);
      reconcileSelectionWithFilters(nextCats, periodFilter);
    },
    [periodFilter, reconcileSelectionWithFilters, selectedCategories],
  );

  const togglePeriodFilter = useCallback(
    (period: "gupta" | "regional") => {
      const nextPeriod: PeriodFilter = periodFilter === period ? "all" : period;
      setPeriodFilter(nextPeriod);
      reconcileSelectionWithFilters(selectedCategories, nextPeriod);
    },
    [periodFilter, reconcileSelectionWithFilters, selectedCategories],
  );

  const clearFilters = useCallback(() => {
    setSelectedCategories([]);
    setPeriodFilter("all");
  }, []);

  const showWholeRegion = useCallback(() => {
    select(null);
    mapRef.current?.fitBounds(REGION_BOUNDS, { padding: REGION_FIT_PADDING });
  }, [select]);

  const focusSite = useCallback((entry: CatalogueEntry, options?: { resetZoom?: boolean }) => {
    const map = mapRef.current;
    if (!map || !entry.coordinates) return;
    // Random jumps land at a consistent local-context zoom instead of inheriting a tight close-up.
    const zoom = options?.resetZoom ? SITE_FOCUS_ZOOM : Math.max(map.getZoom(), SITE_FOCUS_ZOOM);

    // Centre the selected site in the part of the map left visible beside/above the panel.
    const [offsetX, offsetY] = panelOffset(window.innerWidth, window.innerHeight);
    const scale = 2 ** (zoom - map.getZoom());
    const point = map.project(entry.coordinates);
    const center = map.unproject([point.x - offsetX / scale, point.y - offsetY / scale]);
    map.flyTo({ center, zoom });
  }, []);

  const openRandomSite = useCallback(() => {
    if (!randomDeckRef.current) randomDeckRef.current = new RandomSiteDeck(filteredSiteGroups);
    const nextId = randomDeckRef.current.nextEntryId(selectedGroupIdRef.current || null);
    if (!nextId || nextId === selectedRef.current?.id) return;
    const entry = sitesById.get(nextId);
    setActivePopover(null);
    setMobileFiltersOpen(false);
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

  const handleSheetMetricsChange = useCallback(
    ({ heightCss, dragging, coversControls }: SheetMetrics) => {
      const root = rootRef.current;
      if (root) {
        if (heightCss) root.style.setProperty("--sheet-live-height", heightCss);
        else root.style.removeProperty("--sheet-live-height");
        root.dataset.sheetDragging = String(dragging);
      }
      setSheetExpanded(coversControls);
      if (coversControls) {
        setActivePopover(null);
        setMobileFiltersOpen(false);
      }
    },
    [],
  );

  const closeSettings = useCallback(() => {
    setActivePopover(null);
    settingsButtonRef.current?.focus();
  }, []);

  // Keep the MapLibre selected-site highlight layer in sync with the active site group.
  const applySelectionFilter = useCallback((groupId: string) => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    if (map.getLayer(SITES_SELECTED_LAYER)) {
      map.setFilter(SITES_SELECTED_LAYER, ["==", ["get", "groupId"], groupId]);
    }
  }, []);

  // Keep modern political layers' visibility in sync with the Modern borders toggle.
  const applyModernBorderVisibility = useCallback((visible: boolean) => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const value = visible ? "visible" : "none";
    for (const layerId of MODERN_OVERLAY_LAYERS) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, "visibility", value);
      }
    }
    if (!visible && hoveredState.current !== null) {
      map.setFeatureState({ source: STATES_SOURCE, id: hoveredState.current }, { hover: false });
      hoveredState.current = null;
    }
  }, []);

  // Push live (and filtered) catalogue GeoJSON into MapLibre whenever the source is ready or data changes.
  const applySitesGeoJson = useCallback((geoJson: typeof filteredSitesGeoJson) => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const source = map.getSource(SITES_SOURCE) as GeoJSONSource | undefined;
    source?.setData(geoJson);
  }, []);

  useEffect(() => {
    applySitesGeoJson(filteredSitesGeoJson);
  }, [filteredSitesGeoJson, applySitesGeoJson]);

  // Clear `?site=` if a previously open site was deleted in a live update.
  useEffect(() => {
    if (siteId && !sitesById.has(siteId)) {
      const url = new URL(window.location.href);
      url.searchParams.delete("site");
      window.history.replaceState(null, "", url);
    }
  }, [siteId, sitesById]);

  useEffect(() => {
    applySelectionFilter(selectedGroup?.id ?? "");
    if (selected?.coordinates) {
      const resetZoom = nextFocusResetZoom.current;
      nextFocusResetZoom.current = false;
      focusSite(selected, { resetZoom });
    }
  }, [selected, selectedGroup, focusSite, applySelectionFilter]);

  useEffect(() => {
    applyModernBorderVisibility(showModernBorders);
  }, [showModernBorders, applyModernBorderVisibility]);

  const lastPanelOffset = useRef(panelOffset(window.innerWidth, window.innerHeight));
  const onMapResize = useCallback(() => {
    const offset = panelOffset(window.innerWidth, window.innerHeight);
    if (offset[0] === lastPanelOffset.current[0] && offset[1] === lastPanelOffset.current[1]) return;
    lastPanelOffset.current = offset;
    if (selectedRef.current?.coordinates) focusSite(selectedRef.current);
  }, [focusSite]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (activePopoverRef.current !== null) {
        setActivePopover(null);
        return;
      }
      if (mobileFiltersOpenRef.current) {
        setMobileFiltersOpen(false);
        filterTriggerRef.current?.focus();
        return;
      }
      select(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [select]);

  const syncZoom = useCallback((zoom: number) => {
    const root = rootRef.current;
    if (!root) return;
    root.style.setProperty("--zoom", zoom.toFixed(2));
  }, []);

  const syncScale = useCallback((latitude: number, zoom: number) => {
    if (scaleLabelRef.current) scaleLabelRef.current.textContent = scaleLabel(latitude, zoom);
  }, []);

  // Compute non-overlapping site name labels strictly for individually rendered (unclustered) pins.
  const syncSiteLabels = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const zoom = map.getZoom();
    const selGroupId = selectedGroupIdRef.current;

    if (zoom < SITE_LABEL_MIN_ZOOM && !selGroupId) {
      setVisibleSiteLabels((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const activeUnclusteredLayers = [SITES_SELECTED_LAYER, SITES_POINTS_LAYER].filter((id) =>
      Boolean(map.getLayer(id)),
    );
    if (activeUnclusteredLayers.length === 0) return;

    const renderedPins = map.queryRenderedFeatures({ layers: activeUnclusteredLayers });
    const groupLookup = filteredGroupByIdRef.current;
    const seen = new Set<string>();
    const candidates: SiteGroup[] = [];
    const markerBoxes: { left: number; right: number; top: number; bottom: number; ownerId: string }[] = [];

    for (const feature of renderedPins) {
      const groupId = String(feature.properties?.groupId ?? "");
      if (!groupId || seen.has(groupId)) continue;
      seen.add(groupId);
      const group = groupLookup.get(groupId);
      if (!group) continue;
      const pt = map.project(group.coordinates);
      markerBoxes.push({
        left: pt.x - 16,
        right: pt.x + 16,
        top: pt.y - 16,
        bottom: pt.y + 16,
        ownerId: group.id,
      });
      if (zoom < SITE_LABEL_MIN_ZOOM && group.id !== selGroupId) continue;
      candidates.push(group);
    }

    // Also avoid placing labels directly over rendered cluster circles.
    if (map.getLayer(SITES_CLUSTERS_LAYER)) {
      const renderedClusters = map.queryRenderedFeatures({ layers: [SITES_CLUSTERS_LAYER] });
      for (const cluster of renderedClusters) {
        if (cluster.geometry.type !== "Point") continue;
        const pt = map.project(cluster.geometry.coordinates as [number, number]);
        markerBoxes.push({
          left: pt.x - 22,
          right: pt.x + 22,
          top: pt.y - 22,
          bottom: pt.y + 22,
          ownerId: "__cluster__",
        });
      }
    }

    if (candidates.length === 0) {
      setVisibleSiteLabels((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    candidates.sort((a, b) => {
      if (a.id === selGroupId) return -1;
      if (b.id === selGroupId) return 1;
      if (a.entryIds.length !== b.entryIds.length) return b.entryIds.length - a.entryIds.length;
      if (a.isUnesco !== b.isUnesco) return a.isUnesco ? -1 : 1;
      return a.label.localeCompare(b.label);
    });

    const placedBoxes: { left: number; right: number; top: number; bottom: number }[] = [];
    const next: { id: string; label: string; coordinates: [number, number]; isSelected: boolean }[] = [];

    const boxesOverlap = (
      a: { left: number; right: number; top: number; bottom: number },
      b: { left: number; right: number; top: number; bottom: number },
    ) => !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);

    for (const g of candidates) {
      if (next.length >= MAX_VISIBLE_SITE_LABELS) break;
      const pt = map.project(g.coordinates);
      const isSelected = g.id === selGroupId;
      // Preserve the full monument name for the selected site (wraps up to 2 lines cleanly).
      const displayLabel = !isSelected && g.label.length > 30 ? `${g.label.slice(0, 29)}…` : g.label;
      const approxWidth = isSelected
        ? Math.min(displayLabel.length * 7.2 + 18, 220)
        : Math.min(displayLabel.length * 6.4 + 14, 185);
      const approxHeight = isSelected && displayLabel.length > 26 ? 40 : 24;
      const halfW = approxWidth / 2;
      const box = {
        left: pt.x - halfW - 4,
        right: pt.x + halfW + 4,
        top: pt.y + 14,
        bottom: pt.y + 14 + approxHeight,
      };
      const overlapsLabel = placedBoxes.some((b) => boxesOverlap(box, b));
      const overlapsOtherPin = markerBoxes.some(
        (m) => m.ownerId !== g.id && boxesOverlap(box, m),
      );
      if ((overlapsLabel || overlapsOtherPin) && !isSelected) continue;
      placedBoxes.push(box);
      next.push({
        id: g.id,
        label: displayLabel,
        coordinates: g.coordinates,
        isSelected,
      });
    }

    setVisibleSiteLabels((prev) => {
      if (
        prev.length === next.length &&
        prev.every(
          (item, i) =>
            item.id === next[i].id &&
            item.isSelected === next[i].isSelected &&
            item.label === next[i].label &&
            item.coordinates[0] === next[i].coordinates[0] &&
            item.coordinates[1] === next[i].coordinates[1],
        )
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    // Re-evaluate visible site labels when filters or selection change without calling setState synchronously.
    const raf = window.requestAnimationFrame(() => syncSiteLabels());
    return () => window.cancelAnimationFrame(raf);
  }, [filteredSiteGroups, selectedGroup, syncSiteLabels]);

  // Register crisp 2× canvas icons for cluster counts (`count-light-<n>`) and site
  // category badges (`site-<category>-<gupta|regional|selected_gupta|selected_regional>-<count>`)
  // per MapLibre instance, then re-render once Source Sans 3 loads so embedded numerals use the webfont.
  const ensureMapIcons = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map || seededMapRef.current === map) return;
    seededMapRef.current = map;
    registeredIcons.current = new Set<string>();

    const addMapIcon = (id: string) => {
      const countMatch = id.match(/^count-(light|dark)-(.+)$/);
      if (countMatch) {
        const tone = countMatch[1] as "light" | "dark";
        const img = createCountLabelImage(countMatch[2], tone);
        if (!img) return;
        if (map.hasImage(id)) map.updateImage(id, img);
        else map.addImage(id, img, { pixelRatio: 2 });
        registeredIcons.current.add(id);
        return;
      }

      const siteMatch = id.match(/^site-([a-z_]+)-(gupta|regional|selected_gupta|selected_regional)-(\d+)$/);
      if (siteMatch && VALID_SITE_CATEGORIES.has(siteMatch[1])) {
        const category = siteMatch[1] as SiteCategory;
        const variant = siteMatch[2] as MarkerVariant;
        const entryCount = Number(siteMatch[3]);
        const img = createSiteMarkerImage(category, variant, entryCount);
        if (!img) return;
        if (map.hasImage(id)) map.updateImage(id, img);
        else map.addImage(id, img, { pixelRatio: 2 });
        registeredIcons.current.add(id);
      }
    };

    const maxPreseed = Math.max(129, siteCountRef.current);
    for (let n = 2; n <= maxPreseed; n++) addMapIcon(`count-light-${n}`);
    for (const { id: category } of SITE_CATEGORIES) {
      for (const variant of MARKER_VARIANTS) {
        for (const count of PRESEED_ENTRY_COUNTS) {
          addMapIcon(`site-${category}-${variant}-${count}`);
        }
      }
    }

    map.on("styleimagemissing", (ev) => {
      addMapIcon(ev.id);
    });

    document.fonts.ready.then(() => {
      if (seededMapRef.current !== map || mapRef.current?.getMap() !== map) return;
      for (const id of registeredIcons.current) addMapIcon(id);
    });
  }, []);

  const onMapLoad = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (map && revealedMapRef.current !== map) {
      loadedSources.current = new Set<string>();
    }
    ensureMapIcons();
    applySitesGeoJson(sitesGeoJsonRef.current);
    applyModernBorderVisibility(showModernBordersRef.current);
    applySelectionFilter(selectedGroupIdRef.current);
    map?.resize();
  }, [ensureMapIcons, applySitesGeoJson, applyModernBorderVisibility, applySelectionFilter]);

  const onMove = useCallback(
    (event: ViewStateChangeEvent) => {
      syncZoom(event.viewState.zoom);
      syncScale(event.viewState.latitude, event.viewState.zoom);
      rootRef.current?.style.setProperty("--bearing", `${-event.viewState.bearing}deg`);
      setHoverTip(null);
    },
    [syncZoom, syncScale],
  );

  const onSourceData = useCallback(
    (event: MapSourceDataEvent) => {
      const map = event.target;
      if (revealedMapRef.current === map || !event.isSourceLoaded || !STARTUP_SOURCES.includes(event.sourceId)) return;
      loadedSources.current.add(event.sourceId);
      if (loadedSources.current.size < STARTUP_SOURCES.length) return;
      revealedMapRef.current = map;

      syncZoom(map.getZoom());
      syncScale(map.getCenter().lat, map.getZoom());
      applySitesGeoJson(sitesGeoJsonRef.current);
      applyModernBorderVisibility(showModernBordersRef.current);
      applySelectionFilter(selectedGroupIdRef.current);
      syncSiteLabels();
      if (selectedRef.current?.coordinates) focusSite(selectedRef.current);
    },
    [
      syncZoom,
      syncScale,
      focusSite,
      syncSiteLabels,
      applySitesGeoJson,
      applyModernBorderVisibility,
      applySelectionFilter,
    ],
  );

  const setHover = useCallback((event: MapEvent, id: number | null) => {
    if (id === hoveredState.current) return;
    const map = event.target;
    if (hoveredState.current !== null) {
      map.setFeatureState({ source: STATES_SOURCE, id: hoveredState.current }, { hover: false });
    }
    if (id !== null) map.setFeatureState({ source: STATES_SOURCE, id }, { hover: true });
    hoveredState.current = id;
  }, []);

  const onMouseMove = useCallback(
    (event: MapLayerMouseEvent) => {
      const features = event.features ?? [];
      const hit = findNearestPinHit(event.target, event.point, features);

      if (hit?.kind === "site") {
        setHover(event, null);
        setCursor("pointer");
        const props = hit.feature.properties ?? {};
        const count = Number(props.entryCount ?? 1);
        const isNonGupta = Boolean(props.isNonGupta);
        const rawCategory = String(props.category ?? "");
        const categoryLabel = VALID_SITE_CATEGORIES.has(rawCategory)
          ? CATEGORY_LABEL[rawCategory as SiteCategory]
          : null;
        const parts: string[] = [];
        if (categoryLabel) parts.push(categoryLabel);
        if (count > 1) parts.push(`${count} entries`);
        if (isNonGupta) parts.push("regional / later");
        setHoverTip({
          x: event.point.x,
          y: event.point.y,
          title: String(props.label ?? ""),
          subtitle: parts.length > 0 ? parts.join(" · ") : undefined,
        });
        return;
      }

      if (hit?.kind === "cluster") {
        setHover(event, null);
        setCursor("pointer");
        const total = Number(hit.feature.properties?.entryTotal ?? hit.feature.properties?.point_count ?? 0);
        const locs = Number(hit.feature.properties?.point_count ?? 0);
        setHoverTip({
          x: event.point.x,
          y: event.point.y,
          title: `${total} catalogue entries`,
          subtitle: `${locs} locations · click to zoom`,
        });
        return;
      }

      setCursor("");
      setHoverTip(null);

      if (showModernBordersRef.current) {
        const stateHit = features.find((f) => f.layer.id === STATES_FILL_LAYER);
        const id = stateHit?.id;
        setHover(event, typeof id === "number" ? id : null);
      } else {
        setHover(event, null);
      }
    },
    [setHover],
  );

  const onMouseLeave = useCallback(
    (event: MapLayerMouseEvent) => {
      setHover(event, null);
      setHoverTip(null);
      setCursor("");
    },
    [setHover],
  );

  const onMapClick = useCallback(
    (event: MapLayerMouseEvent) => {
      setHoverTip(null);
      const hit = findNearestPinHit(event.target, event.point, event.features ?? []);
      const hadPopover = activePopoverRef.current !== null || mobileFiltersOpenRef.current;
      if (activePopoverRef.current !== null) setActivePopover(null);
      if (mobileFiltersOpenRef.current) setMobileFiltersOpen(false);

      if (hit?.kind === "site") {
        const entryId = String(hit.feature.properties?.primaryEntryId ?? "");
        const groupId = String(hit.feature.properties?.groupId ?? "");
        if (entryId) {
          // Clicking an already-open single-entry site closes it; complexes stay open or select primary.
          if (selectedGroupIdRef.current === groupId && Number(hit.feature.properties?.entryCount ?? 1) === 1) {
            select(null);
          } else {
            select(entryId);
          }
        }
        return;
      }

      if (hit?.kind === "cluster") {
        const map = mapRef.current?.getMap();
        const clusterId = hit.feature.properties?.cluster_id;
        const geometry = hit.feature.geometry;
        if (map && typeof clusterId === "number" && geometry.type === "Point") {
          const source = map.getSource(SITES_SOURCE) as GeoJSONSource | undefined;
          const [lng, lat] = geometry.coordinates;
          source
            ?.getClusterExpansionZoom(clusterId)
            .then((expansionZoom) => {
              const targetZoom = Math.min(
                Math.max(expansionZoom + 0.5, map.getZoom() + 1.5),
                CLUSTER_MAX_EXPANSION_ZOOM,
              );
              map.easeTo({ center: [lng, lat], zoom: targetZoom, duration: 450 });
            })
            .catch(() => {
              map.easeTo({
                center: [lng, lat],
                zoom: Math.min(map.getZoom() + 2, CLUSTER_MAX_EXPANSION_ZOOM),
                duration: 450,
              });
            });
        }
        return;
      }

      if (hadPopover) return;
      select(null);
    },
    [select],
  );

  const stateLabels = useMemo(
    () =>
      STATE_LABELS.map((state) => (
        <Marker
          key={state.name}
          longitude={state.coordinates[0]}
          latitude={state.coordinates[1]}
          anchor="center"
          style={{ pointerEvents: "none" }}
        >
          <span
            className={styles.stateLabel}
            data-map-label
            aria-hidden="true"
            style={{ "--min-zoom": state.minZoom } as React.CSSProperties}
          >
            {state.label}
          </span>
        </Marker>
      )),
    [],
  );

  const countryLabels = useMemo(
    () =>
      COUNTRY_LABELS.map((country) => (
        <Marker
          key={country.name}
          longitude={country.coordinates[0]}
          latitude={country.coordinates[1]}
          anchor="center"
          style={{ pointerEvents: "none" }}
        >
          <span className={styles.countryLabel} data-map-label aria-hidden="true">
            {country.name}
          </span>
        </Marker>
      )),
    [],
  );

  const riverLabels = useMemo(
    () =>
      RIVER_LABELS.map((river) => (
        <Marker
          key={river.name}
          longitude={river.coordinates[0]}
          latitude={river.coordinates[1]}
          anchor="center"
          offset={[0, -9]}
          style={{ pointerEvents: "none" }}
        >
          <span
            className={styles.riverLabel}
            data-tier={river.tier}
            aria-hidden="true"
            style={
              {
                "--min-zoom": river.minZoom,
                "--river-rotate": `${river.rotate ?? 0}deg`,
              } as React.CSSProperties
            }
          >
            {river.name}
          </span>
        </Marker>
      )),
    [],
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

  const onMoveEnd = useCallback(() => {
    syncSiteLabels();
  }, [syncSiteLabels]);

  const settingsOpen = activePopover === "settings";
  const creditsOpen = activePopover === "credits";

  if (failure) return <MapFailure reason={failure} />;

  return (
    <div
      ref={rootRef}
      className={styles.root}
      data-panel-open={selected !== null}
      data-sheet-expanded={selected !== null && sheetExpanded}
      style={{ "--controls-width": `${SCALE_WIDTH_PX}px` } as React.CSSProperties}
    >
      <Map
        ref={mapRef}
        mapLib={MAP_LIB}
        mapStyle={MAP_STYLE}
        initialViewState={INITIAL_VIEW_STATE}
        maxZoom={MAX_ZOOM}
        cursor={cursor}
        dragRotate
        touchPitch={false}
        maxPitch={0}
        attributionControl={false}
        interactiveLayerIds={INTERACTIVE_LAYERS}
        onLoad={onMapLoad}
        onStyleData={ensureMapIcons}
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
        {showModernBorders ? stateLabels : null}
        {showModernBorders ? countryLabels : null}
        {waterbodyLabels}
        {riverLabels}
        {visibleSiteLabels.map((item) => (
          <Marker
            key={item.id}
            longitude={item.coordinates[0]}
            latitude={item.coordinates[1]}
            anchor="top"
            offset={[0, 16]}
            style={{ pointerEvents: "none" }}
          >
            <span
              className={styles.siteLabel}
              data-selected={item.isSelected || undefined}
              aria-hidden="true"
            >
              {item.label}
            </span>
          </Marker>
        ))}
      </Map>

      {/* Compact on-map filter strip for the four monument types and period scope */}
      <nav
        className={styles.filterStripWrap}
        aria-label="Filter sites"
        inert={selected !== null && sheetExpanded}
      >
        <button
          ref={filterTriggerRef}
          type="button"
          className={styles.filterMobileTrigger}
          aria-expanded={mobileFiltersOpen}
          aria-controls={mobileFiltersOpen ? filterStripId : undefined}
          onClick={() => setMobileFiltersOpen((open) => !open)}
        >
          <svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true">
            <path
              d="M2.5 4h13l-5 5.6v4.4l-3-1.4V9.6L2.5 4Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </svg>
          <span>
            {hasActiveFilters
              ? `Filtered · ${filteredSites.length}/${sites.length}`
              : `Filter (${sites.length})`}
          </span>
        </button>

        <div id={filterStripId} className={styles.filterStrip} data-mobile-open={mobileFiltersOpen}>
          <div className={styles.filterGroup} role="group" aria-label="Site types">
            {SITE_CATEGORIES.map(({ id, label }) => {
              const active = selectedCategories.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  className={styles.filterChip}
                  aria-pressed={active}
                  title={label}
                  onClick={() => toggleCategoryFilter(id)}
                >
                  <SiteCategoryIcon
                    category={id}
                    variant={periodFilter === "regional" ? "regional" : "gupta"}
                    size={18}
                    className={styles.filterChipIcon}
                  />
                  <span>{FILTER_SHORT_LABELS[id]}</span>
                  {active ? (
                    <span className={styles.filterCheck} aria-hidden="true">
                      ✓
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <span className={styles.filterDivider} aria-hidden="true" />

          <div className={styles.filterGroup} role="group" aria-label="Historical period">
            <button
              type="button"
              className={styles.filterPeriodChip}
              aria-pressed={periodFilter === "gupta"}
              onClick={() => togglePeriodFilter("gupta")}
            >
              <span className={styles.periodDot} style={{ background: "var(--geru)" }} aria-hidden="true" />
              Gupta
            </button>
            <button
              type="button"
              className={styles.filterPeriodChip}
              aria-pressed={periodFilter === "regional"}
              onClick={() => togglePeriodFilter("regional")}
            >
              <span className={styles.periodDot} style={{ background: "var(--lapis-river)" }} aria-hidden="true" />
              Regional
            </button>
          </div>

          {hasActiveFilters ? (
            <>
              <span className={styles.filterDivider} aria-hidden="true" />
              <span className={styles.filterCount}>
                {filteredSites.length}/{sites.length}
              </span>
              <button
                type="button"
                className={styles.filterReset}
                onClick={clearFilters}
                aria-label="Clear site filters"
              >
                Reset
              </button>
            </>
          ) : null}
        </div>
      </nav>

      {hoverTip ? (
        <div
          className={styles.tooltip}
          style={{ left: hoverTip.x, top: hoverTip.y }}
          role="presentation"
        >
          <span className={styles.tooltipTitle}>{hoverTip.title}</span>
          {hoverTip.subtitle ? (
            <span className={styles.tooltipSubtitle}>{hoverTip.subtitle}</span>
          ) : null}
        </div>
      ) : null}

      <MapControls
        onZoomIn={() => mapRef.current?.zoomIn()}
        onZoomOut={() => mapRef.current?.zoomOut()}
        onReset={showWholeRegion}
        scaleLabelRef={scaleLabelRef}
      />

      <Compass onReset={() => mapRef.current?.resetNorth()} />

      <div className={styles.bottomBar}>
        <button
          type="button"
          className={styles.randomButton}
          disabled={filteredSiteGroups.length === 0}
          onClick={openRandomSite}
          aria-label="Visit a random site"
          title="Visit a random site"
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
          <span className={styles.randomLabel}>Visit a random site</span>
        </button>

        <div className={styles.popoverAnchor}>
          {settingsOpen ? (
            <div
              id={settingsPopoverId}
              role="dialog"
              aria-labelledby={settingsTitleId}
              className={styles.settingsPopover}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.stopPropagation();
                closeSettings();
              }}
            >
              <div className={styles.creditsHeader}>
                <h2 id={settingsTitleId} className={styles.creditsTitle}>
                  Map settings
                </h2>
                <button
                  ref={settingsCloseRef}
                  type="button"
                  className={styles.creditsClose}
                  onClick={closeSettings}
                  aria-label="Close map settings"
                  title="Close map settings"
                >
                  <svg
            className={styles.randomDice}
            viewBox="0 0 20 20"
            width="18"
            height="18"
            aria-hidden="true"
          >
                    <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" fill="none" />
                  </svg>
                </button>
              </div>

              <div className={styles.settingsList}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showModernBorders}
                  className={styles.settingRow}
                  onClick={() => setShowModernBorders((prev) => !prev)}
                >
                  <span className={styles.settingLabel}>Show modern borders</span>
                  <span className={styles.switchTrack} aria-hidden="true">
                    <span className={styles.switchThumb} />
                  </span>
                </button>
                <a href="/admin" className={styles.settingLink}>
                  <span>Curator studio</span>
                  <span aria-hidden="true">↗</span>
                </a>
              </div>
            </div>
          ) : null}

          <button
            ref={settingsButtonRef}
            type="button"
            className={styles.creditsButton}
            aria-label="Map settings"
            title="Map settings"
            aria-expanded={settingsOpen}
            aria-controls={settingsOpen ? settingsPopoverId : undefined}
            onClick={() => setActivePopover((current) => (current === "settings" ? null : "settings"))}
          >
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
            </svg>
          </button>
        </div>

        <Credits
          open={creditsOpen}
          onOpenChange={(isOpen) => setActivePopover(isOpen ? "credits" : null)}
        />
      </div>

      <p className={styles.srOnly} role="status" aria-live="polite">
        {liveStatus}
      </p>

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
    </div>
  );
}
