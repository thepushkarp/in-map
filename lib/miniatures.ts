import type * as THREE from "three";
import type { MotifId } from "./motifs";
import { buildMound } from "./miniatures/archaeology";
import { buildMonastery, buildShrine } from "./miniatures/architecture";
import { buildCaveMiniature } from "./miniatures/cave";
import {
  buildAjanta,
  buildAllahabadPillar,
  buildEran,
  buildMahabodhi,
  buildNachna,
  buildNalanda,
  buildUdayagiri,
} from "./miniatures/great-sites";
import { buildSlab } from "./miniatures/inscriptions";
import { buildBhitargaon, buildDeogarh } from "./miniatures/landmarks";
import { buildDhamekh, buildMehrauli, buildPillar } from "./miniatures/relics";
import { buildSanchiMiniature } from "./miniatures/sanchi";
import { buildStupaMiniature } from "./miniatures/stupa";

const MINIATURE_BUILDERS: Readonly<Record<MotifId, () => THREE.Group>> = {
  shrine: buildShrine,
  cave: buildCaveMiniature,
  stupa: buildStupaMiniature,
  monastery: buildMonastery,
  pillar: buildPillar,
  slab: buildSlab,
  mound: buildMound,
  sanchi: buildSanchiMiniature,
  udayagiri: buildUdayagiri,
  nachna: buildNachna,
  bhitargaon: buildBhitargaon,
  deogarh: buildDeogarh,
  nalanda: buildNalanda,
  mahabodhi: buildMahabodhi,
  eran: buildEran,
  mehrauli: buildMehrauli,
  dhamekh: buildDhamekh,
  ajanta: buildAjanta,
  allahabad_pillar: buildAllahabadPillar,
};

/**
 * Creates a procedural 3D architectural miniature sculpture for the given Gupta
 * atlas motif. No WebGL context or renderer is required.
 *
 * Geometry contract:
 * - Ground plane sits flush at y = 0, Y-up, front facade faces +Z
 * - Horizontally centered on X and Z (center.x = 0, center.z = 0)
 * - Largest bounding dimension normalized to 1 (identity transform on Group)
 * - Low draw calls: one merged Mesh per MeshStandardMaterial finish
 */
export function createMiniature(id: MotifId): THREE.Group {
  return MINIATURE_BUILDERS[id]();
}
