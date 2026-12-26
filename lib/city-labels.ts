import type { City } from "@/data/cities";
import { rectInsideBounds, rectsOverlap, type Rect, type LabelSize } from "./hits";

export type CityLabel = {
  city: City;
  text: string;
  dx: number;
  dy: number;
  box: Rect;
};

export type CityLabelSiteObstacle = {
  x: number;
  y: number;
  box: Rect;
};

export type CityLabelOptions = {
  siteObstacles?: readonly CityLabelSiteObstacle[];
  /** Soft visual obstacles (e.g. rendered 2D cluster seals & unclustered icons below z6.5). */
  softObstacles?: readonly Rect[];
  coLocatedRadiusPx?: number;
};

export type CityDotState = "visible" | "dot-hidden" | "hidden";

const CITY_DOT_COLLISION_RADIUS_PX = 7;
const CAPITAL_DOT_COLLISION_RADIUS_PX = 9;
const CITY_DOT_OVERVIEW_MAX_ZOOM = 6.5;

/**
 * Classifies each city's overview dot marker against rendered 2D cluster seals & site icons
 * so city dots (including the capital emblem) never punch concentric circles through cluster
 * numerals. Labelled colliding cities keep their text with `dot-hidden`; unlabelled colliding
 * cities are fully `hidden` until zoomed in (`>= z6.5`) or unobstructed.
 */
export function classifyCityDotVisibility(
  points: readonly { city: City; x: number; y: number }[],
  placedLabels: readonly CityLabel[],
  iconObstacles: readonly Rect[],
  zoom: number,
): Record<string, CityDotState> {
  const result: Record<string, CityDotState> = {};
  if (zoom >= CITY_DOT_OVERVIEW_MAX_ZOOM || iconObstacles.length === 0) {
    for (const { city } of points) {
      result[city.name] = "visible";
    }
    return result;
  }

  const labelledNames = new Set(placedLabels.map((item) => item.city.name));
  for (const { city, x, y } of points) {
    const radius =
      city.tier === "capital" ? CAPITAL_DOT_COLLISION_RADIUS_PX : CITY_DOT_COLLISION_RADIUS_PX;
    const dotRect: Rect = {
      left: x - radius,
      right: x + radius,
      top: y - radius,
      bottom: y + radius,
    };
    const collides = iconObstacles.some((obs) => rectsOverlap(dotRect, obs));
    if (!collides) {
      result[city.name] = "visible";
    } else if (labelledNames.has(city.name)) {
      result[city.name] = "dot-hidden";
    } else {
      result[city.name] = "hidden";
    }
  }
  return result;
}

/** Principal Gupta-age cities guaranteed soft-obstacle fallback at overview zoom while clearing hard obstacles. */
export const PRIMARY_OVERVIEW_CITIES: ReadonlySet<string> = new Set([
  "Pataliputra",
  "Ujjayini",
  "Mathura",
  "Prayaga",
  "Vidisha",
]);

const DEFAULT_COLOCATED_RADIUS_PX = 16;

function gapsForCity(city: City, zoom: number): readonly number[] {
  if (city.tier === "capital") {
    if (zoom >= 8) return [12, 22, 34, 48, 64, 80];
    if (zoom >= 6) return [12, 18, 26];
    return [11, 17, 24];
  }
  if (zoom >= 8) return [8, 18, 30, 44, 60, 78];
  if (zoom >= 6) return [8, 15, 22];
  return [7, 12, 18];
}

function compassOffsets(city: City, w: number, h: number, gap: number): readonly [number, number][] {
  // Capital (Pataliputra) prefers North/Northeast/East first so it sits cleanly in the open
  // plain north of the Ganga rather than over Nalanda / Bodh Gaya / Magadha to the south.
  if (city.tier === "capital") {
    return [
      [0, -(h + gap)],
      [w + gap, -(h + gap)],
      [w + gap, 0],
      [-(w + gap), -(h + gap)],
      [-(w + gap), 0],
      [0, h + gap],
      [w + gap, h + gap],
      [-(w + gap), h + gap],
    ];
  }
  return [
    [w + gap, 0],
    [-(w + gap), 0],
    [0, -(h + gap)],
    [0, h + gap],
    [w + gap, -(h + gap)],
    [-(w + gap), -(h + gap)],
    [w + gap, h + gap],
    [-(w + gap), h + gap],
  ];
}

function overlapArea(a: Rect, b: Rect): number {
  const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  if (ox <= 0) return 0;
  const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  if (oy <= 0) return 0;
  return ox * oy;
}

export function layoutCityLabels(
  points: readonly { city: City; x: number; y: number }[],
  zoom: number,
  bounds: Rect,
  occupied: readonly Rect[],
  measure: (text: string) => LabelSize,
  options?: CityLabelOptions,
): CityLabel[] {
  const placed: CityLabel[] = [];
  const obstacles = [...occupied];
  const siteObstacles = options?.siteObstacles;
  const softObstacles = options?.softObstacles;
  const coLocatedRadius = options?.coLocatedRadiusPx ?? DEFAULT_COLOCATED_RADIUS_PX;
  const coLocatedRadiusSq = coLocatedRadius * coLocatedRadius;

  cityLoop: for (const { city, x, y } of points) {
    if (!rectInsideBounds({ left: x, right: x, top: y, bottom: y }, bounds)) continue;

    // Exclude site obstacles co-located with this settlement anchor (e.g. Kumrahar at Pataliputra)
    // so the city name can still sit cleanly beside its own dot.
    const activeSiteObstacles = siteObstacles
      ? siteObstacles.filter((obs) => {
          const dx = obs.x - x;
          const dy = obs.y - y;
          return dx * dx + dy * dy > coLocatedRadiusSq;
        })
      : undefined;

    const clearHard = (box: Rect) =>
      rectInsideBounds(box, bounds) &&
      !obstacles.some((r) => rectsOverlap(r, box)) &&
      (!activeSiteObstacles || !activeSiteObstacles.some((obs) => rectsOverlap(obs.box, box)));

    const clearSoft = (box: Rect) =>
      !softObstacles || !softObstacles.some((r) => rectsOverlap(r, box));

    const gaps = gapsForCity(city, zoom);
    const names = city.modern && zoom >= 6
      ? [`${city.name} (${city.modern})`, city.name]
      : [city.name];

    // Pass 1: find a slot clear of both hard obstacles AND soft icon/cluster footprints.
    let bestFallback: { text: string; dx: number; dy: number; box: Rect; penalty: number } | null =
      null;

    for (const text of names) {
      const { width, height } = measure(text);
      const w = Math.ceil(width / 2) + 4;
      const h = Math.ceil(height / 2) + 3;
      for (const gap of gaps) {
        const offsets = compassOffsets(city, w, h, gap);
        for (const [dx, dy] of offsets) {
          const box: Rect = {
            left: x + dx - w,
            right: x + dx + w,
            top: y + dy - h,
            bottom: y + dy + h,
          };
          if (!clearHard(box)) continue;
          if (clearSoft(box)) {
            placed.push({ city, text, dx, dy, box });
            obstacles.push({
              left: box.left - 3,
              right: box.right + 3,
              top: box.top - 2,
              bottom: box.bottom + 2,
            });
            continue cityLoop;
          }
          // Capital (Pataliputra) and principal overview anchors get a minimal-overlap fallback
          // against soft cluster/icon footprints while still strictly clearing hard obstacles.
          if ((city.tier === "capital" || PRIMARY_OVERVIEW_CITIES.has(city.name)) && softObstacles) {
            let penalty = 0;
            for (const soft of softObstacles) {
              penalty += overlapArea(box, soft);
            }
            if (!bestFallback || penalty < bestFallback.penalty) {
              bestFallback = { text, dx, dy, box, penalty };
            }
          }
        }
      }
    }

    if (bestFallback) {
      placed.push({
        city,
        text: bestFallback.text,
        dx: bestFallback.dx,
        dy: bestFallback.dy,
        box: bestFallback.box,
      });
      obstacles.push({
        left: bestFallback.box.left - 3,
        right: bestFallback.box.right + 3,
        top: bestFallback.box.top - 2,
        bottom: bestFallback.box.bottom + 2,
      });
    }
  }
  return placed;
}
