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

/** Modern political fills and borders; quiet by default and toggled via Settings. */
export const MODERN_OVERLAY_LAYERS = [
  "countries-fill",
  STATES_FILL_LAYER,
  "state-borders",
  "country-borders",
] as const;

/** Quiet mineral washes (10% resting, 20% hovered) so relief, rivers, and monuments lead. */
const STATES_WASH_OPACITY: ExpressionSpecification = [
  "case",
  ["boolean", ["feature-state", "hover"], false],
  0.2,
  0.1,
];

/** Tier 1 sacred & structural rivers of the Gupta heartland. */
const PRIMARY_RIVER_NAMES = ["Ganges", "Yamuna", "Narmada"];

/** Tier 2 principal subcontinental rivers. */
const PRINCIPAL_RIVER_NAMES = [
  "Indus",
  "Brahmaputra",
  "Godävari",
  "Krishna",
  "Mahäna Nadï",
];

const IS_PRIMARY_RIVER: ExpressionSpecification = [
  "in",
  ["get", "name"],
  ["literal", PRIMARY_RIVER_NAMES],
];

const IS_PRINCIPAL_RIVER: ExpressionSpecification = [
  "in",
  ["get", "name"],
  ["literal", PRINCIPAL_RIVER_NAMES],
];

const IS_NAMED_MAJOR_RIVER: ExpressionSpecification = [
  "any",
  IS_PRIMARY_RIVER,
  IS_PRINCIPAL_RIVER,
];

/** Cluster seal pigment: vermilion for all-Gupta, deep slate for all-Regional, warm ink for mixed. */
const CLUSTER_PIGMENT: ExpressionSpecification = [
  "case",
  ["==", ["get", "regionalTotal"], 0],
  PALETTE.geru,
  ["==", ["get", "regionalTotal"], ["get", "entryTotal"]],
  PALETTE.regional,
  PALETTE.ink,
];

// The spread of label/output pairs is variable-length, which the spec's tuple type cannot express.
const colorIndexWash = [
  "match",
  ["get", "colorIndex"],
  ...STATE_WASHES.flatMap((wash, index) => [index, wash]),
  PALETTE.land,
] as unknown as ExpressionSpecification;

/**
 * Engraved historical-atlas layer order:
 *   pale mineral sea -> warm ivory land -> subtle political washes -> tapered directional hillshade ->
 *   receding modern boundaries -> opaque ocean mask -> coastal shallows & engraved shoreline ->
 *   cased 3-tier hydrography -> catalogue seals & site symbols.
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
      coastline: { type: "geojson", data: "/geo/coastline.geojson" },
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
          regionalTotal: ["+", ["get", "regionalCount"]],
        },
      },
    },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": PALETTE.sea } },
      {
        id: "land",
        type: "fill",
        source: "land",
        paint: { "fill-color": PALETTE.land },
      },
      {
        id: "countries-base",
        type: "fill",
        source: COUNTRIES_SOURCE,
        paint: { "fill-color": PALETTE.land },
      },
      {
        id: "countries-fill",
        type: "fill",
        source: COUNTRIES_SOURCE,
        paint: { "fill-color": colorIndexWash, "fill-opacity": 0.06 },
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
          "hillshade-illumination-direction": 315,
          "hillshade-illumination-anchor": "map",
          "hillshade-exaggeration": [
            "interpolate", ["linear"], ["zoom"],
            3, 0.24,
            5.5, 0.3,
            8, 0.22,
            11, 0.15,
          ],
          "hillshade-shadow-color": PALETTE.reliefShadow,
          "hillshade-highlight-color": PALETTE.reliefHighlight,
          "hillshade-accent-color": PALETTE.reliefAccent,
        },
      },
      // Modern boundaries sit beneath the ocean mask and rivers so hydrography and coasts stay uninterrupted.
      {
        id: "state-borders",
        type: "line",
        source: STATES_SOURCE,
        paint: {
          "line-color": PALETTE.boundary,
          "line-opacity": 0.24,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.55, 8, 0.75],
        },
      },
      {
        id: "country-borders",
        type: "line",
        source: COUNTRIES_SOURCE,
        layout: { "line-join": "round" },
        paint: {
          "line-color": PALETTE.boundary,
          "line-opacity": 0.43,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.85, 8, 1.15],
        },
      },
      {
        id: "ocean",
        type: "fill",
        source: "ocean",
        paint: { "fill-color": PALETTE.sea },
      },
      // Luminous narrow coastal shallows + engraved blue-grey physical shoreline
      {
        id: "coast-wash",
        type: "line",
        source: "coastline",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": PALETTE.seaShelf,
          "line-opacity": 0.6,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 12, 8, 20],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 7, 8, 10],
        },
      },
      {
        id: "coast-glow",
        type: "line",
        source: "coastline",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": PALETTE.seaGlow,
          "line-opacity": 0.7,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 3.5, 8, 5],
          "line-blur": 1.5,
        },
      },
      {
        id: "coastline",
        type: "line",
        source: "coastline",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": PALETTE.coastline,
          "line-opacity": 1,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.85, 8, 1.25],
        },
      },
      // Warm-ivory casing beneath major rivers so hydrography cuts crisply through relief and washes
      {
        id: "rivers-casing",
        type: "line",
        source: "rivers",
        filter: IS_NAMED_MAJOR_RIVER,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": PALETTE.land,
          "line-opacity": 0.88,
          "line-width": [
            "interpolate", ["linear"], ["zoom"],
            3, ["case", IS_PRIMARY_RIVER, 3.1, 2.5],
            5.5, ["case", IS_PRIMARY_RIVER, 4.2, 3.4],
            8, ["case", IS_PRIMARY_RIVER, 5.8, 4.7],
            11, ["case", IS_PRIMARY_RIVER, 7.0, 5.8],
          ],
        },
      },
      // Three-tier hydrography: Ganga/Yamuna/Narmada lead, followed by principal subcontinental rivers and tributaries
      {
        id: "rivers",
        type: "line",
        source: "rivers",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": [
            "case",
            IS_PRIMARY_RIVER, PALETTE.riverMajor,
            IS_PRINCIPAL_RIVER, PALETTE.riverPrincipal,
            PALETTE.riverMinor,
          ],
          "line-width": [
            "interpolate", ["linear"], ["zoom"],
            3, ["case", IS_PRIMARY_RIVER, 1.9, IS_PRINCIPAL_RIVER, 1.5, 0.9],
            5.5, ["case", IS_PRIMARY_RIVER, 2.8, IS_PRINCIPAL_RIVER, 2.2, 1.25],
            8, ["case", IS_PRIMARY_RIVER, 4.0, IS_PRINCIPAL_RIVER, 3.1, 1.8],
            11, ["case", IS_PRIMARY_RIVER, 5.0, IS_PRINCIPAL_RIVER, 4.0, 2.25],
          ],
          "line-opacity": 1,
        },
      },
      // Outer engraving ring on double-ring catalogue cluster seals (coloured by Gupta / Regional / Mixed contents)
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
            15, 18,
            30, 20,
          ],
          "circle-stroke-width": 1.15,
          "circle-stroke-color": CLUSTER_PIGMENT,
          "circle-stroke-opacity": 0.65,
        },
      },
      {
        id: SITES_CLUSTERS_LAYER,
        type: "circle",
        source: SITES_SOURCE,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": CLUSTER_PIGMENT,
          "circle-radius": [
            "step",
            ["get", "entryTotal"],
            11,
            6, 13,
            15, 15,
            30, 17,
          ],
          "circle-stroke-width": 1.7,
          "circle-stroke-color": PALETTE.paper,
        },
      },
      {
        id: SITES_CLUSTER_COUNT_LAYER,
        type: "symbol",
        source: SITES_SOURCE,
        filter: ["has", "point_count"],
        layout: {
          "icon-image": ["concat", "count-light-", ["to-string", ["get", "entryTotal"]]],
          "icon-size": 1,
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      },
      // Soft brass halo around approximate-locality entries (#113 Makanganj, #116 Shankargarh)
      {
        id: SITES_APPROX_HALO_LAYER,
        type: "circle",
        source: SITES_SOURCE,
        filter: ["all", ["!", ["has", "point_count"]], ["boolean", ["get", "isApproximate"], false]],
        paint: {
          "circle-color": PALETTE.brass,
          "circle-opacity": 0.2,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 3.5, 12.5, 6, 14.5, 8, 16],
          "circle-stroke-width": 1.15,
          "circle-stroke-color": PALETTE.brass,
          "circle-stroke-opacity": 0.7,
        },
      },
      // Individual site impressions: compact at overview scale, crisp at regional and site zoom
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
          "icon-size": ["interpolate", ["linear"], ["zoom"], 3.5, 0.84, 6, 0.96, 8, 1.06],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      },
      // Highlighted selected site preserving its silhouette inside a crisp muted madder-red ring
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
          "icon-size": ["interpolate", ["linear"], ["zoom"], 3.5, 0.94, 6, 1.04, 8, 1.12],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      },
    ],
  };
}
