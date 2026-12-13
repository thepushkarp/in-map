import * as THREE from "three";
import { createSlotMaterial, type MaterialSlot } from "./materials";

export interface PartOptions {
  /** Base sRGB hex color for this architectural part. */
  color: number;
  /** Deterministic tonal jitter amplitude applied per part (default 0.03). */
  variation?: number;
  /** True for crisp faceted masonry/rock normals; false preserves smooth normals. */
  flat?: boolean;
  /** Subtle spatial mineral stone grain amplitude (default 0.024). */
  grain?: number;
  /** Ground contact AO strength (0..1, default 1; set 0 for dark recesses). */
  groundAo?: number;
  /** Directional top highlight / overhang shadow strength (0..1, default 1). */
  reliefShade?: number;
  /** Optional world-space transform applied before merging. */
  matrix?: THREE.Matrix4;
  /** Optional per-vertex height-based color tint callback (local y -> hex color). */
  heightTint?: (y: number, x: number, z: number) => number;
}

interface PendingPart {
  geometry: THREE.BufferGeometry;
  baseColor: THREE.Color;
  grain: number;
  groundAo: number;
  reliefShade: number;
  heightTint?: (y: number, x: number, z: number) => number;
}

const SHADOW_UMBER = new THREE.Color(0x3a2b1f);
const HIGHLIGHT_WARM = new THREE.Color(0xfff4dd);

/** Deterministic hash in [-1, 1] for subtle, reproducible hand-painted variation. */
export function hashSigned(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return (s - Math.floor(s)) * 2 - 1;
}

/** Smooth Hermite interpolation clamped to [0, 1]. */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Collects procedural architectural primitives per MaterialSlot, bakes tactile
 * hand-painted sandstone/shadow vertex colors, normalizes the combined sculpture
 * to ground y = 0, centered x/z, front +Z, max dimension = 1, and merges each
 * material slot into a single low-draw-call Mesh.
 */
export class MiniatureBuilder {
  private readonly buckets = new Map<MaterialSlot, PendingPart[]>();
  private partCounter = 0;

  /** Adds a BufferGeometry to a material bucket. Disposes `source` if `disposeSource` is true. */
  addGeometry(
    source: THREE.BufferGeometry,
    slot: MaterialSlot,
    opts: PartOptions,
    disposeSource = false,
  ): void {
    const flat = opts.flat ?? true;
    const work = source.clone();

    if (!flat && !work.getAttribute("normal")) {
      work.computeVertexNormals();
    }
    if (opts.matrix) {
      work.applyMatrix4(opts.matrix);
    }

    const nonIndexed = work.index ? work.toNonIndexed() : work;
    if (nonIndexed !== work) {
      work.dispose();
    }

    if (flat) {
      nonIndexed.computeVertexNormals();
    } else if (!nonIndexed.getAttribute("normal")) {
      nonIndexed.computeVertexNormals();
    }

    if (disposeSource) {
      source.dispose();
    }

    const partIndex = this.partCounter++;
    const variation = opts.variation ?? 0.03;
    const baseColor = new THREE.Color(opts.color);

    if (variation > 0) {
      const delta = hashSigned(partIndex + 1.37) * variation;
      const warmShift = hashSigned(partIndex * 3.1 + 7.9) * (variation * 0.45);
      baseColor.r = Math.max(0, baseColor.r * (1 + delta + warmShift));
      baseColor.g = Math.max(0, baseColor.g * (1 + delta));
      baseColor.b = Math.max(0, baseColor.b * (1 + delta - warmShift * 0.8));
    }

    let list = this.buckets.get(slot);
    if (!list) {
      list = [];
      this.buckets.set(slot, list);
    }

    list.push({
      geometry: nonIndexed,
      baseColor,
      grain: opts.grain ?? (slot === "recess" ? 0.008 : 0.024),
      groundAo: opts.groundAo ?? (slot === "recess" ? 0.15 : 1),
      reliefShade: opts.reliefShade ?? (slot === "recess" ? 0.1 : 1),
      heightTint: opts.heightTint,
    });
  }

  /** Adds an axis-aligned box whose bottom face rests at `yBottom`. */
  addBoxBase(
    w: number,
    h: number,
    d: number,
    x: number,
    yBottom: number,
    z: number,
    slot: MaterialSlot,
    opts: Omit<PartOptions, "matrix"> & { rotY?: number; rotX?: number; rotZ?: number },
  ): void {
    const { rotX, rotY, rotZ, ...rest } = opts;
    const geo = new THREE.BoxGeometry(w, h, d);
    const matrix = new THREE.Matrix4();
    if (rotX || rotY || rotZ) {
      const euler = new THREE.Euler(rotX ?? 0, rotY ?? 0, rotZ ?? 0);
      matrix.makeRotationFromEuler(euler);
    }
    matrix.setPosition(x, yBottom + h * 0.5, z);
    this.addGeometry(geo, slot, { ...rest, flat: rest.flat ?? true, matrix }, true);
  }

  /** Adds a vertical cylinder/frustum whose bottom face rests at `yBottom`. */
  addCylinderBase(
    rTop: number,
    rBottom: number,
    h: number,
    radialSegments: number,
    x: number,
    yBottom: number,
    z: number,
    slot: MaterialSlot,
    opts: Omit<PartOptions, "matrix"> & { rotY?: number; openEnded?: boolean },
  ): void {
    const { rotY, openEnded, ...rest } = opts;
    const geo = new THREE.CylinderGeometry(
      rTop,
      rBottom,
      h,
      radialSegments,
      1,
      openEnded ?? false,
    );
    const matrix = new THREE.Matrix4();
    if (rotY) {
      matrix.makeRotationY(rotY);
    }
    matrix.setPosition(x, yBottom + h * 0.5, z);
    this.addGeometry(geo, slot, { ...rest, matrix }, true);
  }

  /**
   * Adds a smoothly revolved lathe form (points ordered bottom -> top) with its
   * local origin placed at `(x, yBottom, z)`.
   */
  addLatheBase(
    points: readonly [number, number][],
    segments: number,
    x: number,
    yBottom: number,
    z: number,
    slot: MaterialSlot,
    opts: Omit<PartOptions, "matrix"> & { rotY?: number },
  ): void {
    const { rotY, ...rest } = opts;
    const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(vecs, segments);
    const matrix = new THREE.Matrix4();
    if (rotY) {
      matrix.makeRotationY(rotY);
    }
    matrix.setPosition(x, yBottom, z);
    this.addGeometry(geo, slot, { ...rest, flat: rest.flat ?? false, matrix }, true);
  }

  /**
   * Builds a normalized THREE.Group:
   * - ground at y = 0
   * - centered on x and z
   * - largest bounding dimension normalized to 1
   * - identity transform on returned group and all child meshes
   */
  build(name: string): THREE.Group {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const parts of this.buckets.values()) {
      for (const part of parts) {
        const pos = part.geometry.getAttribute("position");
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const z = pos.getZ(i);
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }
    }

    const group = new THREE.Group();
    group.name = name;

    if (!Number.isFinite(minX)) {
      return group;
    }

    const sizeX = maxX - minX;
    const sizeY = maxY - minY;
    const sizeZ = maxZ - minZ;
    const maxDim = Math.max(sizeX, sizeY, sizeZ);
    const scale = maxDim > 0 ? 1 / maxDim : 1;
    const centerX = (minX + maxX) * 0.5;
    const centerZ = (minZ + maxZ) * 0.5;

    const tmpColor = new THREE.Color();
    const tintColor = new THREE.Color();

    for (const [slot, parts] of this.buckets.entries()) {
      let totalVertices = 0;
      for (const part of parts) {
        totalVertices += part.geometry.getAttribute("position").count;
      }
      if (totalVertices === 0) continue;

      const positions = new Float32Array(totalVertices * 3);
      const normals = new Float32Array(totalVertices * 3);
      const colors = new Float32Array(totalVertices * 3);

      let offset = 0;
      for (const part of parts) {
        const pos = part.geometry.getAttribute("position");
        const norm = part.geometry.getAttribute("normal");

        for (let i = 0; i < pos.count; i++) {
          const rawX = pos.getX(i);
          const rawY = pos.getY(i);
          const rawZ = pos.getZ(i);

          const x = (rawX - centerX) * scale;
          const y = (rawY - minY) * scale;
          const z = (rawZ - centerZ) * scale;

          let nx = norm ? norm.getX(i) : 0;
          let ny = norm ? norm.getY(i) : 1;
          let nz = norm ? norm.getZ(i) : 0;
          const nLen = Math.hypot(nx, ny, nz);
          if (nLen > 1e-6) {
            nx /= nLen;
            ny /= nLen;
            nz /= nLen;
          } else {
            nx = 0;
            ny = 1;
            nz = 0;
          }

          const idx = offset * 3;
          positions[idx] = x;
          positions[idx + 1] = y;
          positions[idx + 2] = z;

          normals[idx] = nx;
          normals[idx + 1] = ny;
          normals[idx + 2] = nz;

          // Base or height-driven linear stone color
          if (part.heightTint) {
            tintColor.setHex(part.heightTint(rawY, rawX, rawZ));
            tmpColor.copy(tintColor);
          } else {
            tmpColor.copy(part.baseColor);
          }

          // Subtle spatial mineral stone grain (prevents synthetic flat CGI look)
          if (part.grain > 0) {
            const g =
              (Math.sin(x * 31.7 + y * 19.3) * Math.cos(z * 27.1 - y * 15.7) +
                0.5 * Math.sin((x + z) * 53.0 + y * 41.0)) *
              (part.grain * 0.67);
            const factor = 1 + g;
            tmpColor.r *= factor;
            tmpColor.g *= factor;
            tmpColor.b *= factor;
          }

          // Soft directional architectural relief shading (warm sunlit tops, umber overhangs)
          if (part.reliefShade > 0) {
            if (ny > 0.25) {
              const lift = smoothstep(0.25, 0.98, ny) * 0.08 * part.reliefShade;
              tmpColor.lerp(HIGHLIGHT_WARM, lift);
            } else if (ny < -0.18) {
              const shade = smoothstep(-0.18, -0.95, ny) * 0.26 * part.reliefShade;
              tmpColor.lerp(SHADOW_UMBER, shade);
            }
          }

          // Warm ground-contact ambient occlusion near y = 0
          if (part.groundAo > 0) {
            const ao = (1 - smoothstep(0.0, 0.14, y)) * 0.2 * part.groundAo;
            if (ao > 0) {
              tmpColor.lerp(SHADOW_UMBER, ao);
            }
          }

          colors[idx] = Math.max(0, Math.min(1, tmpColor.r));
          colors[idx + 1] = Math.max(0, Math.min(1, tmpColor.g));
          colors[idx + 2] = Math.max(0, Math.min(1, tmpColor.b));

          offset++;
        }

        part.geometry.dispose();
      }

      const merged = new THREE.BufferGeometry();
      merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
      merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      merged.computeBoundingBox();
      merged.computeBoundingSphere();

      const mesh = new THREE.Mesh(merged, createSlotMaterial(slot));
      mesh.name = `${name}_${slot}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }

    this.buckets.clear();
    return group;
  }
}
