"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import {
  Map,
  Marker,
  NavigationControl,
  type MapLayerMouseEvent,
  type MapRef,
  type MarkerDragEvent,
} from "@vis.gl/react-maplibre";
import type { FeatureCollection, Point } from "geojson";
import { Component, useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { SitePointProperties } from "@/lib/catalogue";
import { MAX_ZOOM, REGION_BOUNDS } from "@/lib/camera";
import { buildMapStyle, SITES_SOURCE } from "@/lib/map-style";
import {
  SITE_CATEGORIES,
  createCountLabelImage,
  createSiteMarkerImage,
  type MarkerVariant,
  type SiteCategory,
} from "@/lib/site-icons";
import styles from "./AdminStudio.module.css";

const MAP_LIB = import("maplibre-gl").then((lib) => {
  lib.setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${lib.getVersion()}`);
  return lib;
});

const VALID_CATEGORIES = new Set<string>(SITE_CATEGORIES.map((c) => c.id));
const VARIANTS: readonly MarkerVariant[] = ["gupta", "regional", "selected_gupta", "selected_regional"];

type Props = {
  coordinates: [number, number] | null;
  sitesGeoJson: FeatureCollection<Point, SitePointProperties>;
  onChangeCoordinates: (coords: [number, number]) => void;
};

function roundCoord(n: number): number {
  return Math.round(n * 100_000) / 100_000;
}

function isValidLngLat(coords: [number, number] | null): coords is [number, number] {
  if (!coords) return false;
  const [lng, lat] = coords;
  return (
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

class MapErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          className={styles.mapWrap}
          style={{ display: "grid", placeItems: "center", padding: 16, color: "var(--kaolin)" }}
        >
          <p style={{ margin: 0, textAlign: "center" }}>
            Interactive placement map paused after a rendering error. You can still enter Latitude and
            Longitude below.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

function SitePlacementMapInner({ coordinates, sitesGeoJson, onChangeCoordinates }: Props) {
  const safeCoords = isValidLngLat(coordinates) ? coordinates : null;
  const mapRef = useRef<MapRef>(null);
  const seededMapRef = useRef<MapLibreMap | null>(null);
  const style = useMemo(() => buildMapStyle(), []);
  const prevSiteCoordsRef = useRef<string | null>(null);

  const ensureIcons = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map || seededMapRef.current === map) return;
    seededMapRef.current = map;

    const addIcon = (id: string) => {
      const countMatch = id.match(/^count-(light|dark)-(.+)$/);
      if (countMatch) {
        const img = createCountLabelImage(countMatch[2], countMatch[1] as "light" | "dark");
        if (img && !map.hasImage(id)) map.addImage(id, img, { pixelRatio: 2 });
        return;
      }
      const siteMatch = id.match(/^site-([a-z_]+)-(gupta|regional|selected_gupta|selected_regional)-(\d+)$/);
      if (siteMatch && VALID_CATEGORIES.has(siteMatch[1])) {
        const img = createSiteMarkerImage(
          siteMatch[1] as SiteCategory,
          siteMatch[2] as MarkerVariant,
          Number(siteMatch[3]),
        );
        if (img && !map.hasImage(id)) map.addImage(id, img, { pixelRatio: 2 });
      }
    };

    for (const { id: cat } of SITE_CATEGORIES) {
      for (const variant of VARIANTS) {
        addIcon(`site-${cat}-${variant}-1`);
      }
    }
    map.on("styleimagemissing", (ev) => addIcon(ev.id));
  }, []);

  const syncData = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const source = map.getSource(SITES_SOURCE) as GeoJSONSource | undefined;
    source?.setData(sitesGeoJson);
  }, [sitesGeoJson]);

  useEffect(() => {
    syncData();
  }, [syncData]);

  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map || !safeCoords) return;
    const key = `${safeCoords[0]},${safeCoords[1]}`;
    if (prevSiteCoordsRef.current === key) return;
    prevSiteCoordsRef.current = key;
    map.easeTo({
      center: safeCoords,
      zoom: Math.max(map.getZoom(), 7.2),
      duration: 380,
    });
  }, [safeCoords]);

  const handleLoad = useCallback(() => {
    ensureIcons();
    syncData();
    const map = mapRef.current?.getMap();
    if (map && safeCoords) {
      prevSiteCoordsRef.current = `${safeCoords[0]},${safeCoords[1]}`;
      map.jumpTo({ center: safeCoords, zoom: 7.5 });
    }
  }, [ensureIcons, syncData, safeCoords]);

  const handleClick = useCallback(
    (event: MapLayerMouseEvent) => {
      const next: [number, number] = [roundCoord(event.lngLat.lng), roundCoord(event.lngLat.lat)];
      if (!isValidLngLat(next)) return;
      prevSiteCoordsRef.current = `${next[0]},${next[1]}`;
      onChangeCoordinates(next);
    },
    [onChangeCoordinates],
  );

  const handleDragEnd = useCallback(
    (event: MarkerDragEvent) => {
      const next: [number, number] = [roundCoord(event.lngLat.lng), roundCoord(event.lngLat.lat)];
      if (!isValidLngLat(next)) return;
      prevSiteCoordsRef.current = `${next[0]},${next[1]}`;
      onChangeCoordinates(next);
    },
    [onChangeCoordinates],
  );

  const initialViewState = useMemo(
    () =>
      safeCoords
        ? { longitude: safeCoords[0], latitude: safeCoords[1], zoom: 7.5 }
        : { bounds: REGION_BOUNDS, fitBoundsOptions: { padding: 24 } },
    // Initial view only; subsequent updates use easeTo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <div className={styles.mapWrap}>
      <div className={styles.mapHintBar}>
        {safeCoords
          ? "Click anywhere on the map or drag the gold pin to adjust placement"
          : "Unlocated site — click anywhere on the map to drop a placement pin"}
      </div>
      <Map
        ref={mapRef}
        mapLib={MAP_LIB}
        mapStyle={style}
        initialViewState={initialViewState}
        maxZoom={MAX_ZOOM}
        attributionControl={false}
        onLoad={handleLoad}
        onStyleData={ensureIcons}
        onClick={handleClick}
        cursor="crosshair"
        style={{ width: "100%", height: "100%" }}
      >
        <NavigationControl position="top-right" showCompass={false} />
        {safeCoords ? (
          <Marker
            longitude={safeCoords[0]}
            latitude={safeCoords[1]}
            anchor="center"
            draggable
            onDragEnd={handleDragEnd}
          >
            <div className={styles.pinMarker} title="Drag to reposition site">
              <span className={styles.pinDot} />
            </div>
          </Marker>
        ) : null}
      </Map>
    </div>
  );
}

export default function SitePlacementMap(props: Props) {
  return (
    <MapErrorBoundary>
      <SitePlacementMapInner {...props} />
    </MapErrorBoundary>
  );
}
