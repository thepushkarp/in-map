import type { ExpressionSpecification, RasterLayerSpecification, RasterSourceSpecification, StyleSpecification } from "maplibre-gl";
import { PALETTE } from "./palette";
import { TERRAIN_BOUNDS } from "./terrain";
import {
  COLOR_RELIEF_LAYER,
  HILLSHADE_DETAIL_LAYER,
  HILLSHADE_LAYER,
  RELIEF_DEM_SOURCE,
  RELIEF_DETAIL_DEM_SOURCE,
  TERRAIN_SOURCE,
  buildColorReliefLayer,
  buildDetailHillshadeLayer,
  buildDetailTerrariumSource,
  buildHillshadeLayer,
  buildSkySpec,
  buildTerrainSpec,
  buildTerrariumSource,
} from "./terrain-style";

export const LAND_SOURCE = "land";
export const OCEAN_SOURCE = "ocean";
export const COASTLINE_SOURCE = "coastline";
export const RIVERS_SOURCE = "rivers";
export const SATELLITE_SOURCE = "satellite";
export const SATELLITE_LAYER = "satellite-imagery";
export {
  COLOR_RELIEF_LAYER,
  HILLSHADE_DETAIL_LAYER,
  HILLSHADE_LAYER,
  RELIEF_DEM_SOURCE,
  RELIEF_DETAIL_DEM_SOURCE,
  TERRAIN_SOURCE,
};

/**
 * High-speed global CDN satellite imagery (Esri World Imagery, up to z17 / ~0.3m close-range detail)
 * across two CDN hostnames for parallel tile streaming without patchy loading.
 */
export const SATELLITE_TILE_URLS: string[] = [
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
];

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
    3, 0.78,
    7.5, 0.84,
    10.5, 0.88,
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
    minzoom: 0,
    layout: {
      visibility: "visible",
    },
    paint: {
      "raster-opacity": satelliteOpacityExpression(),
      "raster-saturation": -0.24,
      "raster-contrast": 0.02,
      "raster-brightness-min": 0.12,
      "raster-brightness-max": 0.96,
      "raster-hue-rotate": -6,
      "raster-resampling": "linear",
      "raster-fade-duration": 0,
    },
  };
}

/** Softened local z10 hillshade over satellite imagery so DEM shadows don't fight photo lighting. */
export function detailHillshadeExaggerationExpression(): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    9, 0,
    9.8, 0.22,
    11, 0.28,
    12.5, 0.3,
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
 * Physical-only handcrafted historical satellite atlas basemap (no political boundaries or site layers):
 *   mineral teal sea -> continuous land -> hypsometric color-relief underlay ->
 *   base multidirectional hillshade -> warm historical-toned Sentinel-2 satellite ->
 *   supplemental local z10 hillshade (z9+) -> clean ocean mask ->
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
      [TERRAIN_SOURCE]: buildTerrariumSource(),
      [RELIEF_DEM_SOURCE]: buildTerrariumSource(),
      [RELIEF_DETAIL_DEM_SOURCE]: buildDetailTerrariumSource(),
      [SATELLITE_SOURCE]: buildSatelliteSource(),
    },
    ...(enableTerrain
      ? {
          terrain: buildTerrainSpec(options.terrainExaggeration),
          sky: buildSkySpec(),
        }
      : {}),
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
      buildHillshadeLayer(),
      buildSatelliteLayer(),
      buildDetailHillshadeLayer(),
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
            3, ["case", IS_PRIMARY_RIVER, 2.6, 2.1],
            5.5, ["case", IS_PRIMARY_RIVER, 3.5, 2.9],
            8, ["case", IS_PRIMARY_RIVER, 4.6, 3.8],
            11, ["case", IS_PRIMARY_RIVER, 5.9, 4.9],
            13, ["case", IS_PRIMARY_RIVER, 7.0, 5.8],
          ],
        },
      },
      // Narrow mineral blue 3-tier hydrography scaling smoothly to close site zoom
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
            PALETTE.riverMinor,
          ],
          "line-width": [
            "interpolate", ["linear"], ["zoom"],
            3, ["case", IS_PRIMARY_RIVER, 1.35, IS_PRINCIPAL_RIVER, 1.05, 0.6],
            5.5, ["case", IS_PRIMARY_RIVER, 1.95, IS_PRINCIPAL_RIVER, 1.55, 0.95],
            8, ["case", IS_PRIMARY_RIVER, 2.75, IS_PRINCIPAL_RIVER, 2.2, 1.4],
            11, ["case", IS_PRIMARY_RIVER, 3.7, IS_PRINCIPAL_RIVER, 3.0, 2.0],
            13, ["case", IS_PRIMARY_RIVER, 4.5, IS_PRINCIPAL_RIVER, 3.7, 2.55],
          ],
          "line-opacity": riverOpacityExpression(),
        },
      },
    ],
  };
}
