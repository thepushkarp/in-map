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

/** Quiet political washes so terrain relief, rivers and Gupta site pins lead visually. */
const STATES_WASH_OPACITY: ExpressionSpecification = [
  "case",
  ["boolean", ["feature-state", "hover"], false],
  0.34,
  0.2,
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
        paint: { "fill-color": colorIndexWash, "fill-opacity": 0.2 },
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
          "hillshade-exaggeration": 0.5,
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
        paint: { "line-color": PALETTE.lampBlack, "line-opacity": 0.18, "line-width": 0.6 },
      },
      {
        id: "country-borders",
        type: "line",
        source: COUNTRIES_SOURCE,
        layout: { "line-join": "round" },
        paint: { "line-color": PALETTE.lampBlack, "line-opacity": 0.42, "line-width": 1.05 },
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
            16,
            6, 18,
            15, 20.5,
            30, 23,
          ],
          "circle-stroke-width": 1.6,
          "circle-stroke-color": PALETTE.geru,
          "circle-stroke-opacity": 0.45,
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
            12,
            6, 14,
            15, 16.5,
            30, 19,
          ],
          "circle-stroke-width": 2,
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
          "circle-opacity": 0.3,
          "circle-radius": 15.5,
          "circle-stroke-width": 1.35,
          "circle-stroke-color": PALETTE.geru,
          "circle-stroke-opacity": 0.6,
        },
      },
      // Individual site pins rendered as themed Ajanta architectural icon badges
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
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      },
      // Highlighted selected site icon badge (filtered dynamically by AtlasMap via setFilter)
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
            "-selected-",
            ["to-string", ["get", "entryCount"]],
          ],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      },
    ],
  };
}
