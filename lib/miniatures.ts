import type * as THREE from "three";
import type { MotifId } from "./motifs";
import {
  buildFort,
  buildFoundations,
  buildGateway,
  buildMound,
  buildShelter,
} from "./miniatures/archaeology";
import {
  buildBrickTemple,
  buildMonastery,
  buildShrine,
  buildTerracedTemple,
} from "./miniatures/architecture";
import { buildCaveMiniature } from "./miniatures/cave";
import { buildRockInscription, buildSlab } from "./miniatures/inscriptions";
import { buildBhitargaon, buildDeogarh } from "./miniatures/landmarks";
import {
  buildDhamekh,
  buildMehrauli,
  buildPillar,
  buildTerracedStupa,
} from "./miniatures/relics";
import { buildSanchiMiniature } from "./miniatures/sanchi";
import { buildStupaMiniature } from "./miniatures/stupa";

const MINIATURE_BUILDERS: Readonly<Record<MotifId, () => THREE.Group>> = {
  shrine: buildShrine,
  brick_temple: buildBrickTemple,
  terraced_temple: buildTerracedTemple,
  monastery: buildMonastery,
  gateway: buildGateway,
  stupa: buildStupaMiniature,
  terraced_stupa: buildTerracedStupa,
  cave: buildCaveMiniature,
  shelter: buildShelter,
  slab: buildSlab,
  rock_inscription: buildRockInscription,
  pillar: buildPillar,
  mound: buildMound,
  foundations: buildFoundations,
  fort: buildFort,
  sanchi: buildSanchiMiniature,
  bhitargaon: buildBhitargaon,
  deogarh: buildDeogarh,
  mehrauli: buildMehrauli,
  dhamekh: buildDhamekh,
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
