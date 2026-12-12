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
  deriveCatalogue,
  type CatalogueDocument,
  type CatalogueEntry,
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

/** How long the map may take to start before it is declared failed; slow connections need several seconds. */
const LOAD_TIMEOUT_MS = 30_000;
const STARTUP_SOURCES = [STATES_SOURCE, COUNTRIES_SOURCE];
const SURFACE_SOURCES = [...STARTUP_SOURCES, "land", "ocean"];
const SURFACE_LAYERS = [STATES_FILL_LAYER, "countries-fill", "countries-base", "land", "ocean"];
const PIN_LAYERS = [SITES_SELECTED_LAYER, SITES_POINTS_LAYER, SITES_CLUSTERS_LAYER];
const PIN_HIT_RADIUS_PX = 10;
const INTERACTIVE_LAYERS = [...PIN_LAYERS, STATES_FILL_LAYER];
const VALID_SITE_CATEGORIES = new Set<string>(SITE_CATEGORIES.map((c) => c.id));
const PRESEED_ENTRY_COUNTS = [1, 2, 3, 4, 6] as const;
const MARKER_VARIANTS: readonly MarkerVariant[] = ["gupta", "regional", "selected"];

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
    siteIndexById,
    sectionsById,
    sourcesByCode,
    siteGroups,
    groupByEntryId,
    groupTabLabels,
    sitesGeoJson,
  } = derived;

  const siteId = searchParams.get("site");
  const selected = siteId ? (sitesById.get(siteId) ?? null) : null;
  const selectedGroup = selected ? (groupByEntryId.get(selected.id) ?? null) : null;
  const selectedIndex = selected ? (siteIndexById.get(selected.id) ?? 0) : -1;

  const siblings = useMemo<readonly CatalogueEntry[]>(() => {
    if (!selected) return [];
    if (!selectedGroup) return [selected];
    return selectedGroup.entryIds
      .map((id) => sitesById.get(id))
      .filter((item): item is CatalogueEntry => Boolean(item));
  }, [selected, selectedGroup, sitesById]);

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

  const mapRef = useRef<MapRef>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const scaleLabelRef = useRef<HTMLSpanElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const settingsCloseRef = useRef<HTMLButtonElement>(null);
  const settingsTitleId = useId();
  const settingsPopoverId = useId();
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
  const sitesGeoJsonRef = useRef(sitesGeoJson);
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
    sitesGeoJsonRef.current = sitesGeoJson;
    siteCountRef.current = sites.length;
  }, [sitesGeoJson, sites.length]);
  useEffect(() => {
    versionHashRef.current = versionHash;
  }, [versionHash]);
  useEffect(() => {
    randomDeckRef.current = new RandomSiteDeck(siteGroups);
  }, [siteGroups]);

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
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("site", id);
    else url.searchParams.delete("site");
    // Next.js routes history.replaceState through its router, so useSearchParams updates.
    window.history.replaceState(null, "", url);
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
    if (!randomDeckRef.current) randomDeckRef.current = new RandomSiteDeck(siteGroups);
    const nextId = randomDeckRef.current.nextEntryId(selectedGroupIdRef.current || null);
    if (!nextId) return;
    const entry = sitesById.get(nextId);
    setActivePopover(null);
    nextFocusResetZoom.current = true;
    keepControlFocusRef.current = true;
    if (entry) setLiveStatus(`Opened random site: ${entry.name}`);
    select(nextId);
  }, [select, siteGroups, sitesById]);

  const stepEntry = useCallback(
    (delta: -1 | 1) => {
      if (sites.length === 0) return;
      const current = selectedRef.current;
      const currentIndex = current ? (siteIndexById.get(current.id) ?? 0) : 0;
      const nextIndex = (currentIndex + delta + sites.length) % sites.length;
      const nextEntry = sites[nextIndex];
      if (nextEntry) select(nextEntry.id);
    },
    [select, siteIndexById, sites],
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
      if (coversControls) setActivePopover(null);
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

  // Push live catalogue GeoJSON into MapLibre whenever the source is ready or data changes.
  const applySitesGeoJson = useCallback((geoJson: typeof sitesGeoJson) => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const source = map.getSource(SITES_SOURCE) as GeoJSONSource | undefined;
    source?.setData(geoJson);
  }, []);

  useEffect(() => {
    applySitesGeoJson(sitesGeoJson);
  }, [sitesGeoJson, applySitesGeoJson]);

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

  const syncLabelContrast = useCallback(() => {
    const map = mapRef.current;
    const root = rootRef.current;
    if (!map || !root || !map.getLayer("ocean")) return;
    const viewport = root.getBoundingClientRect();
    for (const label of root.querySelectorAll<HTMLElement>("[data-map-label]")) {
      const rect = label.getBoundingClientRect();
      if (
        !rect.width ||
        rect.bottom < viewport.top ||
        rect.top > viewport.bottom ||
        rect.right < viewport.left ||
        rect.left > viewport.right
      ) {
        continue;
      }
      let water = 0;
      for (const fraction of [0.2, 0.5, 0.8]) {
        const point: [number, number] = [
          rect.left + rect.width * fraction - viewport.left,
          rect.top + rect.height / 2 - viewport.top,
        ];
        const surface = map.queryRenderedFeatures(point, { layers: SURFACE_LAYERS })[0]?.layer.id;
        if (!surface || surface === "ocean") water++;
      }
      label.dataset.surface = water >= 2 ? "dark" : "light";
    }
  }, []);

  // Register crisp 2× canvas icons for cluster counts (`count-light-<n>`) and Ajanta site
  // category badges (`site-<category>-<gupta|regional|selected>-<count>`) per MapLibre instance,
  // then re-render once Anek Latin loads so embedded numerals use the webfont.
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

      const siteMatch = id.match(/^site-([a-z_]+)-(gupta|regional|selected)-(\d+)$/);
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
      syncLabelContrast();
    });
  }, [syncLabelContrast]);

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
      if (event.isSourceLoaded && SURFACE_SOURCES.includes(event.sourceId)) syncLabelContrast();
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
      if (selectedRef.current?.coordinates) focusSite(selectedRef.current);
    },
    [
      syncZoom,
      syncScale,
      focusSite,
      syncLabelContrast,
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
      const hadPopover = activePopoverRef.current !== null;
      if (hadPopover) setActivePopover(null);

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
        onMoveEnd={syncLabelContrast}
        onIdle={syncLabelContrast}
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
      </Map>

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
          onClick={openRandomSite}
          aria-label="Visit a random site"
          title="Visit a random site"
        >
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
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
                  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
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
        totalSites={sites.length}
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
