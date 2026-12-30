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
  buildHillshadeLayer,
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
export const INDIA_STATES_SOURCE = "india-states";
export const INDIA_STATES_OUTLINE_LAYER = "india-states-outline";
export const INDIA_STATE_HIGHLIGHT_FILL_LAYER = "india-state-highlight-fill";
export const INDIA_STATE_HIGHLIGHT_LINE_LAYER = "india-state-highlight-line";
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

/** MapLibre raster-opacity expression for the streamlined satellite basemap. */
export function satelliteOpacityExpression(): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    3, 0.9,
    6.5, 0.95,
    9.5, 0.98,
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
      "raster-brightness-min": 0.08,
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
 * Streamlined satellite atlas basemap with toggleable historical empire colour washes:
 *   mineral teal sea -> regional land fill -> far/near Esri satellite imagery ->
 *   single lightweight standard hillshade (fading above z7.5) ->
 *   historical empire & neighbour colour washes -> clean ocean mask ->
 *   coastal shelf glow & crisp shoreline -> 3-tier mineral blue hydrography.
 */
export function buildMapStyle(options: MapStyleOptions = {}): StyleSpecification {
  const enableTerrain = options.terrain ?? true;

  return {
    version: 8,
    sources: {
      [LAND_SOURCE]: { type: "geojson", data: "/geo/land.geojson" },
      [OCEAN_SOURCE]: { type: "geojson", data: "/geo/ocean.geojson" },
      [COASTLINE_SOURCE]: { type: "geojson", data: "/geo/coastline.geojson" },
      [RIVERS_SOURCE]: { type: "geojson", data: "/geo/rivers.geojson" },
      [EMPIRES_SOURCE]: { type: "geojson", data: "/geo/empires.geojson" },
      [INDIA_STATES_SOURCE]: { type: "geojson", data: "/geo/india-states.geojson" },
      // The Gupta extent itself is drawn from this source, so it can slide from one reign's outline
      // to the next. It starts empty and is filled by the atlas on demand.
      [EMPIRE_MORPH_SOURCE]: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      [TERRAIN_SOURCE]: buildTerrariumSource(),
      [RELIEF_DEM_SOURCE]: buildReliefSource(),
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
      buildSatelliteFarLayer(),
      buildSatelliteLayer(),
      buildHillshadeLayer(),
      // Historical empire & neighbour luminous watercolour washes (soft diffused edges, no sharp border)
      {
        id: EMPIRE_FILL_LAYER,
        type: "fill",
        source: EMPIRES_SOURCE,
        filter: ["==", ["get", "id"], "__none__"],
        paint: {
          "fill-color": ["get", "fillColor"],
          "fill-opacity": ["case", ["==", ["get", "kind"], "empire"], 0.52, 0.45],
        },
      },
      {
        id: EMPIRE_EDGE_BLUR_LAYER,
        type: "line",
        source: EMPIRES_SOURCE,
        filter: ["==", ["get", "id"], "__none__"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "fillColor"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 28, 7, 44],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 24, 7, 38],
          "line-opacity": 0.56,
        },
      },
      {
        id: EMPIRE_EDGE_DASH_LAYER,
        type: "line",
        source: EMPIRES_SOURCE,
        filter: ["==", ["get", "id"], "__none__"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "fillColor"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 50, 7, 78],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 44, 7, 68],
          "line-opacity": 0.28,
        },
      },
      {
        id: EMPIRE_MORPH_FILL_LAYER,
        type: "fill",
        source: EMPIRE_MORPH_SOURCE,
        paint: { "fill-color": ["get", "fillColor"], "fill-opacity": 0.54 },
      },
      {
        id: EMPIRE_MORPH_EDGE_BLUR_LAYER,
        type: "line",
        source: EMPIRE_MORPH_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "fillColor"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 28, 7, 46],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 24, 7, 40],
          "line-opacity": 0.58,
        },
      },
      {
        id: EMPIRE_MORPH_EDGE_DASH_LAYER,
        type: "line",
        source: EMPIRE_MORPH_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "fillColor"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 52, 7, 80],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 46, 7, 70],
          "line-opacity": 0.3,
        },
      },
      {
        id: "ocean",
        type: "fill",
        source: OCEAN_SOURCE,
        paint: { "fill-color": PALETTE.sea },
      },
      // Luminous coastal shelf glow and crisp mineral shoreline
      {
        id: "coast-shelf",
        type: "line",
        source: COASTLINE_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": PALETTE.seaShelf,
          "line-opacity": 0.45,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 8, 6, 11, 10, 14],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 5, 10, 8],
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
      // Optional modern Indian political state boundaries & active-state filter highlight
      {
        id: INDIA_STATE_HIGHLIGHT_FILL_LAYER,
        type: "fill",
        source: INDIA_STATES_SOURCE,
        filter: ["==", ["get", "name"], "__none__"],
        paint: {
          "fill-color": "#c97a3a",
          "fill-opacity": 0.16,
        },
      },
      {
        id: INDIA_STATES_OUTLINE_LAYER,
        type: "line",
        source: INDIA_STATES_SOURCE,
        layout: {
          visibility: "none",
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#5d4c37",
          "line-opacity": ["interpolate", ["linear"], ["zoom"], 3, 0.52, 7, 0.72],
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.75, 6, 1.15, 10, 1.5],
          "line-dasharray": [3, 2],
        },
      },
      {
        id: INDIA_STATE_HIGHLIGHT_LINE_LAYER,
        type: "line",
        source: INDIA_STATES_SOURCE,
        filter: ["==", ["get", "name"], "__none__"],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#953824",
          "line-opacity": 0.92,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 1.8, 6, 2.4, 10, 3.0],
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
