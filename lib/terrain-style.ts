import type {
  ColorReliefLayerSpecification,
  ExpressionSpecification,
  HillshadeLayerSpecification,
  RasterDEMSourceSpecification,
  SkySpecification,
  TerrainSpecification,
} from "maplibre-gl";
import { PALETTE } from "./palette";
import {
  TERRAIN_BOUNDS,
  TERRAIN_ENCODING,
  TERRAIN_EXAGGERATION,
  TERRAIN_MAX_ZOOM,
  TERRAIN_PATH,
  TERRAIN_TILE_SIZE,
} from "./terrain";
import { TERRAIN_DETAIL_BOUNDS, TERRAIN_DETAIL_ZOOM } from "./terrain-detail";

/** Separate raster-dem source IDs so 3D terrain mesh, base relief, and local z10 detail never contend. */
export const TERRAIN_SOURCE = "terrain";
export const RELIEF_DEM_SOURCE = "relief-dem";
export const RELIEF_DETAIL_DEM_SOURCE = "relief-detail-dem";

export const COLOR_RELIEF_LAYER = "color-relief";
export const HILLSHADE_LAYER = "relief";
export const HILLSHADE_DETAIL_LAYER = "relief-detail";

/**
 * Hypsometric colour ramp calibrated to South Asian physiography:
 * muted sage greens across 0–250m alluvial & coastal plains -> warm ochre plateaus ->
 * straw Deccan & Vindhya highlands -> sienna/umber Himalayan flanks -> Tibetan stone -> snow peaks.
 */
const COLOR_RELIEF_RAMP: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["elevation"],
  -100, PALETTE.hypsoLowland,
  0, PALETTE.hypsoCoastalSage,
  50, PALETTE.hypsoLowerPlain,
  120, PALETTE.hypsoMidPlain,
  190, PALETTE.hypsoUpperPlain,
  250, PALETTE.hypsoPlainTransition,
  400, PALETTE.hypsoPlateauLow,
  650, PALETTE.hypsoHighlandStraw,
  1000, PALETTE.hypsoUplandOchre,
  1550, PALETTE.hypsoFoothillSienna,
  2400, PALETTE.hypsoMidUmber,
  3400, PALETTE.hypsoHighUmber,
  4350, PALETTE.hypsoTibetanSteppe,
  5100, PALETTE.hypsoHighPlateau,
  5850, PALETTE.hypsoSnowline,
  8500, PALETTE.hypsoSnowPeak,
];

export function buildTerrariumSource(): RasterDEMSourceSpecification {
  return {
    type: "raster-dem",
    encoding: TERRAIN_ENCODING,
    tiles: [`${TERRAIN_PATH}/{z}/{x}/{y}.png`],
    bounds: TERRAIN_BOUNDS,
    tileSize: TERRAIN_TILE_SIZE,
    maxzoom: TERRAIN_MAX_ZOOM,
  };
}

/**
 * Supplemental hillshade-only z10 DEM source bounded to the sparse site-coverage envelope.
 * Uncovered gap tiles inside the box are routed via `transformTerrainRequest` to an empty data URI
 * so MapLibre treats them as no-DEM tiles without network requests or border-backfill seams.
 */
export function buildDetailTerrariumSource(): RasterDEMSourceSpecification {
  return {
    type: "raster-dem",
    encoding: TERRAIN_ENCODING,
    tiles: [`${TERRAIN_PATH}/{z}/{x}/{y}.png`],
    bounds: TERRAIN_DETAIL_BOUNDS,
    tileSize: TERRAIN_TILE_SIZE,
    minzoom: TERRAIN_DETAIL_ZOOM,
    maxzoom: TERRAIN_DETAIL_ZOOM,
  };
}

export function buildTerrainSpec(exaggeration: number = TERRAIN_EXAGGERATION): TerrainSpecification {
  return {
    source: TERRAIN_SOURCE,
    exaggeration,
  };
}

export function buildSkySpec(): SkySpecification {
  return {
    "sky-color": PALETTE.sky,
    "horizon-color": PALETTE.skyHorizon,
    "fog-color": PALETTE.skyFog,
    "sky-horizon-blend": 0.65,
    "horizon-fog-blend": 0.72,
    "fog-ground-blend": 0.45,
  };
}

export function buildColorReliefLayer(): ColorReliefLayerSpecification {
  return {
    id: COLOR_RELIEF_LAYER,
    type: "color-relief",
    source: RELIEF_DEM_SOURCE,
    paint: {
      "color-relief-color": COLOR_RELIEF_RAMP,
      "color-relief-opacity": 0.96,
      resampling: "linear",
    },
  };
}

/**
 * Three-azimuth multidirectional hillshade oriented across the NW quadrant (315°, 355°, 270°)
 * so the WNW–ESE Himalayas/Vindhyas and NNW–SSE Western Ghats catch sculptural relief at both
 * country scale and close site zoom.
 */
export function buildHillshadeLayer(): HillshadeLayerSpecification {
  return {
    id: HILLSHADE_LAYER,
    type: "hillshade",
    source: RELIEF_DEM_SOURCE,
    paint: {
      "hillshade-method": "multidirectional",
      "hillshade-illumination-direction": [315, 355, 270],
      "hillshade-illumination-altitude": [38, 42, 34],
      "hillshade-illumination-anchor": "map",
      "hillshade-exaggeration": [
        "interpolate",
        ["linear"],
        ["zoom"],
        3, 0.62,
        5.5, 0.74,
        8, 0.68,
        11, 0.62,
        13, 0.58,
      ],
      "hillshade-shadow-color": [
        PALETTE.reliefShadow,
        PALETTE.reliefShadowWarm,
        PALETTE.reliefShadowDeep,
      ],
      "hillshade-highlight-color": [
        PALETTE.reliefHighlight,
        PALETTE.reliefHighlightWarm,
        PALETTE.reliefHighlightSoft,
      ],
      resampling: "linear",
    },
  };
}

/**
 * Supplemental close-range warm multidirectional hillshade driven by local z10 Terrarium tiles.
 * Only active from map zoom 9+, fading smoothly in via hillshade-exaggeration for crisp site micro-relief.
 */
export function buildDetailHillshadeLayer(): HillshadeLayerSpecification {
  return {
    id: HILLSHADE_DETAIL_LAYER,
    type: "hillshade",
    source: RELIEF_DETAIL_DEM_SOURCE,
    minzoom: 9,
    paint: {
      "hillshade-method": "multidirectional",
      "hillshade-illumination-direction": [315, 355, 270],
      "hillshade-illumination-altitude": [32, 36, 28],
      "hillshade-illumination-anchor": "map",
      "hillshade-exaggeration": [
        "interpolate",
        ["linear"],
        ["zoom"],
        9, 0,
        9.8, 0.48,
        11, 0.68,
        12.5, 0.73,
      ],
      "hillshade-shadow-color": [
        PALETTE.reliefDetailShadow,
        PALETTE.reliefDetailShadowWarm,
        PALETTE.reliefDetailShadowDeep,
      ],
      "hillshade-highlight-color": [
        PALETTE.reliefHighlight,
        PALETTE.reliefHighlightWarm,
        PALETTE.reliefHighlightSoft,
      ],
      resampling: "linear",
    },
  };
}
