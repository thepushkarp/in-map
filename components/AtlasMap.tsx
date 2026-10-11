"use client";

import "maplibre-gl/dist/maplibre-gl.css";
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
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import stateLabelData from "@/public/geo/state-labels.json";
import countryLabelData from "@/public/geo/country-labels.json";
import { CITIES, CITIES_BY_ID, type City } from "@/data/cities";
import {
  CITY_FOCUS_ZOOM,
  CITY_TIER_ZOOM,
  REGION_BOUNDS,
  REGION_FIT_PADDING,
  MAX_ZOOM,
  panelOffset,
} from "@/lib/camera";
import {
  buildMapStyle,
  COUNTRIES_SOURCE,
  STATES_FILL_LAYER,
  STATES_SOURCE,
} from "@/lib/map-style";
import { SCALE_WIDTH_PX, scaleLabel } from "@/lib/scale";
import CityMarker from "./CityMarker";
import { webglAvailable } from "@/lib/webgl";
import Compass from "./Compass";
import Credits from "./Credits";
import MapControls from "./MapControls";
import MapFailure, { type MapFailureReason } from "./MapFailure";
import PlacePanel from "./PlacePanel";
import styles from "./AtlasMap.module.css";

type StateLabel = { name: string; label: string; coordinates: [number, number]; minZoom: number };
const STATE_LABELS = stateLabelData as StateLabel[];
const COUNTRY_LABELS = countryLabelData as { name: string; coordinates: [number, number] }[];

/** How long the map may take to start before it is declared failed; slow connections need several seconds. */
const LOAD_TIMEOUT_MS = 30_000;
const STARTUP_SOURCES = [STATES_SOURCE, COUNTRIES_SOURCE];
const SURFACE_SOURCES = [...STARTUP_SOURCES, "land", "ocean"];
const SURFACE_LAYERS = [STATES_FILL_LAYER, "countries-fill", "land", "ocean"];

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

function cityTierForZoom(zoom: number): "1" | "2" | "3" {
  if (zoom >= CITY_TIER_ZOOM[3]) return "3";
  if (zoom >= CITY_TIER_ZOOM[2]) return "2";
  return "1";
}

export default function AtlasMap() {
  const searchParams = useSearchParams();
  const placeId = searchParams.get("place");
  const selected = placeId ? (CITIES_BY_ID.get(placeId) ?? null) : null;

  const mapRef = useRef<MapRef>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const scaleLabelRef = useRef<HTMLSpanElement>(null);
  const hoveredState = useRef<number | null>(null);
  const revealed = useRef(false);
  const loadedSources = useRef(new Set<string>());
  // Callbacks handed to the map (onSourceData) outlive a render, so they read the current selection here.
  const selectedRef = useRef<City | null>(selected);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  // WebGL support is only read here, on the client, because this component is
  // never server-rendered.
  const [failure, setFailure] = useState<MapFailureReason | null>(() =>
    webglAvailable() ? null : "webgl",
  );

  // A stalled start (for example a worker script that never loads) raises no map error, so give up
  // after a generous wait. Large context layers must not delay usable country/state boundaries.
  useEffect(() => {
    if (failure) return;
    const timer = window.setTimeout(() => {
      if (!revealed.current) setFailure("load");
    }, LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [failure]);

  const onMapError = useCallback((event: ErrorEvent) => {
    console.error("[atlas] map error:", event.error);
    // A null target means the map could not be created. An explicit boundary or ocean error
    // needs a retry; slow context downloads are allowed to continue after startup.
    const sourceId = "sourceId" in event ? event.sourceId : undefined;
    if (event.target === null || (typeof sourceId === "string" &&
        (STARTUP_SOURCES.includes(sourceId) || sourceId === "ocean"))) setFailure("load");
  }, []);

  const select = useCallback((id: string | null) => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("place", id);
    else url.searchParams.delete("place");
    // Next.js routes history.replaceState through its router, so useSearchParams updates.
    window.history.replaceState(null, "", url);
  }, []);

  const showWholeRegion = useCallback(() => {
    select(null);
    mapRef.current?.fitBounds(REGION_BOUNDS, { padding: REGION_FIT_PADDING });
  }, [select]);

  const focusCity = useCallback((city: City) => {
    const map = mapRef.current;
    if (!map) return;
    const zoom = Math.max(map.getZoom(), CITY_FOCUS_ZOOM[city.tier]);

    // The city should end up in the middle of the part of the map the panel leaves visible. That
    // is done by moving the camera centre by hand: `flyTo`'s own `offset` option is ignored under
    // prefers-reduced-motion, which would leave the city beneath the panel. At the target zoom the
    // city sits `offset` pixels from the centre, which is offset / 2^(zoom change) pixels in the
    // current view.
    const [offsetX, offsetY] = panelOffset(window.innerWidth, window.innerHeight);
    const scale = 2 ** (zoom - map.getZoom());
    const cityPoint = map.project(city.coordinates);
    const center = map.unproject([cityPoint.x - offsetX / scale, cityPoint.y - offsetY / scale]);
    map.flyTo({ center, zoom });
  }, []);

  useEffect(() => {
    if (selected) focusCity(selected);
  }, [selected, focusCity]);

  // Re-centre an open place when the panel's offset changes, including bottom-sheet height changes.
  // This listens to the map's own resize event, not the window's: a fly-to started before the map
  // has adopted its new size lands on the old centre point.
  const lastPanelOffset = useRef(panelOffset(window.innerWidth, window.innerHeight));
  const onMapResize = useCallback(() => {
    const offset = panelOffset(window.innerWidth, window.innerHeight);
    if (offset[0] === lastPanelOffset.current[0] && offset[1] === lastPanelOffset.current[1]) return;
    lastPanelOffset.current = offset;
    if (selectedRef.current) focusCity(selectedRef.current);
  }, [focusCity]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") select(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [select]);

  // Zoom drives marker visibility through CSS (a custom property and a tier attribute on the
  // root), so the map never re-renders React on every zoom frame.
  const syncZoom = useCallback((zoom: number) => {
    const root = rootRef.current;
    if (!root) return;
    root.style.setProperty("--zoom", zoom.toFixed(2));
    const tier = cityTierForZoom(zoom);
    if (root.dataset.cityTier !== tier) root.dataset.cityTier = tier;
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
      if (!rect.width || rect.bottom < viewport.top || rect.top > viewport.bottom ||
          rect.right < viewport.left || rect.left > viewport.right) continue;
      // Labels can straddle a coast or cover an entire atoll. Use the majority of three samples,
      // rather than the marker's anchor, so the text follows its own background.
      let water = 0;
      for (const fraction of [0.2, 0.5, 0.8]) {
        const point: [number, number] = [
          rect.left + rect.width * fraction - viewport.left,
          rect.top + rect.height / 2 - viewport.top,
        ];
        // Features arrive topmost first. An empty result is the sea background, including
        // while the larger land and ocean assets are still downloading.
        const surface = map.queryRenderedFeatures(point, { layers: SURFACE_LAYERS })[0]?.layer.id;
        if (!surface || surface === "ocean") water++;
      }
      label.dataset.surface = water >= 2 ? "dark" : "light";
    }
  }, []);

  useEffect(() => {
    let active = true;
    document.fonts.ready.then(() => { if (active) syncLabelContrast(); });
    return () => { active = false; };
  }, [syncLabelContrast]);

  // `move` also fires for every frame of a zoom, so this one handler keeps the scale and the
  // zoom-driven marker visibility current.
  const onMove = useCallback(
    (event: ViewStateChangeEvent) => {
      syncZoom(event.viewState.zoom);
      syncScale(event.viewState.latitude, event.viewState.zoom);
      // The compass turns against the map's rotation so that its N keeps pointing north.
      rootRef.current?.style.setProperty("--bearing", `${-event.viewState.bearing}deg`);
    },
    [syncZoom, syncScale],
  );

  // Mark the map ready and focus shared links while context and terrain continue downloading.
  // MapLibre's `load` and `idle` events wait for every source.
  const onSourceData = useCallback(
    (event: MapSourceDataEvent) => {
      if (event.isSourceLoaded && SURFACE_SOURCES.includes(event.sourceId)) syncLabelContrast();
      if (revealed.current || !event.isSourceLoaded || !STARTUP_SOURCES.includes(event.sourceId)) return;
      loadedSources.current.add(event.sourceId);
      if (loadedSources.current.size < STARTUP_SOURCES.length) return;
      revealed.current = true;
      const map = event.target;

      syncZoom(map.getZoom());
      syncScale(map.getCenter().lat, map.getZoom());
      // A shared link opens straight to its place. The effect above cannot do this: the map
      // instance does not exist yet when the page first mounts.
      if (selectedRef.current) focusCity(selectedRef.current);
    },
    [syncZoom, syncScale, focusCity, syncLabelContrast],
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
      const id = event.features?.[0]?.id;
      setHover(event, typeof id === "number" ? id : null);
    },
    [setHover],
  );

  const onMouseLeave = useCallback((event: MapLayerMouseEvent) => setHover(event, null), [setHover]);

  const onMapClick = useCallback(
    (event: MapLayerMouseEvent) => {
      // DOM markers sit inside the map container, so their clicks also reach the map.
      const target = event.originalEvent.target;
      if (target instanceof Element && target.closest("[data-city-marker]")) return;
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
          {/* Decorative: the place panel names the state, and 36 bare labels would clutter reading order. */}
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
    () => COUNTRY_LABELS.map((country) => (
      <Marker key={country.name} longitude={country.coordinates[0]} latitude={country.coordinates[1]}
        anchor="center" style={{ pointerEvents: "none" }}>
        <span className={styles.countryLabel} data-map-label>{country.name}</span>
      </Marker>
    )),
    [],
  );

  if (failure) return <MapFailure reason={failure} />;

  return (
    <div
      ref={rootRef}
      className={styles.root}
      data-city-tier="1"
      data-panel-open={selected !== null}
      // Shared by the zoom buttons, the scale bar and the attribution's width limit.
      style={{ "--controls-width": `${SCALE_WIDTH_PX}px` } as React.CSSProperties}
    >
      <Map
        ref={mapRef}
        mapLib={MAP_LIB}
        mapStyle={MAP_STYLE}
        initialViewState={INITIAL_VIEW_STATE}
        maxZoom={MAX_ZOOM}
        dragRotate
        touchPitch={false}
        maxPitch={0}
        attributionControl={false}
        interactiveLayerIds={[STATES_FILL_LAYER]}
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
        {stateLabels}
        {countryLabels}
        {CITIES.map((city) => (
          <CityMarker key={city.id} city={city} selected={city.id === selected?.id} onSelect={select} />
        ))}
      </Map>

      <MapControls
        onZoomIn={() => mapRef.current?.zoomIn()}
        onZoomOut={() => mapRef.current?.zoomOut()}
        onReset={showWholeRegion}
        scaleLabelRef={scaleLabelRef}
      />

      <Compass onReset={() => mapRef.current?.resetNorth()} />

      <Credits />

      <PlacePanel city={selected} onClose={() => select(null)} />
    </div>
  );
}
