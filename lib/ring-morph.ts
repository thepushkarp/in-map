/**
 * Helpers for sliding one territory outline into another, so the extent of the empire can be
 * shown growing or shrinking from reign to reign instead of jumping.
 *
 * A ring is a closed list of [lng, lat] points whose last point repeats the first.
 */
export type Ring = [number, number][];

/** Returns `count` points spaced evenly along the ring (the result is open: no repeated point). */
export function resampleRing(ring: readonly (readonly number[])[], count: number): Ring {
  const points = ring.slice(0, -1).map((point) => [point[0], point[1]] as [number, number]);
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lengths.push(length);
    total += length;
  }
  const out: Ring = [];
  let segment = 0;
  let walked = 0;
  for (let k = 0; k < count; k += 1) {
    const target = (total * k) / count;
    while (segment < points.length - 1 && walked + lengths[segment] < target) {
      walked += lengths[segment];
      segment += 1;
    }
    const a = points[segment];
    const b = points[(segment + 1) % points.length];
    const t = lengths[segment] > 0 ? (target - walked) / lengths[segment] : 0;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/** Rotates `ring` so that its points sit as close as possible to the matching points of `reference`. */
export function alignRing(reference: Ring, ring: Ring): Ring {
  const n = reference.length;
  let bestShift = 0;
  let bestCost = Infinity;
  for (let shift = 0; shift < n; shift += 1) {
    let cost = 0;
    for (let i = 0; i < n; i += 4) {
      const a = reference[i];
      const b = ring[(i + shift) % n];
      cost += (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
    }
    if (cost < bestCost) {
      bestCost = cost;
      bestShift = shift;
    }
  }
  return ring.map((_, i) => ring[(i + bestShift) % n]);
}

/** The outline part-way from `from` to `to` (both open, same length), closed for drawing. */
export function blendRings(from: Ring, to: Ring, t: number): Ring {
  const out: Ring = from.map((point, i) => [
    point[0] + (to[i][0] - point[0]) * t,
    point[1] + (to[i][1] - point[1]) * t,
  ]);
  out.push([out[0][0], out[0][1]]);
  return out;
}

/** The same outline drawn smaller around its own middle (used when an extent first appears). */
export function shrinkRing(ring: Ring, scale: number): Ring {
  let cx = 0;
  let cy = 0;
  for (const point of ring) {
    cx += point[0];
    cy += point[1];
  }
  cx /= ring.length;
  cy /= ring.length;
  return ring.map((point) => [cx + (point[0] - cx) * scale, cy + (point[1] - cy) * scale]);
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}
