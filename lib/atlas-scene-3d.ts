import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from "maplibre-gl";
import * as THREE from "three";
import type { ScenePoint } from "./atlas-scene";
import {
  ZOOM_3D_SWITCH,
  layoutMotifs3D,
  miniatureTargetPxForZoom,
  projectWorldPointToCssPx,
  type HitCandidate,
  type ScreenBox,
} from "./atlas-scene-layout";
import { createMiniature } from "./miniatures";
import { createSiteDioramaProps } from "./miniatures/diorama";
import type { PeriodBucket } from "./motif-families";
import type { MotifId } from "./motifs";
import { PALETTE } from "./palette";

export const ATLAS_3D_LAYER_ID = "atlas-sites-3d";

/** Slight 3/4 turn around Y (~20°) so front facade and sunlit flank both read on first visit. */
const MODEL_YAW = 0.35;
const COS_YAW = Math.cos(MODEL_YAW);
const SIN_YAW = Math.sin(MODEL_YAW);

/** Cast-shadow direction away from WNW sun (-145, 78, -95) toward ESE/SE (+X/+Z). */
const SUN_AZIMUTH_LEN = Math.hypot(145, 95);
const SUN_CAST_DX = 145 / SUN_AZIMUTH_LEN;
const SUN_CAST_DZ = 95 / SUN_AZIMUTH_LEN;
const CAST_SHADOW_YAW = -Math.atan2(SUN_CAST_DZ, SUN_CAST_DX);

const SITE_BUILD_BUDGET_MS = 6;

type MotifPrototype = {
  group: THREE.Group;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
};

type LocalObb = {
  /** Rotated XZ footprint corners in site-local space. */
  cornersXZ: readonly [number, number][];
  minY: number;
  maxY: number;
};

type SiteNode3D = {
  key: string;
  point: ScenePoint;
  root: THREE.Group;
  pigmentRim: THREE.Mesh;
  approxRing: THREE.Mesh | null;
  propsGroup: THREE.Group;
  radiusX: number;
  radiusZ: number;
  localObbs: LocalObb[];
};

type SharedGroundAssets = {
  quadGeo: THREE.PlaneGeometry;
  contactShadowMat: THREE.MeshBasicMaterial;
  castShadowMat: THREE.MeshBasicMaterial;
  rimGuptaMat: THREE.MeshBasicMaterial;
  rimRegionalMat: THREE.MeshBasicMaterial;
  rimLaterMat: THREE.MeshBasicMaterial;
  approxRingMat: THREE.MeshBasicMaterial;
  textures: THREE.Texture[];
};

export type Scene3DController = {
  readonly layerId: string;
  readonly layer: CustomLayerInterface;
  update(points: readonly ScenePoint[], selectedId: string): void;
  getHitCandidates(): readonly HitCandidate[];
  isRenderingActive(): boolean;
  isAttached(): boolean;
  dispose(): void;
};

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createGroundMaterial(
  map: THREE.Texture | null,
  polygonOffsetUnits: number,
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    opacity: map ? 1 : 0,
    visible: map !== null,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits,
  });
}

function resolvePeriodBucket(point: ScenePoint): PeriodBucket {
  return point.periodBucket ?? (point.isNonGupta ? "regional" : "gupta");
}

function createSharedGroundAssets(): SharedGroundAssets {
  const quadGeo = new THREE.PlaneGeometry(1, 1);
  quadGeo.rotateX(-Math.PI / 2);

  const textures: THREE.Texture[] = [];

  // Deep, grounded AO contact shadow hugging the monument base so miniatures never float.
  const shadowTex = makeCanvasTexture(128, (ctx, s) => {
    const cx = s * 0.51;
    const cy = s * 0.52;
    const r = s * 0.45;
    const grad = ctx.createRadialGradient(cx, cy, r * 0.06, cx, cy, r);
    grad.addColorStop(0, "rgba(24, 16, 10, 0.58)");
    grad.addColorStop(0.45, "rgba(28, 19, 12, 0.28)");
    grad.addColorStop(0.8, "rgba(34, 24, 16, 0.08)");
    grad.addColorStop(1, "rgba(34, 24, 16, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
  });
  if (shadowTex) textures.push(shadowTex);

  // Soft elongated directional cast shadow stretched toward SE away from low-angle WNW sun.
  const castShadowTex = makeCanvasTexture(128, (ctx, s) => {
    const cx = s * 0.5;
    const cy = s * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.54);
    const r = s * 0.48;
    const grad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
    grad.addColorStop(0, "rgba(26, 18, 11, 0.36)");
    grad.addColorStop(0.52, "rgba(30, 21, 13, 0.16)");
    grad.addColorStop(0.85, "rgba(32, 23, 15, 0.04)");
    grad.addColorStop(1, "rgba(32, 23, 15, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  if (castShadowTex) textures.push(castShadowTex);

  // Thin, hollow 3-way era pigment ground rim (no opaque circle platform).
  const makeThinRimTexture = (rimHex: string, alpha: number): THREE.CanvasTexture | null => {
    const tex = makeCanvasTexture(256, (ctx, s) => {
      const c = s * 0.5;
      const r = s * 0.455;
      ctx.strokeStyle = rimHex;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    if (tex) textures.push(tex);
    return tex;
  };

  const guptaTex = makeThinRimTexture("#B03622", 0.48);
  const regionalTex = makeThinRimTexture("#225582", 0.52);
  const laterTex = makeThinRimTexture("#7A3E65", 0.52);

  // Preserved dashed brass ring for approximate-locality sites.
  const approxTex = makeCanvasTexture(256, (ctx, s) => {
    const c = s * 0.5;
    const r = s * 0.455;
    ctx.strokeStyle = PALETTE.brass;
    ctx.globalAlpha = 0.58;
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  if (approxTex) textures.push(approxTex);

  return {
    quadGeo,
    contactShadowMat: createGroundMaterial(shadowTex, -1),
    castShadowMat: createGroundMaterial(castShadowTex, 0),
    rimGuptaMat: createGroundMaterial(guptaTex, -2),
    rimRegionalMat: createGroundMaterial(regionalTex, -2),
    rimLaterMat: createGroundMaterial(laterTex, -2),
    approxRingMat: createGroundMaterial(approxTex, -3),
    textures,
  };
}

function siteNodeKey(point: ScenePoint): string {
  const bucket = resolvePeriodBucket(point);
  return `${point.id}|${point.motifs.join(",")}|${bucket}|${point.isApproximate ? 1 : 0}`;
}

function disposeObjectResources(
  objects: Iterable<THREE.Object3D>,
  seenGeometries: Set<THREE.BufferGeometry>,
  seenMaterials: Set<THREE.Material>,
  seenTextures: Set<THREE.Texture>,
): void {
  for (const obj of objects) {
    obj.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      if (child.geometry && !seenGeometries.has(child.geometry)) {
        seenGeometries.add(child.geometry);
        child.geometry.dispose();
      }
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (!mat || seenMaterials.has(mat)) continue;
        seenMaterials.add(mat);
        const record = mat as unknown as Record<string, unknown>;
        for (const value of Object.values(record)) {
          if (value instanceof THREE.Texture && !seenTextures.has(value)) {
            seenTextures.add(value);
            value.dispose();
          }
        }
        mat.dispose();
      }
    });
  }
}

export function createScene3DController(): Scene3DController {
  let mapRef: MapLibreMap | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.Camera | null = null;
  let hemiLight: THREE.HemisphereLight | null = null;
  let sunLight: THREE.DirectionalLight | null = null;
  let fillLight: THREE.DirectionalLight | null = null;
  let groundAssets: SharedGroundAssets | null = null;
  let attached = false;
  let renderingActive = false;

  const prototypes = new Map<MotifId, MotifPrototype>();
  const failedMotifs = new Set<MotifId>();
  const siteNodes = new Map<string, SiteNode3D>();

  let currentPoints: readonly ScenePoint[] = [];
  let currentSelectedId = "";
  let lastHitCandidates: HitCandidate[] = [];
  let hitCandidatesDirty = true;
  let loggedRenderError = false;

  // Reuse the camera transforms and frustum across renders.
  const mainMat = new THREE.Matrix4();
  const worldToMercator = new THREE.Matrix4();
  const clipMatrix = new THREE.Matrix4();
  const camShift = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const siteBounds = new THREE.Sphere();
  const tempBox = new THREE.Box3();

  function getOrBuildPrototype(motif: MotifId): MotifPrototype | null {
    const existing = prototypes.get(motif);
    if (existing) return existing;
    if (failedMotifs.has(motif)) return null;

    let group: THREE.Group;
    try {
      group = createMiniature(motif);
    } catch (err) {
      failedMotifs.add(motif);
      console.error(`[atlas-scene-3d] failed to create miniature "${motif}":`, err);
      return null;
    }

    group.updateMatrixWorld(true);
    tempBox.setFromObject(group);
    if (tempBox.isEmpty() || !Number.isFinite(tempBox.min.x)) {
      failedMotifs.add(motif);
      console.error(`[atlas-scene-3d] miniature "${motif}" produced empty bounds`);
      disposeObjectResources([group], new Set(), new Set(), new Set());
      return null;
    }

    const proto: MotifPrototype = {
      group,
      minX: tempBox.min.x,
      minY: Math.max(0, tempBox.min.y),
      minZ: tempBox.min.z,
      maxX: tempBox.max.x,
      maxY: Math.max(0.28, tempBox.max.y),
      maxZ: tempBox.max.z,
    };

    prototypes.set(motif, proto);
    return proto;
  }

  function buildSiteNode(point: ScenePoint, assets: SharedGroundAssets): SiteNode3D | null {
    const placements = layoutMotifs3D(point.motifs);
    const resolved: { placement: (typeof placements)[number]; proto: MotifPrototype }[] = [];

    for (const placement of placements) {
      const proto = getOrBuildPrototype(placement.motif);
      if (!proto) return null;
      resolved.push({ placement, proto });
    }

    const root = new THREE.Group();

    const localObbs: LocalObb[] = [];
    let maxAbsX = 0.42;
    let maxAbsZ = 0.42;

    for (const { placement, proto } of resolved) {
      const instance = proto.group.clone(true);
      instance.position.set(placement.x, 0.002, placement.z);
      instance.rotation.y = MODEL_YAW;
      instance.scale.setScalar(placement.scale);
      root.add(instance);

      // Tight per-motif soft contact shadow directly beneath the rotated model
      const shadowW = Math.max(0.5, proto.maxX - proto.minX) * placement.scale * 1.18;
      const shadowD = Math.max(0.5, proto.maxZ - proto.minZ) * placement.scale * 1.18;
      const motifShadow = new THREE.Mesh(assets.quadGeo, assets.contactShadowMat);
      motifShadow.position.set(placement.x, 0.004, placement.z);
      motifShadow.rotation.y = MODEL_YAW;
      motifShadow.scale.set(shadowW, 1, shadowD);
      motifShadow.renderOrder = 1;
      root.add(motifShadow);

      // Elongated low-angle directional cast shadow stretched toward SE away from WNW sun.
      const buildingH = Math.max(0.28, proto.maxY * placement.scale);
      const castLen = Math.max(shadowW, buildingH * 1.42 + shadowW * 0.55);
      const castBreadth = Math.max(shadowW, shadowD) * 0.88;
      const castOffset = buildingH * 0.52;
      const castShadow = new THREE.Mesh(assets.quadGeo, assets.castShadowMat);
      castShadow.position.set(
        placement.x + SUN_CAST_DX * castOffset,
        0.003,
        placement.z + SUN_CAST_DZ * castOffset,
      );
      castShadow.rotation.y = CAST_SHADOW_YAW;
      castShadow.scale.set(castLen, 1, castBreadth);
      castShadow.renderOrder = 0;
      root.add(castShadow);

      // Compute exact rotated XZ corners so hit testing & base rim match MODEL_YAW cleanly.
      const rawCorners: readonly [number, number][] = [
        [proto.minX, proto.minZ],
        [proto.maxX, proto.minZ],
        [proto.maxX, proto.maxZ],
        [proto.minX, proto.maxZ],
      ];
      const cornersXZ: [number, number][] = [];
      for (const [lx, lz] of rawCorners) {
        const rx = placement.x + (lx * COS_YAW + lz * SIN_YAW) * placement.scale;
        const rz = placement.z + (-lx * SIN_YAW + lz * COS_YAW) * placement.scale;
        cornersXZ.push([rx, rz]);
        const ax = Math.abs(rx);
        const az = Math.abs(rz);
        if (ax > maxAbsX) maxAbsX = ax;
        if (az > maxAbsZ) maxAbsZ = az;
      }

      localObbs.push({
        cornersXZ,
        minY: proto.minY * placement.scale,
        maxY: Math.max(0.26, proto.maxY * placement.scale),
      });
    }

    // Compact elliptical base dimensions hugging the actual monument footprint.
    const radiusX = Math.max(0.46, maxAbsX + 0.06);
    const radiusZ = Math.max(0.46, maxAbsZ + 0.06, radiusX * 0.68);
    const rimW = radiusX * 2.04;
    const rimD = radiusZ * 2.04;

    // 3-way era pigment rim (Gupta vermilion / Regional lapis / Later plum).
    const bucket = resolvePeriodBucket(point);
    const rimMat =
      bucket === "regional"
        ? assets.rimRegionalMat
        : bucket === "later"
          ? assets.rimLaterMat
          : assets.rimGuptaMat;
    const pigmentRim = new THREE.Mesh(assets.quadGeo, rimMat);
    pigmentRim.position.y = 0.008;
    pigmentRim.scale.set(rimW, 1, rimD);
    pigmentRim.renderOrder = 2;
    root.add(pigmentRim);

    let approxRing: THREE.Mesh | null = null;
    if (point.isApproximate) {
      approxRing = new THREE.Mesh(assets.quadGeo, assets.approxRingMat);
      approxRing.position.y = 0.011;
      approxRing.scale.set(rimW * 1.14, 1, rimD * 1.14);
      approxRing.renderOrder = 3;
      root.add(approxRing);
    }

    // Procedural site diorama props (canopy trees, weathered rocks, approach footpath).
    const { propsGroup } = createSiteDioramaProps(
      point.id,
      radiusX,
      radiusZ,
      localObbs,
    );
    root.add(propsGroup);

    return {
      key: siteNodeKey(point),
      point,
      root,
      pigmentRim,
      approxRing,
      propsGroup,
      radiusX,
      radiusZ,
      localObbs,
    };
  }

  function disposeSiteNodeCustomResources(
    node: SiteNode3D,
    seenGeometries: Set<THREE.BufferGeometry>,
    seenMaterials: Set<THREE.Material>,
    seenTextures: Set<THREE.Texture>,
  ): void {
    disposeObjectResources([node.propsGroup], seenGeometries, seenMaterials, seenTextures);
  }

  /** Prunes cached site nodes removed or mutated by filters without eagerly building unseen points. */
  function pruneCachedNodes(): void {
    const activeById = new Map<string, ScenePoint>();
    for (const point of currentPoints) {
      activeById.set(point.id, point);
    }

    const seenGeometries = new Set<THREE.BufferGeometry>();
    const seenMaterials = new Set<THREE.Material>();
    const seenTextures = new Set<THREE.Texture>();

    for (const [id, node] of siteNodes) {
      const next = activeById.get(id);
      if (!next || node.key !== siteNodeKey(next)) {
        scene?.remove(node.root);
        disposeSiteNodeCustomResources(node, seenGeometries, seenMaterials, seenTextures);
        siteNodes.delete(id);
      } else {
        node.point = next;
      }
    }
  }

  function disposeGpuResources(): void {
    attached = false;
    renderingActive = false;
    lastHitCandidates = [];
    hitCandidatesDirty = true;

    const seenGeometries = new Set<THREE.BufferGeometry>();
    const seenMaterials = new Set<THREE.Material>();
    const seenTextures = new Set<THREE.Texture>();

    for (const node of siteNodes.values()) {
      scene?.remove(node.root);
      disposeSiteNodeCustomResources(node, seenGeometries, seenMaterials, seenTextures);
    }
    siteNodes.clear();

    disposeObjectResources(
      Array.from(prototypes.values(), (p) => p.group),
      seenGeometries,
      seenMaterials,
      seenTextures,
    );
    prototypes.clear();
    failedMotifs.clear();

    if (groundAssets) {
      groundAssets.quadGeo.dispose();
      groundAssets.contactShadowMat.dispose();
      groundAssets.castShadowMat.dispose();
      groundAssets.rimGuptaMat.dispose();
      groundAssets.rimRegionalMat.dispose();
      groundAssets.rimLaterMat.dispose();
      groundAssets.approxRingMat.dispose();
      for (const tex of groundAssets.textures) {
        tex.dispose();
      }
      groundAssets = null;
    }

    if (renderer) {
      try {
        // Never force-lose the shared MapLibre WebGL context; dispose Three.js caches only.
        renderer.dispose();
      } catch (err) {
        console.error("[atlas-scene-3d] renderer.dispose() failed:", err);
      }
      renderer = null;
    }

    hemiLight = null;
    sunLight = null;
    fillLight = null;
    scene = null;
    camera = null;
    mapRef = null;
  }

  const layer: CustomLayerInterface = {
    id: ATLAS_3D_LAYER_ID,
    type: "custom",
    renderingMode: "3d",

    onAdd(map: MapLibreMap, gl: WebGL2RenderingContext): void {
      try {
        disposeGpuResources();
        loggedRenderError = false;
        mapRef = map;

        renderer = new THREE.WebGLRenderer({
          canvas: map.getCanvas(),
          context: gl,
          antialias: true,
        });
        renderer.autoClear = false;
        renderer.autoClearColor = false;
        renderer.autoClearDepth = false;
        renderer.autoClearStencil = false;
        renderer.toneMapping = THREE.NoToneMapping;

        scene = new THREE.Scene();
        camera = new THREE.Camera();
        camera.matrixAutoUpdate = false;
        camera.matrixWorldAutoUpdate = false;

        // Warm low-angle WNW daylight rig (~24° elevation).
        hemiLight = new THREE.HemisphereLight(0xfff6e8, 0xa0896b, 1.35);
        scene.add(hemiLight);

        sunLight = new THREE.DirectionalLight(0xffe6ba, 2.65);
        sunLight.position.set(-145, 78, -95);
        scene.add(sunLight);

        fillLight = new THREE.DirectionalLight(0xd8e8f6, 0.85);
        fillLight.position.set(110, 75, 115);
        scene.add(fillLight);

        groundAssets = createSharedGroundAssets();
        attached = true;
      } catch (err) {
        console.error("[atlas-scene-3d] onAdd failed:", err);
        disposeGpuResources();
        throw err;
      }
    },

    render(gl: WebGL2RenderingContext, options: CustomRenderMethodInput): void {
      if (!renderer || !scene || !camera || !mapRef || !groundAssets) {
        renderingActive = false;
        return;
      }

      try {
        const map = mapRef;
        const zoom = map.getZoom();
        if (zoom < ZOOM_3D_SWITCH || currentPoints.length === 0) {
          renderingActive = false;
          lastHitCandidates = [];
          hitCandidatesDirty = true;
          return;
        }

        const canvas = map.getCanvas();
        const viewportWidth = canvas.clientWidth || map.getContainer().clientWidth || 1;
        const viewportHeight = canvas.clientHeight || map.getContainer().clientHeight || 1;
        const drawingW = gl.drawingBufferWidth;
        const drawingH = gl.drawingBufferHeight;
        if (drawingW <= 0 || drawingH <= 0) {
          renderingActive = false;
          lastHitCandidates = [];
          hitCandidatesDirty = true;
          return;
        }

        const mainMatrixSource =
          options.defaultProjectionData?.mainMatrix ?? options.modelViewProjectionMatrix;
        if (!mainMatrixSource) {
          if (!loggedRenderError) {
            loggedRenderError = true;
            console.error(
              "[atlas-scene-3d] missing projection matrix in custom layer render options:",
              options,
            );
          }
          renderingActive = false;
          lastHitCandidates = [];
          hitCandidatesDirty = true;
          return;
        }

        const center = map.getCenter();
        const originMerc = MercatorCoordinate.fromLngLat(center, 0);
        const u = originMerc.meterInMercatorCoordinateUnits();
        if (!Number.isFinite(u) || u <= 0) {
          renderingActive = false;
          lastHitCandidates = [];
          hitCandidatesDirty = true;
          return;
        }

        // T(ox, oy, 0) * S(u, -u, u) * R_x(+PI/2) maps Three.js (+X East, +Y Up, +Z South)
        // into MapLibre Mercator [0..1] (+X East, +Y South, +Z Up) with CCW winding preserved.
        worldToMercator.set(
          u, 0, 0, originMerc.x,
          0, 0, u, originMerc.y,
          0, u, 0, 0,
          0, 0, 0, 1,
        );

        mainMat.fromArray(mainMatrixSource as ArrayLike<number>);
        clipMatrix.multiplyMatrices(mainMat, worldToMercator);
        frustum.setFromProjectionMatrix(clipMatrix);

        const pitchRad = (map.getPitch() * Math.PI) / 180;
        const bearingRad = (map.getBearing() * Math.PI) / 180;
        const fovDeg =
          typeof map.getVerticalFieldOfView === "function" ? map.getVerticalFieldOfView() : 36.87;
        const halfFovTan = Math.tan(((fovDeg * 0.5) * Math.PI) / 180) || 0.3333;
        const cameraToCenterPx = (viewportHeight * 0.5) / halfFovTan;
        const mercPerPx = 1 / (512 * Math.pow(2, zoom));
        const distWorld = (cameraToCenterPx * mercPerPx) / u;
        const centerElev =
          typeof map.getCenterElevation === "function" ? map.getCenterElevation() : 0;
        const centerElevWorld = Number.isFinite(centerElev) ? centerElev : 0;

        const camWx = -Math.sin(bearingRad) * Math.sin(pitchRad) * distWorld;
        const camWy = centerElevWorld + Math.cos(pitchRad) * distWorld;
        const camWz = Math.cos(bearingRad) * Math.sin(pitchRad) * distWorld;

        camera.position.set(camWx, camWy, camWz);
        camera.matrix.makeTranslation(camWx, camWy, camWz);
        camera.matrixWorld.copy(camera.matrix);
        camera.matrixWorldInverse.makeTranslation(-camWx, -camWy, -camWz);
        camShift.makeTranslation(camWx, camWy, camWz);
        camera.projectionMatrix.multiplyMatrices(clipMatrix, camShift);

        // Zoom-scaled sizing (~48px at z8, ~65px at z9, rising to ~130px by z13) at natural 1:1:1 proportions.
        const targetPx = miniatureTargetPxForZoom(zoom);
        const baseWorldScale = (targetPx * mercPerPx) / u;

        // Generously padded geographic bounds for lazy instantiation & visibility culling.
        const bounds = map.getBounds();
        const lngSpan = Math.max(0.25, bounds.getEast() - bounds.getWest());
        const latSpan = Math.max(0.25, bounds.getNorth() - bounds.getSouth());
        const padLng = Math.max(0.35, lngSpan * 0.35);
        const padLat = Math.max(0.35, latSpan * 0.45);
        const west = bounds.getWest() - padLng;
        const east = bounds.getEast() + padLng;
        const south = bounds.getSouth() - padLat;
        const north = bounds.getNorth() + padLat;

        const clipEls = clipMatrix.elements;
        const nextHits: HitCandidate[] = [];
        let visibleCount = 0;
        let visibleModelFailed = false;
        let pendingModels = false;
        let buildDeadline = 0;

        for (const point of currentPoints) {
          const [lng, lat] = point.coordinates;
          const existing = siteNodes.get(point.id);
          if (lng < west || lng > east || lat < south || lat > north) {
            if (existing) existing.root.visible = false;
            continue;
          }

          const rawElev =
            typeof map.queryTerrainElevation === "function"
              ? map.queryTerrainElevation(point.coordinates)
              : null;
          const altMeters = rawElev !== null && Number.isFinite(rawElev) ? rawElev : 0;
          const siteMerc = MercatorCoordinate.fromLngLat(point.coordinates, altMeters);

          const rootX = (siteMerc.x - originMerc.x) / u;
          const rootY = siteMerc.z / u;
          const rootZ = (siteMerc.y - originMerc.y) / u;

          const isSelected = point.id === currentSelectedId;
          const isOutside = !isSelected && point.temporalState === "outside";

          // Uniform scale across all sites; only active selection keeps 1.04x emphasis,
          // while out-of-reign sites recede gently to 0.72x with rims hidden.
          const selFactor = isSelected ? 1.04 : 1;
          const temporalScale = isOutside ? 0.72 : 1;
          const siteScale = baseWorldScale * selFactor * temporalScale;

          // Use a generous bound before building any meshes. It covers the precinct grid,
          // diorama props and offset shadows; Three.js then culls individual meshes precisely.
          siteBounds.center.set(rootX, rootY, rootZ);
          siteBounds.radius = siteScale * (2 + Math.sqrt(point.motifs.length));
          if (!frustum.intersectsSphere(siteBounds)) {
            if (existing) existing.root.visible = false;
            continue;
          }

          let node = existing;
          if (!node) {
            // Give each frame one construction attempt, then yield to MapLibre once the
            // budget is spent. The overlay keeps its 2D markers until the scene is ready.
            const now = performance.now();
            if (buildDeadline === 0) buildDeadline = now + SITE_BUILD_BUDGET_MS;
            else if (now >= buildDeadline) {
              pendingModels = true;
              continue;
            }
            node = buildSiteNode(point, groundAssets) ?? undefined;
            if (!node) {
              visibleModelFailed = true;
              continue;
            }
            siteNodes.set(point.id, node);
            scene.add(node.root);
          }

          node.root.position.set(rootX, rootY, rootZ);
          node.root.scale.setScalar(siteScale);
          node.pigmentRim.visible = !isOutside;
          if (node.approxRing) {
            node.approxRing.visible = !isOutside;
          }
          node.root.visible = true;
          visibleCount++;

          // Project all 8 rotated OBB corners per miniature so hits match rotated 3D silhouettes on tilt.
          const screenBoxes: ScreenBox[] = [];
          let unionMinX = Number.POSITIVE_INFINITY;
          let unionMinY = Number.POSITIVE_INFINITY;
          let unionMaxX = Number.NEGATIVE_INFINITY;
          let unionMaxY = Number.NEGATIVE_INFINITY;

          for (const obb of node.localObbs) {
            let bMinX = Number.POSITIVE_INFINITY;
            let bMinY = Number.POSITIVE_INFINITY;
            let bMaxX = Number.NEGATIVE_INFINITY;
            let bMaxY = Number.NEGATIVE_INFINITY;
            let projectedCorners = 0;

            const ys = [rootY + siteScale * obb.minY, rootY + siteScale * obb.maxY];
            for (const [cxLocal, czLocal] of obb.cornersXZ) {
              const wx = rootX + siteScale * cxLocal;
              const wz = rootZ + siteScale * czLocal;
              for (let iy = 0; iy < 2; iy++) {
                const p = projectWorldPointToCssPx(
                  clipEls,
                  wx,
                  ys[iy],
                  wz,
                  viewportWidth,
                  viewportHeight,
                );
                if (!p) continue;
                projectedCorners++;
                if (p.x < bMinX) bMinX = p.x;
                if (p.y < bMinY) bMinY = p.y;
                if (p.x > bMaxX) bMaxX = p.x;
                if (p.y > bMaxY) bMaxY = p.y;
              }
            }

            if (projectedCorners > 0) {
              screenBoxes.push({ minX: bMinX, minY: bMinY, maxX: bMaxX, maxY: bMaxY });
              if (bMinX < unionMinX) unionMinX = bMinX;
              if (bMinY < unionMinY) unionMinY = bMinY;
              if (bMaxX > unionMaxX) unionMaxX = bMaxX;
              if (bMaxY > unionMaxY) unionMaxY = bMaxY;
            }
          }

          // Include compact base rim footprint in projected hit boxes.
          const baseCorners: readonly [number, number][] = [
            [rootX - siteScale * node.radiusX, rootZ - siteScale * node.radiusZ],
            [rootX + siteScale * node.radiusX, rootZ - siteScale * node.radiusZ],
            [rootX - siteScale * node.radiusX, rootZ + siteScale * node.radiusZ],
            [rootX + siteScale * node.radiusX, rootZ + siteScale * node.radiusZ],
          ];
          let pMinX = Number.POSITIVE_INFINITY;
          let pMinY = Number.POSITIVE_INFINITY;
          let pMaxX = Number.NEGATIVE_INFINITY;
          let pMaxY = Number.NEGATIVE_INFINITY;
          let baseProjected = 0;
          for (const [bx, bz] of baseCorners) {
            const p = projectWorldPointToCssPx(
              clipEls,
              bx,
              rootY,
              bz,
              viewportWidth,
              viewportHeight,
            );
            if (!p) continue;
            baseProjected++;
            if (p.x < pMinX) pMinX = p.x;
            if (p.y < pMinY) pMinY = p.y;
            if (p.x > pMaxX) pMaxX = p.x;
            if (p.y > pMaxY) pMaxY = p.y;
          }
          if (baseProjected > 0) {
            screenBoxes.push({ minX: pMinX, minY: pMinY, maxX: pMaxX, maxY: pMaxY });
            if (pMinX < unionMinX) unionMinX = pMinX;
            if (pMinY < unionMinY) unionMinY = pMinY;
            if (pMaxX > unionMaxX) unionMaxX = pMaxX;
            if (pMaxY > unionMaxY) unionMaxY = pMaxY;
          }

          if (
            screenBoxes.length > 0 &&
            unionMaxX >= -40 &&
            unionMinX <= viewportWidth + 40 &&
            unionMaxY >= -40 &&
            unionMinY <= viewportHeight + 40
          ) {
            const centerProj = projectWorldPointToCssPx(
              clipEls,
              rootX,
              rootY + siteScale * 0.35,
              rootZ,
              viewportWidth,
              viewportHeight,
            );
            const cx = centerProj ? centerProj.x : (unionMinX + unionMaxX) * 0.5;
            const cy = centerProj ? centerProj.y : (unionMinY + unionMaxY) * 0.5;
            nextHits.push({
              id: point.id,
              cx,
              cy,
              boxes: screenBoxes,
              order: isSelected ? 1_000_000 + cy : cy,
            });
          }
        }

        if (visibleModelFailed || pendingModels) {
          renderingActive = false;
          lastHitCandidates = [];
          hitCandidatesDirty = true;
          if (!visibleModelFailed) map.triggerRepaint();
          return;
        }

        if (visibleCount > 0) {
          renderer.resetState();
          renderer.setViewport(0, 0, drawingW, drawingH);
          renderer.setScissorTest(false);
          gl.disable(gl.STENCIL_TEST);
          gl.disable(gl.SCISSOR_TEST);
          renderer.render(scene, camera);
          renderer.resetState();
          gl.bindVertexArray(null);
        }

        lastHitCandidates = nextHits;
        hitCandidatesDirty = false;
        renderingActive = true;
      } catch (err) {
        renderingActive = false;
        lastHitCandidates = [];
        hitCandidatesDirty = true;
        if (!loggedRenderError) {
          loggedRenderError = true;
          console.error("[atlas-scene-3d] render failed:", err);
        }
      }
    },

    onRemove(): void {
      disposeGpuResources();
    },
  };

  return {
    layerId: ATLAS_3D_LAYER_ID,
    layer,
    update(points: readonly ScenePoint[], selectedId: string): void {
      const prevIds = new Set(currentPoints.map((p) => p.id));
      let hasNewSite = false;
      const nextIds = new Set<string>();
      for (const p of points) {
        nextIds.add(p.id);
        if (!prevIds.has(p.id)) hasNewSite = true;
      }

      currentPoints = points;
      currentSelectedId = selectedId;

      if (hasNewSite) {
        lastHitCandidates = [];
        hitCandidatesDirty = true;
      } else if (lastHitCandidates.length > 0) {
        lastHitCandidates = lastHitCandidates.filter((c) => nextIds.has(c.id));
      }

      pruneCachedNodes();
    },
    getHitCandidates(): readonly HitCandidate[] {
      return hitCandidatesDirty ? [] : lastHitCandidates;
    },
    isRenderingActive(): boolean {
      return attached && renderingActive;
    },
    isAttached(): boolean {
      return attached;
    },
    dispose(): void {
      disposeGpuResources();
    },
  };
}
