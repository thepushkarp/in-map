import * as THREE from "three";

export type DioramaFootprint = { cornersXZ: readonly [number, number][] };

export type DioramaBuildResult = {
  propsGroup: THREE.Group;
};

interface ColoredPart {
  geometry: THREE.BufferGeometry;
  baseColor: THREE.Color;
  topTint?: THREE.Color;
  bottomShade?: THREE.Color;
}

const FOLIAGE_PALETTE = [0x5d7042, 0x6e824d, 0x4d5e37] as const;
const TRUNK_PALETTE = [0x6e5138, 0x5f4530, 0x795a3f] as const;
const ROCK_PALETTE = [0x9c8469, 0x89735d, 0x766454, 0xa89073] as const;
const PATH_LIGHT = 0xc4a474;
const PATH_MID = 0xb69566;

const CANOPY_HIGHLIGHT = new THREE.Color(0x95aa6e);
const CANOPY_SHADOW = new THREE.Color(0x2f3b22);
const GROUND_SHADOW = new THREE.Color(0x3a2c20);

/** Deterministic 32-bit FNV-1a string hash. */
function fnv1a32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic Mulberry32 PRNG returning floats in [0, 1). */
function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic signed hash in [-1, 1] for quantized rock/canopy vertex displacement. */
function hashSigned(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return (s - Math.floor(s)) * 2 - 1;
}

/** Squared distance from point (px, pz) to segment (ax, az)-(bx, bz). */
function distSqPointToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-10) {
    const ex = px - ax;
    const ez = pz - az;
    return ex * ex + ez * ez;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const cx = ax + t * dx;
  const cz = az + t * dz;
  const ex = px - cx;
  const ez = pz - cz;
  return ex * ex + ez * ez;
}

/** Winding-agnostic point-in-polygon check (2D XZ plane). */
function isPointInPolygonXZ(
  px: number,
  pz: number,
  corners: readonly [number, number][],
): boolean {
  const n = corners.length;
  if (n < 3) return false;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, zi] = corners[i];
    const [xj, zj] = corners[j];
    const intersects =
      zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Returns true if point (x, z) is outside every OBB polygon by at least `clearance`. */
function isClearOfObbs(
  x: number,
  z: number,
  clearance: number,
  localObbs: readonly DioramaFootprint[],
  fallbackRx: number,
  fallbackRz: number,
): boolean {
  if (localObbs.length === 0) {
    const nx = x / Math.max(0.28, fallbackRx * 0.62 + clearance);
    const nz = z / Math.max(0.28, fallbackRz * 0.62 + clearance);
    return nx * nx + nz * nz >= 1;
  }

  const clearSq = clearance * clearance;
  for (const obb of localObbs) {
    const corners = obb.cornersXZ;
    const n = corners.length;
    if (n < 3) continue;
    if (isPointInPolygonXZ(x, z, corners)) return false;
    for (let i = 0; i < n; i++) {
      const [ax, az] = corners[i];
      const [bx, bz] = corners[(i + 1) % n];
      if (distSqPointToSegment(x, z, ax, az, bx, bz) < clearSq) {
        return false;
      }
    }
  }
  return true;
}

/** Checks clearance from the front +Z doorway corridor (`|x| < 0.25 && z > 0.15`). */
function isClearOfFrontCorridor(x: number, z: number, pad: number): boolean {
  return !(Math.abs(x) < 0.25 + pad && z > 0.15 - pad * 0.35);
}

/** Checks minimum distance from a polyline footpath in XZ. */
function isClearOfPath(
  x: number,
  z: number,
  clearance: number,
  pathPts: readonly [number, number][],
): boolean {
  const clearSq = clearance * clearance;
  for (let i = 0; i < pathPts.length - 1; i++) {
    const [ax, az] = pathPts[i];
    const [bx, bz] = pathPts[i + 1];
    if (distSqPointToSegment(x, z, ax, az, bx, bz) < clearSq) return false;
  }
  return true;
}

/** Creates a faceted icosahedron blob with welded vertices; optionally flattened at y = 0. */
function createFacetedBlob(
  rx: number,
  ry: number,
  rz: number,
  seed: number,
  jitterAmp: number,
  flattenBottom: boolean,
): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, 1);
  const geo = base.index ? base.toNonIndexed() : base;
  if (geo !== base) base.dispose();

  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const qx = Math.round(vx * 100);
    const qy = Math.round(vy * 100);
    const qz = Math.round(vz * 100);
    const n = 1 + hashSigned(seed + qx * 1.19 + qy * 2.63 + qz * 3.77) * jitterAmp;
    const ny = flattenBottom ? Math.max(0, (vy + 0.5) / 1.5) : vy;
    pos.setXYZ(i, vx * rx * n, ny * ry * (0.92 + n * 0.08), vz * rz * n);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds a thin segmented flat ochre-earth footpath ribbon resting at y = 0.005. */
function createFootpathGeometry(
  centerline: readonly [number, number][],
  baseHalfWidth: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const y = 0.005;
  const n = centerline.length;
  const leftPts: [number, number][] = [];
  const rightPts: [number, number][] = [];

  for (let i = 0; i < n; i++) {
    const [cx, cz] = centerline[i];
    const prev = centerline[Math.max(0, i - 1)];
    const next = centerline[Math.min(n - 1, i + 1)];
    let tx = next[0] - prev[0];
    let tz = next[1] - prev[1];
    const len = Math.hypot(tx, tz);
    if (len > 1e-6) {
      tx /= len;
      tz /= len;
    } else {
      tx = 0;
      tz = 1;
    }
    // Right perpendicular in XZ
    const rx = tz;
    const rz = -tx;
    const frac = i / Math.max(1, n - 1);
    const taper = 1 - 0.16 * frac + 0.08 * Math.sin(frac * Math.PI);
    const hw = baseHalfWidth * taper;
    leftPts.push([cx - rx * hw, cz - rz * hw]);
    rightPts.push([cx + rx * hw, cz + rz * hw]);
  }

  for (let i = 0; i < n - 1; i++) {
    const [lx0, lz0] = leftPts[i];
    const [rx0, rz0] = rightPts[i];
    const [lx1, lz1] = leftPts[i + 1];
    const [rx1, rz1] = rightPts[i + 1];
    // Upward (+Y) CCW winding
    positions.push(
      lx0, y, lz0,
      lx1, y, lz1,
      rx1, y, rz1,
      lx0, y, lz0,
      rx1, y, rz1,
      rx0, y, rz0,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Merges colored non-indexed parts into a single vertex-colored MeshStandardMaterial Mesh. */
function mergePartsToMesh(parts: ColoredPart[], name: string): THREE.Mesh | null {
  let totalVertices = 0;
  for (const part of parts) {
    totalVertices += part.geometry.getAttribute("position").count;
  }
  if (totalVertices === 0) return null;

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const colors = new Float32Array(totalVertices * 3);
  const tmpColor = new THREE.Color();

  let offset = 0;
  for (const part of parts) {
    const pos = part.geometry.getAttribute("position");
    const norm = part.geometry.getAttribute("normal");

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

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

      tmpColor.copy(part.baseColor);
      // Subtle organic spatial mottling
      const mottle = Math.sin(x * 29.3 + z * 23.7 + y * 17.1) * 0.035;
      tmpColor.r *= 1 + mottle;
      tmpColor.g *= 1 + mottle;
      tmpColor.b *= 1 + mottle;

      if (part.topTint && ny > 0.2) {
        tmpColor.lerp(part.topTint, Math.min(1, (ny - 0.2) * 0.32));
      } else if (part.bottomShade && ny < -0.1) {
        tmpColor.lerp(part.bottomShade, Math.min(1, (-ny - 0.1) * 0.42));
      }

      // Soft ground-contact AO for vertical geometry resting near y = 0
      if (y < 0.055 && ny < 0.96) {
        const ao = (1 - Math.max(0, y) / 0.055) * 0.18;
        tmpColor.lerp(GROUND_SHADOW, ao);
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

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });

  const mesh = new THREE.Mesh(merged, material);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Generates deterministic, lightweight vertex-colored diorama landscaping props
 * (Indian canopy trees, weathered boulders, ochre approach footpath) and Dusk
 * Mode diya oil-lamp coordinates around a 3D site miniature.
 */
export function createSiteDioramaProps(
  seedKey: string,
  radiusX: number,
  radiusZ: number,
  localObbs: readonly DioramaFootprint[],
): DioramaBuildResult {
  const safeRx = Math.max(0.42, Number.isFinite(radiusX) ? radiusX : 0.52);
  const safeRz = Math.max(0.42, Number.isFinite(radiusZ) ? radiusZ : 0.52);
  const seed = fnv1a32(seedKey || "gupta-site");
  const rng = createPrng(seed);

  const groundParts: ColoredPart[] = [];
  const foliageParts: ColoredPart[] = [];

  // ---------------------------------------------------------------------------
  // 1. Subtle Ochre-Earth Approach Footpath (+Z)
  // ---------------------------------------------------------------------------
  const pathStartZ = safeRz * 0.55;
  const pathEndZ = safeRz * 1.15;
  const curveSign = rng() < 0.5 ? -1 : 1;
  const endDx = curveSign * (0.06 + rng() * 0.14);
  const midBow = curveSign * (0.02 + rng() * 0.07);
  const pathSegments = 7;
  const pathCenterline: [number, number][] = [];

  for (let i = 0; i <= pathSegments; i++) {
    const t = i / pathSegments;
    const z = pathStartZ + (pathEndZ - pathStartZ) * t;
    const x = endDx * t * t + midBow * Math.sin(t * Math.PI);
    pathCenterline.push([x, z]);
  }

  const pathHalfW = 0.055 + rng() * 0.018;
  const pathGeo = createFootpathGeometry(pathCenterline, pathHalfW);
  groundParts.push({
    geometry: pathGeo,
    baseColor: new THREE.Color(rng() < 0.5 ? PATH_LIGHT : PATH_MID),
  });

  // ---------------------------------------------------------------------------
  // 2. Miniature Indian Canopy Trees (2–5 trees around perimeter outside OBBs)
  // ---------------------------------------------------------------------------
  const targetTrees = 2 + Math.floor(rng() * 4); // 2..5
  const placedProps: { x: number; z: number; r: number }[] = [];

  // Candidate angular bands favoring sides & rear, plus outer front flanks
  const baseAngleOffset = rng() * Math.PI * 2;
  let treeAttempts = 0;
  let treeCount = 0;

  while (treeCount < targetTrees && treeAttempts < 90) {
    treeAttempts++;
    const sector = (treeCount + (treeAttempts > 18 ? rng() * 5 : 0)) / targetTrees;
    const angle = baseAngleOffset + sector * Math.PI * 2 + (rng() - 0.5) * 0.72;
    const radialScale = 0.92 + rng() * 0.34;
    const x = Math.sin(angle) * safeRx * radialScale;
    const z = Math.cos(angle) * safeRz * radialScale;

    const treeH = 0.16 + rng() * 0.12; // strictly 0.16..0.28
    const canopyR = treeH * (0.32 + rng() * 0.07);
    const maxCanopyExtent = canopyR * 1.72;
    const clearance = Math.max(0.12, maxCanopyExtent + 0.02);

    if (!isClearOfObbs(x, z, clearance, localObbs, safeRx, safeRz)) continue;
    if (!isClearOfFrontCorridor(x, z, maxCanopyExtent + 0.02)) continue;
    if (!isClearOfPath(x, z, pathHalfW + maxCanopyExtent, pathCenterline)) continue;

    let overlapsProp = false;
    for (const p of placedProps) {
      if (Math.hypot(x - p.x, z - p.z) < p.r + canopyR + 0.06) {
        overlapsProp = true;
        break;
      }
    }
    if (overlapsProp) continue;

    placedProps.push({ x, z, r: canopyR });
    treeCount++;

    // Tapered warm-umber trunk resting flush at y = 0
    const trunkH = treeH * (0.46 + rng() * 0.08);
    const rBot = Math.max(0.014, treeH * 0.082);
    const rTop = rBot * 0.52;
    const trunkGeo = new THREE.CylinderGeometry(rTop, rBot, trunkH, 7, 1, false);
    const leanX = (rng() - 0.5) * 0.12;
    const leanZ = (rng() - 0.5) * 0.12;
    const trunkMat = new THREE.Matrix4()
      .makeRotationFromEuler(new THREE.Euler(leanX, rng() * Math.PI * 2, leanZ))
      .setPosition(x, trunkH * 0.5, z);
    trunkGeo.applyMatrix4(trunkMat);
    const nonIdxTrunk = trunkGeo.index ? trunkGeo.toNonIndexed() : trunkGeo;
    if (nonIdxTrunk !== trunkGeo) trunkGeo.dispose();
    const tPos = nonIdxTrunk.getAttribute("position");
    for (let v = 0; v < tPos.count; v++) {
      if (tPos.getY(v) < 0) tPos.setY(v, 0);
    }
    nonIdxTrunk.computeVertexNormals();

    const trunkColor = new THREE.Color(TRUNK_PALETTE[Math.floor(rng() * TRUNK_PALETTE.length)]);
    groundParts.push({
      geometry: nonIdxTrunk,
      baseColor: trunkColor,
      bottomShade: GROUND_SHADOW,
    });

    // 2–3 clustered faceted icosahedron foliage puffs (olive / banyan / neem greens)
    const puffCount = rng() < 0.45 ? 2 : 3;
    const baseHueHex = FOLIAGE_PALETTE[Math.floor(rng() * FOLIAGE_PALETTE.length)];
    for (let p = 0; p < puffCount; p++) {
      const puffRx = canopyR * (p === 0 ? 1.0 : 0.72 + rng() * 0.2);
      const puffRy = canopyR * (p === 0 ? 0.72 : 0.58 + rng() * 0.18);
      const puffRz = canopyR * (p === 0 ? 0.96 : 0.7 + rng() * 0.2);
      const puffSeed = (seed & 0xffff) * 0.01 + treeCount * 37.3 + p * 13.7;
      const puffGeo = createFacetedBlob(puffRx, puffRy, puffRz, puffSeed, 0.15, false);

      const pAngle = p === 0 ? 0 : (p / (puffCount - 1)) * Math.PI * 2 + rng() * 1.4;
      const pOff = p === 0 ? 0 : canopyR * (0.42 + rng() * 0.18);
      const px = x + Math.cos(pAngle) * pOff;
      const pz = z + Math.sin(pAngle) * pOff;
      // Keep top of canopy within treeH so overall height stays 0.16..0.28
      const py = Math.min(treeH - puffRy * 0.85, trunkH + puffRy * (p === 0 ? 0.55 : 0.35));

      const puffMat = new THREE.Matrix4().makeTranslation(px, Math.max(trunkH * 0.78, py), pz);
      puffGeo.applyMatrix4(puffMat);

      const puffColor = new THREE.Color(
        p === 0 ? baseHueHex : FOLIAGE_PALETTE[(treeCount + p) % FOLIAGE_PALETTE.length],
      );
      const tone = 0.94 + rng() * 0.12;
      puffColor.multiplyScalar(tone);

      foliageParts.push({
        geometry: puffGeo,
        baseColor: puffColor,
        topTint: CANOPY_HIGHLIGHT,
        bottomShade: CANOPY_SHADOW,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Faceted Weathered Sandstone/Basalt Rocks & Boulders (2–4 rocks at y = 0)
  // ---------------------------------------------------------------------------
  const targetRocks = 2 + Math.floor(rng() * 3); // 2..4
  let rockAttempts = 0;
  let rockCount = 0;

  while (rockCount < targetRocks && rockAttempts < 80) {
    rockAttempts++;
    // Bias rocks toward side & rear edges (angles away from straight +Z front)
    const angle = (rng() < 0.75 ? Math.PI : 0) + (rng() - 0.5) * Math.PI * 1.45;
    const radialScale = 0.86 + rng() * 0.38;
    const x = Math.sin(angle) * safeRx * radialScale;
    const z = Math.cos(angle) * safeRz * radialScale;

    const rockH = 0.05 + rng() * 0.06; // strictly 0.05..0.11
    const rockRx = rockH * (0.85 + rng() * 0.55);
    const rockRz = rockH * (0.8 + rng() * 0.5);
    const rockFootprint = Math.max(rockRx, rockRz) * 1.22;

    if (!isClearOfObbs(x, z, rockFootprint + 0.05, localObbs, safeRx, safeRz)) continue;
    if (!isClearOfFrontCorridor(x, z, rockFootprint + 0.02)) continue;
    if (!isClearOfPath(x, z, pathHalfW + rockFootprint + 0.03, pathCenterline)) continue;

    let overlapsProp = false;
    for (const p of placedProps) {
      if (Math.hypot(x - p.x, z - p.z) < p.r + rockFootprint + 0.035) {
        overlapsProp = true;
        break;
      }
    }
    if (overlapsProp) continue;

    placedProps.push({ x, z, r: rockFootprint });
    rockCount++;

    const rockSeed = (seed & 0xffff) * 0.017 + rockCount * 53.1;
    const rockGeo = createFacetedBlob(rockRx, rockH, rockRz, rockSeed, 0.18, true);
    const rockMat = new THREE.Matrix4()
      .makeRotationY(rng() * Math.PI * 2)
      .setPosition(x, 0, z);
    rockGeo.applyMatrix4(rockMat);

    const rockColor = new THREE.Color(ROCK_PALETTE[Math.floor(rng() * ROCK_PALETTE.length)]);
    rockColor.multiplyScalar(0.93 + rng() * 0.14);
    groundParts.push({
      geometry: rockGeo,
      baseColor: rockColor,
      bottomShade: GROUND_SHADOW,
    });
  }

  // ---------------------------------------------------------------------------
  // 4. Assemble Low-Draw-Call Merged Diorama Group (<= 2 meshes)
  // ---------------------------------------------------------------------------
  const propsGroup = new THREE.Group();
  propsGroup.name = "diorama_props";
  propsGroup.frustumCulled = false;

  const groundMesh = mergePartsToMesh(groundParts, "diorama_ground_props");
  if (groundMesh) propsGroup.add(groundMesh);

  const foliageMesh = mergePartsToMesh(foliageParts, "diorama_foliage");
  if (foliageMesh) propsGroup.add(foliageMesh);

  return { propsGroup };
}
