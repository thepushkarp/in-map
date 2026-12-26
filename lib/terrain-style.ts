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
import {
  TERRAIN_DETAIL_BOUNDS,
  TERRAIN_DETAIL_ZOOM,
  TERRAIN_MID_BOUNDS,
  TERRAIN_MID_MAX_ZOOM,
  TERRAIN_MID_MIN_ZOOM,
} from "./terrain-detail";

/** Separate raster-dem source IDs so 3D terrain mesh, base relief, mid-zoom, and local z10 detail never contend. */
export const TERRAIN_SOURCE = "terrain";
export const RELIEF_DEM_SOURCE = "relief-dem";
export const RELIEF_MID_DEM_SOURCE = "relief-mid-dem";
export const RELIEF_DETAIL_DEM_SOURCE = "relief-detail-dem";

export const COLOR_RELIEF_LAYER = "color-relief";
export const HILLSHADE_LAYER = "relief";
export const HILLSHADE_MID_LAYER = "relief-mid";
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

export function buildTerrariumSource(tileSize: number = TERRAIN_TILE_SIZE): RasterDEMSourceSpecification {
  return {
    type: "raster-dem",
    encoding: TERRAIN_ENCODING,
    tiles: [`${TERRAIN_PATH}/{z}/{x}/{y}.png`],
    bounds: TERRAIN_BOUNDS,
    tileSize,
    maxzoom: TERRAIN_MAX_ZOOM,
  };
}

/**
 * The painted relief (elevation tints and regional hillshade) reads its tiles at twice the display
 * size, so the opening view of the subcontinent needs about a quarter as many elevation tiles.
 * Close views are unaffected: the mid and local hillshade sources take over from zoom 6–7.
 */
export const RELIEF_TILE_SIZE = 512;

export function buildReliefSource(): RasterDEMSourceSpecification {
  return buildTerrariumSource(RELIEF_TILE_SIZE);
}

/** The 3D terrain mesh is switched on only at closer zooms; the overview stays flat and fast. */
export const TERRAIN_MESH_ON_ZOOM = 6.6;
export const TERRAIN_MESH_OFF_ZOOM = 6.2;

/**
 * Mid-zoom subcontinent hillshade-only z7–z8 DEM source bounded to `TERRAIN_MID_BOUNDS`.
 * Uncovered open-ocean gap tiles at z8 are routed via `transformTerrainRequest` to an empty data
 * URI so MapLibre treats them as no-DEM tiles without 404s or border-backfill seams.
 */
export function buildMidTerrariumSource(): RasterDEMSourceSpecification {
  return {
    type: "raster-dem",
    encoding: TERRAIN_ENCODING,
    tiles: [`${TERRAIN_PATH}/{z}/{x}/{y}.png`],
    bounds: TERRAIN_MID_BOUNDS,
    tileSize: TERRAIN_TILE_SIZE,
    minzoom: TERRAIN_MID_MIN_ZOOM,
    maxzoom: TERRAIN_MID_MAX_ZOOM,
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
      "color-relief-opacity": [
        "interpolate",
        ["linear"],
        ["zoom"],
        3, 0.94,
        6.5, 0.72,
        8.5, 0.35,
        10.5, 0.14,
      ],
      resampling: "linear",
    },
  };
}

/**
 * Three-azimuth multidirectional hillshade oriented across the NW quadrant (315°, 355°, 270°)
 * so the WNW–ESE Himalayas/Vindhyas and NNW–SSE Western Ghats catch sculptural relief at country
 * scale, fading cleanly out above z6.2 as z7–z8 mid-zoom DEM relief takes over.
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
        5.5, 0.72,
        6.2, 0.64,
        7.4, 0,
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
 * Mid-zoom subcontinent multidirectional hillshade driven by z7–z8 Terrarium tiles.
 * Crossfades in from z6.2 as base z6 hillshade fades out, keeping regional relief crisp before
 * z10 site detail takes over at close range.
 */
export function buildMidHillshadeLayer(): HillshadeLayerSpecification {
  return {
    id: HILLSHADE_MID_LAYER,
    type: "hillshade",
    source: RELIEF_MID_DEM_SOURCE,
    minzoom: 6.2,
    paint: {
      "hillshade-method": "multidirectional",
      "hillshade-illumination-direction": [315, 355, 270],
      "hillshade-illumination-altitude": [38, 42, 34],
      "hillshade-illumination-anchor": "map",
      "hillshade-exaggeration": [
        "interpolate",
        ["linear"],
        ["zoom"],
        6.2, 0,
        7.2, 0.52,
        8.8, 0.44,
        10.0, 0.14,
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
 * Active from map zoom 8.5+, fading smoothly in via hillshade-exaggeration for crisp site micro-relief.
 */
export function buildDetailHillshadeLayer(): HillshadeLayerSpecification {
  return {
    id: HILLSHADE_DETAIL_LAYER,
    type: "hillshade",
    source: RELIEF_DETAIL_DEM_SOURCE,
    minzoom: 8.5,
    paint: {
      "hillshade-method": "multidirectional",
      "hillshade-illumination-direction": [315, 355, 270],
      "hillshade-illumination-altitude": [32, 36, 28],
      "hillshade-illumination-anchor": "map",
      "hillshade-exaggeration": [
        "interpolate",
        ["linear"],
        ["zoom"],
        8.5, 0,
        9.5, 0.48,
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
