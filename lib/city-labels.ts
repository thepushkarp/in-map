import type { City } from "@/data/cities";
import { rectInsideBounds, rectsOverlap, type Rect, type LabelSize } from "./hits";

export type CityLabel = {
  city: City;
  text: string;
  dx: number;
  dy: number;
};

export function layoutCityLabels(
  points: readonly { city: City; x: number; y: number }[],
  zoom: number,
  bounds: Rect,
  occupied: readonly Rect[],
  measure: (text: string) => LabelSize,
): CityLabel[] {
  // The 3D models grow much larger than the overview symbols. At overview
  // zoom, keep gaps tight so a city label never drifts hundreds of km away
  // from its settlement dot (e.g. Mathura drifting west into Rajasthan).
  const gaps =
    zoom >= 8 ? [7, 16, 28, 40, 56, 72, 88] : zoom >= 6 ? [7, 14] : [6, 11];
  const placed: CityLabel[] = [];
  const obstacles = [...occupied];
  const clear = (box: Rect) =>
    rectInsideBounds(box, bounds) && !obstacles.some((r) => rectsOverlap(r, box));

  cityLoop: for (const { city, x, y } of points) {
    if (!rectInsideBounds({ left: x, right: x, top: y, bottom: y }, bounds)) continue;
    const names = city.modern && zoom >= 6
      ? [`${city.name} (${city.modern})`, city.name]
      : [city.name];
    for (const text of names) {
      const { width, height } = measure(text);
      const w = Math.ceil(width / 2) + 3;
      const h = Math.ceil(height / 2) + 2;
      for (const gap of gaps) {
        const offsets = [[w + gap, 0], [-w - gap, 0], [0, h + gap], [0, -h - gap]];
        for (const [dx, dy] of offsets) {
          const box = {
            left: x + dx - w, right: x + dx + w,
            top: y + dy - h, bottom: y + dy + h,
          };
          if (!clear(box)) continue;
          placed.push({ city, text, dx, dy });
          obstacles.push(box);
          continue cityLoop;
        }
      }
    }
  }
  return placed;
}
