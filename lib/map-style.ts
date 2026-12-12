import type { FeatureCollection, Point } from "geojson";
import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import type { SitePointProperties } from "./catalogue";
import { PALETTE, STATE_WASHES } from "./palette";
import { TERRAIN_BOUNDS, TERRAIN_MAX_ZOOM, TERRAIN_PATH } from "./terrain";

const EMPTY_SITES_GEOJSON: FeatureCollection<Point, SitePointProperties> = {
  type: "FeatureCollection",
  features: [],
};

export const STATES_SOURCE = "states";
export const COUNTRIES_SOURCE = "countries";
export const STATES_FILL_LAYER = "states-fill";

export const SITES_SOURCE = "gupta-sites";
export const SITES_CLUSTER_HALO_LAYER = "sites-clusters-halo";
export const SITES_CLUSTERS_LAYER = "sites-clusters";
export const SITES_CLUSTER_COUNT_LAYER = "sites-cluster-count";
export const SITES_APPROX_HALO_LAYER = "sites-approx-halo";
export const SITES_POINTS_LAYER = "sites-unclustered";
export const SITES_SELECTED_LAYER = "sites-selected";

/** Modern political fills and borders; muted on by default and toggled via Settings. */
export const MODERN_OVERLAY_LAYERS = [
  "countries-fill",
  STATES_FILL_LAYER,
  "state-borders",
  "country-borders",
] as const;

/** Faint political washes so warm ivory land, pale blue-grey rivers, and site pins lead visually. */
const STATES_WASH_OPACITY: ExpressionSpecification = [
  "case",
  ["boolean", ["feature-state", "hover"], false],
  0.19,
  0.09,
];

/** Primary orientation rivers given stronger visual weight and contrast against warm ivory land. */
const MAJOR_RIVER_NAMES = [
  "Ganges",
  "Yamuna",
  "Narmada",
  "Indus",
  "Brahmaputra",
  "Godävari",
  "Krishna",
  "Mahäna Nadï",
];

const IS_MAJOR_RIVER: ExpressionSpecification = [
  "in",
  ["get", "name"],
  ["literal", MAJOR_RIVER_NAMES],
];

// The spread of label/output pairs is variable-length, which the spec's tuple type cannot express.
const colorIndexWash = [
  "match",
  ["get", "colorIndex"],
  ...STATE_WASHES.flatMap((wash, index) => [index, wash]),
  PALETTE.kaolin,
] as unknown as ExpressionSpecification;

/**
 * Layer order matters: `countries-base` provides a solid kaolin landmass under the 8 countries
 * (which `land.geojson` omits), muted political washes sit lightly above it, hillshade adds
 * relief, ocean masks sea-floor elevation, and Gupta site layers sit cleanly on top.
 * Zoomable clusters wear a distinct outer halo ring so readers can tell them apart from
 * single-ringed multi-entry complex pins.
 */
export function buildMapStyle(
  initialSitesGeoJson: FeatureCollection<Point, SitePointProperties> = EMPTY_SITES_GEOJSON,
): StyleSpecification {
  return {
    version: 8,
    sources: {
      land: { type: "geojson", data: "/geo/land.geojson" },
      [STATES_SOURCE]: { type: "geojson", data: "/geo/states.geojson" },
      [COUNTRIES_SOURCE]: { type: "geojson", data: "/geo/countries.geojson" },
      ocean: { type: "geojson", data: "/geo/ocean.geojson", tolerance: 0 },
      rivers: { type: "geojson", data: "/geo/rivers.geojson" },
      terrain: {
        type: "raster-dem",
        encoding: "terrarium",
        tiles: [`${TERRAIN_PATH}/{z}/{x}/{y}.png`],
        bounds: TERRAIN_BOUNDS,
        tileSize: 256,
        maxzoom: TERRAIN_MAX_ZOOM,
      },
      [SITES_SOURCE]: {
        type: "geojson",
        data: initialSitesGeoJson,
        cluster: true,
        clusterMaxZoom: 7,
        clusterRadius: 34,
        clusterProperties: {
          entryTotal: ["+", ["get", "entryCount"]],
        },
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
        id: "countries-base",
        type: "fill",
        source: COUNTRIES_SOURCE,
        paint: { "fill-color": PALETTE.kaolin },
      },
      {
        id: "countries-fill",
        type: "fill",
        source: COUNTRIES_SOURCE,
        paint: { "fill-color": colorIndexWash, "fill-opacity": 0.08 },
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
          "hillshade-exaggeration": 0.28,
          "hillshade-shadow-color": "#7B7D6A",
          "hillshade-highlight-color": PALETTE.kaolin,
          "hillshade-accent-color": "#9A9A86",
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
          "line-color": ["case", IS_MAJOR_RIVER, PALETTE.riverMajor, PALETTE.riverMinor],
          "line-width": [
            "interpolate", ["linear"], ["zoom"],
            3, ["case", IS_MAJOR_RIVER, 1.55, 0.65],
            5.5, ["case", IS_MAJOR_RIVER, 2.25, 1.0],
            8, ["case", IS_MAJOR_RIVER, 3.35, 1.5],
          ],
          "line-opacity": ["case", IS_MAJOR_RIVER, 0.92, 0.68],
        },
      },
      {
        id: "state-borders",
        type: "line",
        source: STATES_SOURCE,
        paint: { "line-color": PALETTE.lampBlack, "line-opacity": 0.1, "line-width": 0.55 },
      },
      {
        id: "country-borders",
        type: "line",
        source: COUNTRIES_SOURCE,
        layout: { "line-join": "round" },
        paint: { "line-color": PALETTE.lampBlack, "line-opacity": 0.25, "line-width": 0.85 },
      },
      // Outer halo ring on zoomable clusters so they read distinctly from single-ringed complex pins
      {
        id: SITES_CLUSTER_HALO_LAYER,
        type: "circle",
        source: SITES_SOURCE,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": "transparent",
          "circle-radius": [
            "step",
            ["get", "entryTotal"],
            14,
            6, 16,
            15, 18.5,
            30, 21,
          ],
          "circle-stroke-width": 1.4,
          "circle-stroke-color": PALETTE.geru,
          "circle-stroke-opacity": 0.4,
        },
      },
      {
        id: SITES_CLUSTERS_LAYER,
        type: "circle",
        source: SITES_SOURCE,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": PALETTE.geru,
          "circle-radius": [
            "step",
            ["get", "entryTotal"],
            10.5,
            6, 12.5,
            15, 14.5,
            30, 17,
          ],
          "circle-stroke-width": 1.8,
          "circle-stroke-color": PALETTE.kaolin,
        },
      },
      {
        id: SITES_CLUSTER_COUNT_LAYER,
        type: "symbol",
        source: SITES_SOURCE,
        filter: ["has", "point_count"],
        layout: {
          "icon-image": ["concat", "count-light-", ["to-string", ["get", "entryTotal"]]],
          "icon-size": 0.92,
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      },
      // Soft halo around researched approximate-locality pins (#113 Makanganj, #116 Shankargarh)
      {
        id: SITES_APPROX_HALO_LAYER,
        type: "circle",
        source: SITES_SOURCE,
        filter: ["all", ["!", ["has", "point_count"]], ["boolean", ["get", "isApproximate"], false]],
        paint: {
          "circle-color": PALETTE.hartal,
          "circle-opacity": 0.26,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 3.5, 11.5, 6, 13.5, 8, 15],
          "circle-stroke-width": 1.2,
          "circle-stroke-color": PALETTE.geru,
          "circle-stroke-opacity": 0.55,
        },
      },
      // Individual site pins: compact at regional scale, crisper as the reader zooms in
      {
        id: SITES_POINTS_LAYER,
        type: "symbol",
        source: SITES_SOURCE,
        filter: ["!", ["has", "point_count"]],
        layout: {
          "icon-image": [
            "concat",
            "site-",
            ["get", "category"],
            "-",
            ["case", ["boolean", ["get", "isNonGupta"], false], "regional", "gupta"],
            "-",
            ["to-string", ["get", "entryCount"]],
          ],
          "icon-size": ["interpolate", ["linear"], ["zoom"], 3.5, 0.78, 6, 0.92, 8, 1.04],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      },
      // Highlighted selected site preserving its silhouette inside a thin muted-red halo
      {
        id: SITES_SELECTED_LAYER,
        type: "symbol",
        source: SITES_SOURCE,
        filter: ["==", ["get", "groupId"], ""],
        layout: {
          "icon-image": [
            "concat",
            "site-",
            ["get", "category"],
            "-",
            ["case", ["boolean", ["get", "isNonGupta"], false], "selected_regional", "selected_gupta"],
            "-",
            ["to-string", ["get", "entryCount"]],
          ],
          "icon-size": ["interpolate", ["linear"], ["zoom"], 3.5, 0.88, 6, 1.0, 8, 1.08],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      },
    ],
  };
}
