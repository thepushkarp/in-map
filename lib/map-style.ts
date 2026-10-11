import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import { PALETTE, STATE_WASHES } from "./palette";

export const STATES_SOURCE = "states";
export const STATES_FILL_LAYER = "states-fill";

/**
 * Final opacity of a state wash (hovered states go fully opaque). The layer itself starts at 0
 * so the map component can fade the states in once their data has loaded by setting this value.
 */
export const STATES_WASH_OPACITY: ExpressionSpecification = [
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
      land: {
        type: "geojson",
        data: "/geo/land.geojson",
        attribution: "Land and rivers: Natural Earth",
      },
      [STATES_SOURCE]: {
        type: "geojson",
        data: "/geo/states.geojson",
        attribution:
          'State boundaries: <a href="https://datameet.org/" target="_blank" rel="noopener">DataMeet</a> (CC BY 4.0), simplified',
      },
      outline: { type: "geojson", data: "/geo/india-outline.geojson" },
      ocean: { type: "geojson", data: "/geo/ocean.geojson" },
      rivers: { type: "geojson", data: "/geo/rivers.geojson" },
      terrain: {
        type: "raster-dem",
        // The encoding must be stated: MapLibre assumes Mapbox's packing, and decoding Terrarium
        // tiles with it silently renders noise instead of failing.
        encoding: "terrarium",
        tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 12,
        attribution:
          'Terrain: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen and AWS Terrain Tiles</a>',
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
        id: STATES_FILL_LAYER,
        type: "fill",
        source: STATES_SOURCE,
        paint: {
          "fill-color": colorIndexWash,
          "fill-opacity": 0,
          "fill-opacity-transition": { duration: 700, delay: 0 },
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
        id: "india-outline",
        type: "line",
        source: "outline",
        layout: { "line-join": "round" },
        paint: { "line-color": PALETTE.lampBlack, "line-opacity": 0.8, "line-width": 1.3 },
      },
    ],
  };
}
