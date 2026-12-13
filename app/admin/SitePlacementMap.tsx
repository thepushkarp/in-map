"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type {
  CircleLayerSpecification,
  FilterSpecification,
  SymbolLayerSpecification,
} from "maplibre-gl";
import {
  Layer,
  Map,
  Marker,
  NavigationControl,
  Source,
  type MapLayerMouseEvent,
  type MapRef,
  type MarkerDragEvent,
} from "@vis.gl/react-maplibre";
import type { FeatureCollection, Point } from "geojson";
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { MotifCanvas } from "@/components/MotifCanvas";
import type { SitePointProperties } from "@/lib/catalogue";
import { ATLAS_BOUNDS, MAX_ZOOM, REGION_BOUNDS } from "@/lib/camera";
import { buildMapStyle } from "@/lib/map-style";
import { drawMotif } from "@/lib/motif-symbol";
import {
  BESPOKE_MOTIF_IDS,
  MOTIF_LABELS,
  REUSABLE_MOTIF_IDS,
  type MotifId,
} from "@/lib/motifs";
import { PALETTE } from "@/lib/palette";
import { transformTerrainRequest } from "@/lib/terrain-detail";
import styles from "./AdminStudio.module.css";

const MAP_LIB = import("maplibre-gl").then((lib) => {
  lib.setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${lib.getVersion()}`);
  return lib;
});

const ADMIN_SITES_SOURCE = "admin-sites";
const ADMIN_SITES_APPROX_LAYER = "admin-sites-approx";
const ADMIN_SITES_SYMBOLS_LAYER = "admin-sites-symbols";
const ADMIN_MOTIF_PREFIX = "admin-motif-";

const SPRITE_LOGICAL_SIZE = 34;
const SPRITE_MOTIF_SIZE = 26;
const SPRITE_PIXEL_RATIO = 2;

const ALL_MOTIFS: readonly MotifId[] = [...REUSABLE_MOTIF_IDS, ...BESPOKE_MOTIF_IDS];

const APPROX_FILTER: FilterSpecification = ["boolean", ["get", "isApproximate"], false];

const APPROX_PAINT: NonNullable<CircleLayerSpecification["paint"]> = {
  "circle-color": PALETTE.brass,
  "circle-opacity": 0.18,
  "circle-radius": ["interpolate", ["linear"], ["zoom"], 3.5, 11, 7, 13.5, 10, 15],
  "circle-stroke-width": 1.15,
  "circle-stroke-color": PALETTE.brass,
  "circle-stroke-opacity": 0.72,
};

const SYMBOL_LAYOUT: NonNullable<SymbolLayerSpecification["layout"]> = {
  "icon-image": ["concat", ADMIN_MOTIF_PREFIX, ["coalesce", ["get", "motif"], "shrine"]],
  "icon-size": ["interpolate", ["linear"], ["zoom"], 3.5, 0.72, 6, 0.86, 9, 0.98],
  "icon-allow-overlap": true,
  "icon-ignore-placement": true,
};

const PREVIEW_BADGE_STYLE: CSSProperties = {
  position: "absolute",
  left: 10,
  bottom: 10,
  zIndex: 3,
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "4px 8px 4px 6px",
  background: "rgba(252, 247, 234, 0.94)",
  border: "1px solid rgba(40, 36, 31, 0.24)",
  color: PALETTE.ink,
  fontSize: "0.75rem",
  fontWeight: 600,
  pointerEvents: "none",
};

const PIN_RING_STYLE: CSSProperties = {
  position: "relative",
  boxSizing: "border-box",
  width: 40,
  height: 40,
  borderRadius: "50%",
  background: "rgba(252, 247, 234, 0.94)",
  border: `2px solid ${PALETTE.geru}`,
  boxShadow: "0 3px 10px rgba(40, 36, 31, 0.34)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "grab",
};

const TICK_BASE_STYLE: CSSProperties = {
  position: "absolute",
  background: PALETTE.geru,
  pointerEvents: "none",
};

type Props = {
  coordinates: [number, number] | null;
  sitesGeoJson: FeatureCollection<Point, SitePointProperties>;
  selectedMotif: MotifId;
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

function createMotifSpriteImage(motif: MotifId): ImageData | null {
  if (typeof document === "undefined") return null;
  const px = SPRITE_LOGICAL_SIZE * SPRITE_PIXEL_RATIO;
  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.setTransform(SPRITE_PIXEL_RATIO, 0, 0, SPRITE_PIXEL_RATIO, 0, 0);
  ctx.translate(SPRITE_LOGICAL_SIZE / 2, SPRITE_LOGICAL_SIZE / 2);
  drawMotif(ctx, motif, SPRITE_MOTIF_SIZE);
  return ctx.getImageData(0, 0, px, px);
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

function SitePlacementMapInner({
  coordinates,
  sitesGeoJson,
  selectedMotif,
  onChangeCoordinates,
}: Props) {
  const safeCoords = isValidLngLat(coordinates) ? coordinates : null;
  const mapRef = useRef<MapRef>(null);
  const prevSiteCoordsRef = useRef<string | null>(null);
  // Keep admin map flat top-down (no 3D mesh distortion) for accurate pin placement and dragging.
  const style = useMemo(() => buildMapStyle({ terrain: false }), []);

  const ensureIcons = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;

    for (const motif of ALL_MOTIFS) {
      const id = `${ADMIN_MOTIF_PREFIX}${motif}`;
      if (map.hasImage(id)) continue;
      const img = createMotifSpriteImage(motif);
      if (img) map.addImage(id, img, { pixelRatio: SPRITE_PIXEL_RATIO });
    }
  }, []);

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
    const map = mapRef.current?.getMap();
    if (map && safeCoords) {
      prevSiteCoordsRef.current = `${safeCoords[0]},${safeCoords[1]}`;
      map.jumpTo({ center: safeCoords, zoom: 7.5 });
    }
  }, [ensureIcons, safeCoords]);

  const commitCoord = useCallback(
    (lng: number, lat: number) => {
      const next: [number, number] = [roundCoord(lng), roundCoord(lat)];
      if (!isValidLngLat(next)) return;
      prevSiteCoordsRef.current = `${next[0]},${next[1]}`;
      onChangeCoordinates(next);
    },
    [onChangeCoordinates],
  );

  const handleClick = useCallback(
    (event: MapLayerMouseEvent) => commitCoord(event.lngLat.lng, event.lngLat.lat),
    [commitCoord],
  );

  const handleDragEnd = useCallback(
    (event: MarkerDragEvent) => commitCoord(event.lngLat.lng, event.lngLat.lat),
    [commitCoord],
  );

  const [initialViewState] = useState(() =>
    safeCoords
      ? { longitude: safeCoords[0], latitude: safeCoords[1], zoom: 7.5, pitch: 0, bearing: 0 }
      : { bounds: REGION_BOUNDS, fitBoundsOptions: { padding: 24 }, pitch: 0, bearing: 0 },
  );

  return (
    <div className={styles.mapWrap}>
      <div className={styles.mapHintBar}>
        {safeCoords
          ? "Click anywhere on the map or drag the miniature pin to adjust placement"
          : "Unlocated site — click anywhere on the map to drop a placement pin"}
      </div>
      <div
        style={PREVIEW_BADGE_STYLE}
        aria-label={`Selected miniature: ${MOTIF_LABELS[selectedMotif]}`}
      >
        <MotifCanvas motif={selectedMotif} size={24} />
        <span>{MOTIF_LABELS[selectedMotif]}</span>
      </div>
      <Map
        ref={mapRef}
        mapLib={MAP_LIB}
        mapStyle={style}
        transformRequest={transformTerrainRequest}
        initialViewState={initialViewState}
        maxBounds={ATLAS_BOUNDS}
        renderWorldCopies={false}
        maxZoom={MAX_ZOOM}
        maxPitch={0}
        pitchWithRotate={false}
        dragRotate={false}
        attributionControl={false}
        onLoad={handleLoad}
        onStyleData={ensureIcons}
        onClick={handleClick}
        cursor="crosshair"
        style={{ width: "100%", height: "100%" }}
      >
        <Source id={ADMIN_SITES_SOURCE} type="geojson" data={sitesGeoJson}>
          <Layer
            id={ADMIN_SITES_APPROX_LAYER}
            type="circle"
            filter={APPROX_FILTER}
            paint={APPROX_PAINT}
          />
          <Layer
            id={ADMIN_SITES_SYMBOLS_LAYER}
            type="symbol"
            layout={SYMBOL_LAYOUT}
          />
        </Source>
        <NavigationControl position="top-right" showCompass={false} />
        {safeCoords ? (
          <Marker
            longitude={safeCoords[0]}
            latitude={safeCoords[1]}
            anchor="center"
            draggable
            onDragEnd={handleDragEnd}
          >
            <div style={PIN_RING_STYLE} data-tooltip="Drag to reposition site">
              <MotifCanvas motif={selectedMotif} size={30} />
              <span aria-hidden="true" style={{ ...TICK_BASE_STYLE, top: 0, left: "50%", width: 1.5, height: 3, transform: "translateX(-50%)" }} />
              <span aria-hidden="true" style={{ ...TICK_BASE_STYLE, bottom: 0, left: "50%", width: 1.5, height: 3, transform: "translateX(-50%)" }} />
              <span aria-hidden="true" style={{ ...TICK_BASE_STYLE, left: 0, top: "50%", width: 3, height: 1.5, transform: "translateY(-50%)" }} />
              <span aria-hidden="true" style={{ ...TICK_BASE_STYLE, right: 0, top: "50%", width: 3, height: 1.5, transform: "translateY(-50%)" }} />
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
