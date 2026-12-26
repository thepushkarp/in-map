import type { ExpressionSpecification, RasterLayerSpecification, RasterSourceSpecification, StyleSpecification } from "maplibre-gl";
import { PALETTE } from "./palette";
import { TERRAIN_BOUNDS } from "./terrain";
import {
  COLOR_RELIEF_LAYER,
  HILLSHADE_DETAIL_LAYER,
  HILLSHADE_LAYER,
  HILLSHADE_MID_LAYER,
  RELIEF_DEM_SOURCE,
  RELIEF_DETAIL_DEM_SOURCE,
  RELIEF_MID_DEM_SOURCE,
  TERRAIN_SOURCE,
  buildColorReliefLayer,
  buildDetailHillshadeLayer,
  buildDetailTerrariumSource,
  buildHillshadeLayer,
  buildMidHillshadeLayer,
  buildMidTerrariumSource,
  buildSkySpec,
  buildReliefSource,
  buildTerrariumSource,
} from "./terrain-style";

export const LAND_SOURCE = "land";
export const OCEAN_SOURCE = "ocean";
export const COASTLINE_SOURCE = "coastline";
export const RIVERS_SOURCE = "rivers";
export const SATELLITE_SOURCE = "satellite";
export const SATELLITE_LAYER = "satellite-imagery";
/** The same imagery read at twice the display size, used only for the wide view of the subcontinent. */
export const SATELLITE_FAR_SOURCE = "satellite-far";
export const SATELLITE_FAR_LAYER = "satellite-imagery-far";
/** Map zoom at which the wide-view imagery hands over to the full-detail imagery. */
export const SATELLITE_HANDOVER_ZOOM = 6.5;
export const EMPIRES_SOURCE = "empires";
export const THAR_SOURCE = "thar-desert";

/** Rough outline of the Thar desert (for tinting only; not a boundary of anything). */
const THAR_OUTER: [number, number][] = [
  [70.0, 24.7], [69.5, 25.9], [69.6, 27.2], [70.3, 28.3], [71.5, 29.2], [72.9, 29.7],
  [74.2, 29.4], [75.0, 28.5], [75.2, 27.3], [74.6, 26.2], [73.6, 25.3], [72.3, 24.7],
  [71.0, 24.4], [70.0, 24.7],
];
const THAR_CENTRE: [number, number] = [72.4, 27.1];
const THAR_INNER: [number, number][] = THAR_OUTER.map(([lng, lat]) => [
  THAR_CENTRE[0] + (lng - THAR_CENTRE[0]) * 0.68,
  THAR_CENTRE[1] + (lat - THAR_CENTRE[1]) * 0.68,
]);

const THAR_OPACITY: ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 3, 0.34, 7, 0.26, 9.5, 0];

function buildTharSource() {
  const ring = (name: string, coordinates: [number, number][]) => ({
    type: "Feature" as const,
    properties: { ring: name },
    geometry: { type: "Polygon" as const, coordinates: [coordinates] },
  });
  return {
    type: "geojson" as const,
    data: {
      type: "FeatureCollection" as const,
      features: [ring("outer", THAR_OUTER), ring("inner", THAR_INNER)],
    },
  };
}
export const EMPIRE_MORPH_SOURCE = "empire-morph";
export const EMPIRE_MORPH_FILL_LAYER = "empire-morph-fill";
export const EMPIRE_MORPH_EDGE_BLUR_LAYER = "empire-morph-edge-blur";
export const EMPIRE_MORPH_EDGE_DASH_LAYER = "empire-morph-edge-dash";
export const EMPIRE_FILL_LAYER = "empire-fill";
export const EMPIRE_EDGE_BLUR_LAYER = "empire-edge-blur";
export const EMPIRE_EDGE_DASH_LAYER = "empire-edge-dash";
export {
  COLOR_RELIEF_LAYER,
  HILLSHADE_DETAIL_LAYER,
  HILLSHADE_LAYER,
  HILLSHADE_MID_LAYER,
  RELIEF_DEM_SOURCE,
  RELIEF_DETAIL_DEM_SOURCE,
  RELIEF_MID_DEM_SOURCE,
  TERRAIN_SOURCE,
  buildSkySpec,
};

/**
 * High-speed global CDN satellite imagery (Esri World Imagery, up to z17 / ~0.3m close-range detail)
 * across two CDN hostnames for parallel tile streaming without patchy loading.
 */
export const SATELLITE_TILE_URLS: string[] = [
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
];

/** Slightly richer than the raw imagery, so forests, deserts and snow read at a glance. */
export const SATELLITE_SATURATION = 0.16;
export const SATELLITE_CONTRAST = 0.1;

export type MapSurfaceMode = "satellite";

/** Returns normalized imagery presence (always 1 in satellite-only view). */
export function computeImageryBlend(): number {
  return 1;
}

/** MapLibre raster-opacity expression for the historical-toned satellite layer. */
export function satelliteOpacityExpression(): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    // Imagery gives the land its real greens, browns and snow from the first view;
    // the elevation tints and hillshade underneath keep the relief readable.
    3, 0.74,
    6.5, 0.84,
    9.5, 0.94,
  ];
}

export function buildSatelliteSource(): RasterSourceSpecification {
  return {
    type: "raster",
    tiles: SATELLITE_TILE_URLS,
    tileSize: 256,
    minzoom: 0,
    maxzoom: 17,
    bounds: TERRAIN_BOUNDS,
  };
}

/**
 * Historical-atlas graded satellite imagery: desaturated & slightly hue-warmed with lifted blacks
 * so ~12–22% of the painted hypsometric underlay warms modern greens into antique olive/ochre earth tones.
 * Zero raster-fade-duration ensures seamless parent-to-child tile upgrades without patchy fade-in grids.
 */
export function buildSatelliteLayer(): RasterLayerSpecification {
  return {
    id: SATELLITE_LAYER,
    type: "raster",
    source: SATELLITE_SOURCE,
    minzoom: SATELLITE_HANDOVER_ZOOM,
    layout: {
      visibility: "visible",
    },
    paint: {
      "raster-opacity": satelliteOpacityExpression(),
      "raster-saturation": SATELLITE_SATURATION,
      "raster-contrast": SATELLITE_CONTRAST,
      "raster-brightness-min": 0.04,
      "raster-brightness-max": 1,
      "raster-hue-rotate": 0,
      "raster-resampling": "linear",
      "raster-fade-duration": 0,
    },
  };
}

export function buildSatelliteFarSource(): RasterSourceSpecification {
  return {
    type: "raster",
    tiles: SATELLITE_TILE_URLS,
    tileSize: 512,
    minzoom: 0,
    maxzoom: 7,
    bounds: TERRAIN_BOUNDS,
  };
}

/** Wide-view imagery: a quarter as many tiles as the detailed layer, which takes over on zooming in. */
export function buildSatelliteFarLayer(): RasterLayerSpecification {
  const near = buildSatelliteLayer();
  return {
    ...near,
    id: SATELLITE_FAR_LAYER,
    source: SATELLITE_FAR_SOURCE,
    minzoom: 0,
    maxzoom: SATELLITE_HANDOVER_ZOOM,
  };
}

/** Softened mid-zoom z7–z8 hillshade over satellite imagery so DEM shadows complement photo texture. */
export function midHillshadeExaggerationExpression(): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    6.2, 0,
    7.2, 0.28,
    8.8, 0.24,
    10.0, 0.08,
  ];
}

/** Softened local z10 hillshade over satellite imagery so DEM shadows don't fight photo lighting. */
export function detailHillshadeExaggerationExpression(): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    8.5, 0,
    9.4, 0.16,
    11, 0.2,
    12.5, 0.22,
  ];
}

/** Physical landmass source required for first paint; water, rivers, and DEM load around it. */
export const STARTUP_SOURCE = LAND_SOURCE;

export type MapStyleOptions = {
  /** Enable real 3D pitched terrain mesh and atmospheric sky (default: true). */
  terrain?: boolean;
  /** Override default vertical exaggeration when 3D terrain is enabled. */
  terrainExaggeration?: number;
};

/** Tier 1 sacred & structural rivers of the Gupta heartland. */
const PRIMARY_RIVER_NAMES = ["Ganges", "Yamuna", "Narmada"];

/** Tier 2 principal subcontinental rivers (matching Natural Earth diacritics in rivers.geojson). */
const PRINCIPAL_RIVER_NAMES = [
  "Indus",
  "Brahmaputra",
  "Godävari",
  "Krishna",
  "Mahäna Nadï",
];

/** Tier 2b Gupta heartland tributaries (Betwa, Son, Ken, Chambal, Ghaghara). */
const HEARTLAND_TRIBUTARY_NAMES = [
  "Betwa",
  "Son",
  "Ken",
  "Chambal",
  "Ghäghara",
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

const IS_HEARTLAND_TRIBUTARY: ExpressionSpecification = [
  "in",
  ["get", "name"],
  ["literal", HEARTLAND_TRIBUTARY_NAMES],
];

const IS_NAMED_MAJOR_RIVER: ExpressionSpecification = [
  "any",
  IS_PRIMARY_RIVER,
  IS_PRINCIPAL_RIVER,
];

const RIVER_TAPER: ExpressionSpecification = ["coalesce", ["get", "taper"], 0.85];

/** Fade simplified Natural Earth vector rivers when close-up satellite reveals real river channels. */
export function riverOpacityExpression(): ExpressionSpecification {
  return [
    "interpolate", ["linear"], ["zoom"],
    3, ["case", IS_NAMED_MAJOR_RIVER, 0.96, 0.72],
    7, ["case", IS_NAMED_MAJOR_RIVER, 0.98, 0.92],
    9.2, ["case", IS_NAMED_MAJOR_RIVER, 0.65, 0.48],
    11.0, 0.14,
  ];
}

export function riverCasingOpacityExpression(): ExpressionSpecification {
  return [
    "interpolate", ["linear"], ["zoom"],
    8.5, 0.42,
    10.8, 0,
  ];
}

/**
 * Handcrafted historical satellite atlas basemap with toggleable historical empire colour washes:
 *   mineral teal sea -> continuous land -> hypsometric color-relief underlay (fading at close zoom) ->
 *   base z0–z6 multidirectional hillshade (fading above z6.2) -> warm historical-toned satellite ->
 *   mid-zoom z7–z8 hillshade (z6.2+) -> supplemental local z10 hillshade (z8.5+) ->
 *   historical empire & neighbour colour washes -> clean ocean mask ->
 *   coastal shelf wash & shoreline -> narrow 3-tier mineral blue hydrography.
 */
export function buildMapStyle(options: MapStyleOptions = {}): StyleSpecification {
  const enableTerrain = options.terrain ?? true;

  return {
    version: 8,
    sources: {
      [LAND_SOURCE]: { type: "geojson", data: "/geo/land.geojson" },
      [OCEAN_SOURCE]: { type: "geojson", data: "/geo/ocean.geojson", tolerance: 0 },
      [COASTLINE_SOURCE]: { type: "geojson", data: "/geo/coastline.geojson" },
      [RIVERS_SOURCE]: { type: "geojson", data: "/geo/rivers.geojson" },
      [EMPIRES_SOURCE]: { type: "geojson", data: "/geo/empires.geojson" },
      // The Gupta extent itself is drawn from this source, so it can slide from one reign's outline
      // to the next. It starts empty and is filled by the atlas.
      [EMPIRE_MORPH_SOURCE]: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      [THAR_SOURCE]: buildTharSource(),
      [TERRAIN_SOURCE]: buildTerrariumSource(),
      [RELIEF_DEM_SOURCE]: buildReliefSource(),
      [RELIEF_MID_DEM_SOURCE]: buildMidTerrariumSource(),
      [RELIEF_DETAIL_DEM_SOURCE]: buildDetailTerrariumSource(),
      [SATELLITE_FAR_SOURCE]: buildSatelliteFarSource(),
      [SATELLITE_SOURCE]: buildSatelliteSource(),
    },
    // The 3D terrain mesh is not part of the opening style: the atlas switches it on once the
    // reader zooms in (see TERRAIN_MESH_ON_ZOOM), so the first view loads and moves quickly.
    ...(enableTerrain ? { sky: buildSkySpec() } : {}),
    layers: [
      {
        id: "sea",
        type: "background",
        paint: { "background-color": PALETTE.sea },
      },
      {
        id: "land",
        type: "fill",
        source: LAND_SOURCE,
        paint: { "fill-color": PALETTE.land },
      },
      buildColorReliefLayer(),
      // Thar desert: elevation alone cannot tell it from the river plains, so it gets its own sand wash.
      {
        id: "thar-sand-outer",
        type: "fill",
        source: THAR_SOURCE,
        filter: ["==", ["get", "ring"], "outer"],
        paint: { "fill-color": PALETTE.tharSand, "fill-opacity": THAR_OPACITY, "fill-antialias": false },
      },
      {
        id: "thar-sand-inner",
        type: "fill",
        source: THAR_SOURCE,
        filter: ["==", ["get", "ring"], "inner"],
        paint: { "fill-color": PALETTE.tharSand, "fill-opacity": THAR_OPACITY, "fill-antialias": false },
      },
      buildHillshadeLayer(),
      buildSatelliteFarLayer(),
      buildSatelliteLayer(),
      buildMidHillshadeLayer(),
      buildDetailHillshadeLayer(),
      // Historical empire & neighbour colour washes (hidden by default; clipped cleanly beneath ocean mask)
      {
        id: EMPIRE_FILL_LAYER,
        type: "fill",
        source: EMPIRES_SOURCE,
        filter: ["==", ["get", "id"], "__none__"],
        paint: {
          "fill-color": ["get", "fillColor"],
          "fill-opacity": ["case", ["==", ["get", "kind"], "empire"], 0.4, 0.3],
        },
      },
      {
        id: EMPIRE_EDGE_BLUR_LAYER,
        type: "line",
        source: EMPIRES_SOURCE,
        filter: ["==", ["get", "id"], "__none__"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "edgeColor"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 18, 7, 28],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 12, 7, 20],
          "line-opacity": 0.62,
        },
      },
      {
        id: EMPIRE_EDGE_DASH_LAYER,
        type: "line",
        source: EMPIRES_SOURCE,
        filter: ["==", ["get", "id"], "__none__"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "edgeColor"],
          "line-width": 1.6,
          "line-dasharray": [4, 4],
          "line-opacity": 0.52,
        },
      },
      {
        id: EMPIRE_MORPH_FILL_LAYER,
        type: "fill",
        source: EMPIRE_MORPH_SOURCE,
        paint: { "fill-color": ["get", "fillColor"], "fill-opacity": 0.42 },
      },
      {
        id: EMPIRE_MORPH_EDGE_BLUR_LAYER,
        type: "line",
        source: EMPIRE_MORPH_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "edgeColor"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 14, 7, 24],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 10, 7, 18],
          "line-opacity": 0.6,
        },
      },
      {
        id: EMPIRE_MORPH_EDGE_DASH_LAYER,
        type: "line",
        source: EMPIRE_MORPH_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "edgeColor"],
          "line-width": 1.6,
          "line-dasharray": [4, 4],
          "line-opacity": 0.55,
        },
      },
      {
        id: "ocean",
        type: "fill",
        source: OCEAN_SOURCE,
        paint: { "fill-color": PALETTE.sea },
      },
      // Luminous coastal shelf glow, fine copperplate double waterline, and crisp mineral shoreline
      {
        id: "coast-shelf",
        type: "line",
        source: COASTLINE_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": PALETTE.seaShelf,
          "line-opacity": 0.48,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 9, 6, 12, 10, 16],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 6, 10, 10],
        },
      },
      {
        id: "coast-glow",
        type: "line",
        source: COASTLINE_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": PALETTE.seaGlow,
          "line-opacity": 0.56,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 2.6, 6, 3.4, 10, 4.4],
          "line-blur": 1.4,
        },
      },
      {
        id: "coast-waterline",
        type: "line",
        source: COASTLINE_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": PALETTE.coastWaterline,
          "line-opacity": 0.28,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.65, 6, 0.8, 10, 0.95],
          "line-gap-width": ["interpolate", ["linear"], ["zoom"], 3, 2.2, 6, 3.0, 10, 3.8],
        },
      },
      {
        id: "coastline",
        type: "line",
        source: COASTLINE_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": PALETTE.coastline,
          "line-opacity": 0.92,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.75, 6, 0.95, 10, 1.25, 13, 1.5],
        },
      },
      // Soft alluvial bank casing so major rivers read cleanly across deep hillshade
      {
        id: "rivers-casing",
        type: "line",
        source: RIVERS_SOURCE,
        filter: IS_NAMED_MAJOR_RIVER,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": PALETTE.riverCasing,
          "line-opacity": riverCasingOpacityExpression(),
          "line-blur": 0.65,
          "line-width": [
            "interpolate", ["linear"], ["zoom"],
            3, ["*", ["case", IS_PRIMARY_RIVER, 2.6, 2.1], RIVER_TAPER],
            5.5, ["*", ["case", IS_PRIMARY_RIVER, 3.5, 2.9], RIVER_TAPER],
            8, ["*", ["case", IS_PRIMARY_RIVER, 4.6, 3.8], RIVER_TAPER],
            11, ["*", ["case", IS_PRIMARY_RIVER, 5.9, 4.9], RIVER_TAPER],
            13, ["*", ["case", IS_PRIMARY_RIVER, 7.0, 5.8], RIVER_TAPER],
          ],
        },
      },
      // Narrow mineral blue 3-tier hydrography tapering from slender headwaters to broad lower plains
      {
        id: "rivers",
        type: "line",
        source: RIVERS_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": [
            "case",
            IS_PRIMARY_RIVER, PALETTE.riverMajor,
            IS_PRINCIPAL_RIVER, PALETTE.riverPrincipal,
            IS_HEARTLAND_TRIBUTARY, PALETTE.riverPrincipal,
            PALETTE.riverMinor,
          ],
          "line-width": [
            "interpolate", ["linear"], ["zoom"],
            3, ["*", ["case", IS_PRIMARY_RIVER, 1.4, IS_PRINCIPAL_RIVER, 1.08, IS_HEARTLAND_TRIBUTARY, 0.85, 0.6], RIVER_TAPER],
            5.5, ["*", ["case", IS_PRIMARY_RIVER, 2.0, IS_PRINCIPAL_RIVER, 1.58, IS_HEARTLAND_TRIBUTARY, 1.25, 0.95], RIVER_TAPER],
            8, ["*", ["case", IS_PRIMARY_RIVER, 2.8, IS_PRINCIPAL_RIVER, 2.22, IS_HEARTLAND_TRIBUTARY, 1.75, 1.4], RIVER_TAPER],
            11, ["*", ["case", IS_PRIMARY_RIVER, 3.75, IS_PRINCIPAL_RIVER, 3.0, IS_HEARTLAND_TRIBUTARY, 2.35, 2.0], RIVER_TAPER],
            13, ["*", ["case", IS_PRIMARY_RIVER, 4.5, IS_PRINCIPAL_RIVER, 3.7, IS_HEARTLAND_TRIBUTARY, 2.85, 2.55], RIVER_TAPER],
          ],
          "line-opacity": riverOpacityExpression(),
        },
      },
    ],
  };
}
