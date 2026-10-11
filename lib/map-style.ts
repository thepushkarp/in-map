import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import { PALETTE, STATE_WASHES } from "./palette";
import { TERRAIN_BOUNDS, TERRAIN_MAX_ZOOM, TERRAIN_PATH } from "./terrain";

export const STATES_SOURCE = "states";
export const COUNTRIES_SOURCE = "countries";
export const STATES_FILL_LAYER = "states-fill";

/** Hovered states go fully opaque; normal fills retain a little of the land beneath them. */
const STATES_WASH_OPACITY: ExpressionSpecification = [
  "case",
  ["boolean", ["feature-state", "hover"], false],
  1,
  0.94,
];

// The spread of label/output pairs is variable-length, which the spec's tuple type cannot express.
const colorIndexWash = [
  "match",
  ["get", "colorIndex"],
  ...STATE_WASHES.flatMap((wash, index) => [index, wash]),
  PALETTE.kaolin,
] as unknown as ExpressionSpecification;

/**
 * Layer order matters: the hillshade sits above the washes so relief shows through them, and
 * the ocean sits above the hillshade so sea-floor relief from the elevation tiles is hidden.
 * No symbol layers: labels and city markers are DOM markers so they can use web fonts.
 */
export function buildMapStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      // Credits for these sources are listed in lib/credits.ts, shown by the info popover.
      land: { type: "geojson", data: "/geo/land.geojson" },
      [STATES_SOURCE]: { type: "geojson", data: "/geo/states.geojson" },
      [COUNTRIES_SOURCE]: { type: "geojson", data: "/geo/countries.geojson" },
      // Tile simplification can change the winding of small island holes, causing them to be
      // classified as ocean exteriors. The build already simplifies these shared coastlines.
      ocean: { type: "geojson", data: "/geo/ocean.geojson", tolerance: 0 },
      rivers: { type: "geojson", data: "/geo/rivers.geojson" },
      terrain: {
        type: "raster-dem",
        // The encoding must be stated: MapLibre assumes Mapbox's packing, and decoding Terrarium
        // tiles with it silently renders noise instead of failing.
        encoding: "terrarium",
        tiles: [`${TERRAIN_PATH}/{z}/{x}/{y}.png`],
        bounds: TERRAIN_BOUNDS,
        tileSize: 256,
        maxzoom: TERRAIN_MAX_ZOOM,
      },
    },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": PALETTE.lapis } },
      {
        id: "land",
        type: "fill",
        source: "land",
        paint: { "fill-color": PALETTE.kaolin },
      },
      {
        id: "countries-fill",
        type: "fill",
        source: COUNTRIES_SOURCE,
        paint: { "fill-color": colorIndexWash, "fill-opacity": 0.94 },
      },
      {
        id: STATES_FILL_LAYER,
        type: "fill",
        source: STATES_SOURCE,
        paint: {
          "fill-color": colorIndexWash,
          "fill-opacity": STATES_WASH_OPACITY,
        },
      },
      {
        id: "relief",
        type: "hillshade",
        source: "terrain",
        paint: {
          "hillshade-exaggeration": 0.45,
          "hillshade-shadow-color": "#4B5535",
          "hillshade-highlight-color": PALETTE.kaolin,
          "hillshade-accent-color": "#6E7A52",
        },
      },
      {
        id: "ocean",
        type: "fill",
        source: "ocean",
        paint: { "fill-color": PALETTE.lapis },
      },
      {
        id: "rivers",
        type: "line",
        source: "rivers",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": PALETTE.lapisRiver,
          "line-width": [
            "interpolate", ["linear"], ["zoom"],
            3, ["match", ["get", "scalerank"], [1, 2, 3], 1.4, 0.6],
            8, ["match", ["get", "scalerank"], [1, 2, 3], 3, 1.4],
          ],
          "line-opacity": 0.85,
        },
      },
      {
        id: "state-borders",
        type: "line",
        source: STATES_SOURCE,
        paint: { "line-color": PALETTE.lampBlack, "line-opacity": 0.35, "line-width": 0.7 },
      },
      {
        id: "country-borders",
        type: "line",
        source: COUNTRIES_SOURCE,
        layout: { "line-join": "round" },
        paint: { "line-color": PALETTE.lampBlack, "line-opacity": 0.8, "line-width": 1.3 },
      },
    ],
  };
}
