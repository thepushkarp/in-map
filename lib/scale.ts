/**
 * Width of the scale bar, and of the zoom buttons above it, which share one column.
 * Retained as a baseline constant; `scaleMetrics` adapts the rendered bar width to rounded steps.
 */
export const SCALE_WIDTH_PX = 56;

const EARTH_CIRCUMFERENCE_M = 40_075_016.686;
/** MapLibre's raster-style tile size: the world is this many pixels wide at zoom 0. */
const WORLD_SIZE_AT_ZOOM_0_PX = 512;

export type ScaleMetrics = {
  label: string;
  widthPx: number;
  meters: number;
};

export const SCALE_STEPS_M = [
  10,
  20,
  25,
  50,
  100,
  200,
  250,
  500,
  1_000,
  2_000,
  2_500,
  5_000,
  10_000,
  20_000,
  25_000,
  50_000,
  100_000,
  200_000,
  250_000,
  500_000,
  1_000_000,
  2_000_000,
] as const;

const MIN_SCALE_BAR_PX = 44;
const MAX_SCALE_BAR_PX = 112;

/** Ground distance covered by one screen pixel in Web Mercator at the given latitude and zoom. */
export function metersPerPixel(latitude: number, zoom: number): number {
  return (
    (EARTH_CIRCUMFERENCE_M * Math.cos((latitude * Math.PI) / 180)) /
    (WORLD_SIZE_AT_ZOOM_0_PX * 2 ** zoom)
  );
}

/** Label for a distance: whole metres below 1 km, one decimal below 10 km, whole kilometres above. */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

/** Clean cartographic label for rounded scale steps without trailing ".0" clutter. */
function formatScaleStep(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  if (Number.isInteger(km)) return `${km} km`;
  return `${Number(km.toFixed(1))} km`;
}

/**
 * Picks a clean cartographic step from `SCALE_STEPS_M` whose pixel width fits within [44, 112]
 * closest to `idealWidthPx` (falling back to the nearest step at extreme zooms).
 */
export function scaleMetrics(
  latitude: number,
  zoom: number,
  idealWidthPx = 72,
): ScaleMetrics {
  const mpp = metersPerPixel(latitude, zoom);
  if (!Number.isFinite(mpp) || mpp <= 0) {
    const meters = SCALE_STEPS_M[0];
    return {
      label: formatScaleStep(meters),
      widthPx: Math.max(1, Math.round(idealWidthPx)),
      meters,
    };
  }

  let bestInRange: number | null = null;
  let bestInRangeDelta = Number.POSITIVE_INFINITY;

  let bestOverall: number = SCALE_STEPS_M[0];
  let bestOverallDelta = Number.POSITIVE_INFINITY;

  for (const step of SCALE_STEPS_M) {
    const rawWidth = step / mpp;
    const delta = Math.abs(rawWidth - idealWidthPx);

    if (delta < bestOverallDelta) {
      bestOverallDelta = delta;
      bestOverall = step;
    }

    if (rawWidth >= MIN_SCALE_BAR_PX && rawWidth <= MAX_SCALE_BAR_PX && delta < bestInRangeDelta) {
      bestInRangeDelta = delta;
      bestInRange = step;
    }
  }

  const chosen = bestInRange ?? bestOverall;
  return {
    label: formatScaleStep(chosen),
    widthPx: Math.max(1, Math.round(chosen / mpp)),
    meters: chosen,
  };
}

/** Rounded cartographic scale label for the current latitude and zoom. */
export function scaleLabel(latitude: number, zoom: number): string {
  return scaleMetrics(latitude, zoom).label;
}
