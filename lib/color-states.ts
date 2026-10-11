/** Number of pigment washes available for filling states (see `STATE_WASHES` in palette.ts). */
export const STATE_COLOR_COUNT = 5

/**
 * Colours a graph so that no two adjacent nodes share a colour (DSatur heuristic).
 *
 * `neighbors[i]` lists the indices adjacent to node `i`; the relation must be symmetric.
 * Among the colours a node may take, the least-used one wins, so isolated nodes (island
 * territories) spread across the palette instead of all taking colour 0.
 *
 * Throws when `colorCount` colours are not enough, so a boundary-data change that makes the
 * map need a sixth wash fails the data build instead of rendering two same-coloured neighbours.
 */
export function colorGraph(
  neighbors: readonly (readonly number[])[],
  colorCount: number = STATE_COLOR_COUNT,
): number[] {
  const colors: number[] = new Array(neighbors.length).fill(-1)
  const usage: number[] = new Array(colorCount).fill(0)

  for (let step = 0; step < neighbors.length; step++) {
    let next = -1
    let nextSaturation = -1
    for (let node = 0; node < neighbors.length; node++) {
      if (colors[node] !== -1) continue
      const saturation = new Set(
        neighbors[node].map((n) => colors[n]).filter((c) => c !== -1),
      ).size
      if (
        saturation > nextSaturation ||
        (saturation === nextSaturation &&
          neighbors[node].length > neighbors[next].length)
      ) {
        next = node
        nextSaturation = saturation
      }
    }

    const taken = new Set(neighbors[next].map((n) => colors[n]))
    let best = -1
    for (let color = 0; color < colorCount; color++) {
      if (taken.has(color)) continue
      if (best === -1 || usage[color] < usage[best]) best = color
    }
    if (best === -1) {
      throw new Error(
        `colorGraph: node ${next} has neighbours using all ${colorCount} colours`,
      )
    }
    colors[next] = best
    usage[best]++
  }

  return colors
}
