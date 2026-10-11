/**
 * Width of the scale bar, and of the zoom buttons above it, which share one column. It never
 * changes; only the distance printed above the bar does. Wide enough for a label like "390 km".
 */
export const SCALE_WIDTH_PX = 56;

const EARTH_CIRCUMFERENCE_M = 40_075_016.686;
/** MapLibre's raster-style tile size: the world is this many pixels wide at zoom 0. */
const WORLD_SIZE_AT_ZOOM_0_PX = 512;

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

/** What the fixed-width bar currently measures, as label text. */
export function scaleLabel(latitude: number, zoom: number): string {
  return formatDistance(metersPerPixel(latitude, zoom) * SCALE_WIDTH_PX);
}
