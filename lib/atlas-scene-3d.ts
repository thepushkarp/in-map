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
import type { MotifId } from "./motifs";
import { PALETTE } from "./palette";

export const ATLAS_3D_LAYER_ID = "atlas-sites-3d";

/** Slight 3/4 turn around Y (~20°) so front facade and sunlit flank both read on first visit. */
const MODEL_YAW = 0.35;
const COS_YAW = Math.cos(MODEL_YAW);
const SIN_YAW = Math.sin(MODEL_YAW);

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
  selectedRing: THREE.Mesh;
  radiusX: number;
  radiusZ: number;
  localObbs: LocalObb[];
};

type SharedGroundAssets = {
  quadGeo: THREE.PlaneGeometry;
  contactShadowMat: THREE.MeshBasicMaterial;
  rimGuptaMat: THREE.MeshBasicMaterial;
  rimRegionalMat: THREE.MeshBasicMaterial;
  approxRingMat: THREE.MeshBasicMaterial;
  selectedHaloMat: THREE.MeshBasicMaterial;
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

function createSharedGroundAssets(): SharedGroundAssets {
  const quadGeo = new THREE.PlaneGeometry(1, 1);
  quadGeo.rotateX(-Math.PI / 2);

  const textures: THREE.Texture[] = [];

  // Tight, soft warm-sepia contact shadow with gentle SE offset matching NW sun.
  const shadowTex = makeCanvasTexture(128, (ctx, s) => {
    const cx = s * 0.53;
    const cy = s * 0.54;
    const r = s * 0.44;
    const grad = ctx.createRadialGradient(cx, cy, r * 0.06, cx, cy, r);
    grad.addColorStop(0, "rgba(42, 32, 22, 0.34)");
    grad.addColorStop(0.55, "rgba(46, 36, 26, 0.16)");
    grad.addColorStop(0.84, "rgba(50, 40, 28, 0.04)");
    grad.addColorStop(1, "rgba(50, 40, 28, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
  });
  if (shadowTex) textures.push(shadowTex);

  // Thin, hollow pigment ground rim (no opaque circle platform).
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

  const guptaTex = makeThinRimTexture(PALETTE.geru, 0.55);
  const regionalTex = makeThinRimTexture(PALETTE.lapis, 0.65);

  // Preserved dashed brass ring for approximate-locality sites.
  const approxTex = makeCanvasTexture(256, (ctx, s) => {
    const c = s * 0.5;
    const r = s * 0.455;
    ctx.strokeStyle = PALETTE.brass;
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  if (approxTex) textures.push(approxTex);

  // Delicate, thin soft gold highlight hugging the base (hollow center, narrow glow).
  const selectedTex = makeCanvasTexture(256, (ctx, s) => {
    const c = s * 0.5;
    const ringR = s * 0.43;
    const outerR = s * 0.49;

    const glow = ctx.createRadialGradient(c, c, ringR * 0.8, c, c, outerR);
    glow.addColorStop(0, "rgba(232, 184, 74, 0)");
    glow.addColorStop(0.5, "rgba(232, 184, 74, 0.28)");
    glow.addColorStop(0.78, "rgba(218, 165, 58, 0.12)");
    glow.addColorStop(1, "rgba(212, 155, 44, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c, c, outerR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#D4A137";
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(c, c, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "#FCE7A2";
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c, c, ringR - 2, 0, Math.PI * 2);
    ctx.stroke();
  });
  if (selectedTex) textures.push(selectedTex);

  return {
    quadGeo,
    contactShadowMat: createGroundMaterial(shadowTex, -1),
    rimGuptaMat: createGroundMaterial(guptaTex, -2),
    rimRegionalMat: createGroundMaterial(regionalTex, -2),
    approxRingMat: createGroundMaterial(approxTex, -3),
    selectedHaloMat: createGroundMaterial(selectedTex, -4),
    textures,
  };
}

function siteNodeKey(point: ScenePoint): string {
  return `${point.id}|${point.motifs.join(",")}|${point.isNonGupta ? 1 : 0}|${point.isApproximate ? 1 : 0}`;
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

  // Reusable math scratch objects (zero per-frame allocations)
  const mainMat = new THREE.Matrix4();
  const worldToMercator = new THREE.Matrix4();
  const clipMatrix = new THREE.Matrix4();
  const camShift = new THREE.Matrix4();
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

    group.traverse((child) => {
      child.frustumCulled = false;
      if (child instanceof THREE.Mesh) {
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });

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
    root.frustumCulled = false;

    const localObbs: LocalObb[] = [];
    let maxAbsX = 0.42;
    let maxAbsZ = 0.42;

    for (const { placement, proto } of resolved) {
      const instance = proto.group.clone(true);
      instance.traverse((child) => {
        child.frustumCulled = false;
      });
      instance.position.set(placement.x, 0.002, placement.z);
      instance.rotation.y = MODEL_YAW;
      instance.scale.setScalar(placement.scale);
      root.add(instance);

      // Tight per-motif soft contact shadow directly beneath the rotated model
      const shadowW = Math.max(0.5, proto.maxX - proto.minX) * placement.scale * 1.24;
      const shadowD = Math.max(0.5, proto.maxZ - proto.minZ) * placement.scale * 1.24;
      const motifShadow = new THREE.Mesh(assets.quadGeo, assets.contactShadowMat);
      motifShadow.frustumCulled = false;
      motifShadow.position.set(placement.x, 0.004, placement.z);
      motifShadow.rotation.y = MODEL_YAW;
      motifShadow.scale.set(shadowW, 1, shadowD);
      motifShadow.renderOrder = 1;
      root.add(motifShadow);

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

    // Thin, subtle Gupta vermilion / Regional lapis pigment rim (no filled platform).
    const pigmentRim = new THREE.Mesh(
      assets.quadGeo,
      point.isNonGupta ? assets.rimRegionalMat : assets.rimGuptaMat,
    );
    pigmentRim.frustumCulled = false;
    pigmentRim.position.y = 0.008;
    pigmentRim.scale.set(rimW, 1, rimD);
    pigmentRim.renderOrder = 2;
    root.add(pigmentRim);

    if (point.isApproximate) {
      const approxRing = new THREE.Mesh(assets.quadGeo, assets.approxRingMat);
      approxRing.frustumCulled = false;
      approxRing.position.y = 0.011;
      approxRing.scale.set(rimW * 1.14, 1, rimD * 1.14);
      approxRing.renderOrder = 3;
      root.add(approxRing);
    }

    const selectedRing = new THREE.Mesh(assets.quadGeo, assets.selectedHaloMat);
    selectedRing.frustumCulled = false;
    selectedRing.position.y = 0.014;
    selectedRing.scale.set(rimW * 1.12, 1, rimD * 1.12);
    selectedRing.renderOrder = 4;
    selectedRing.visible = false;
    root.add(selectedRing);

    return {
      key: siteNodeKey(point),
      point,
      root,
      selectedRing,
      radiusX,
      radiusZ,
      localObbs,
    };
  }

  /** Prunes cached site nodes removed or mutated by filters without eagerly building unseen points. */
  function pruneCachedNodes(): void {
    const activeById = new Map<string, ScenePoint>();
    for (const point of currentPoints) {
      activeById.set(point.id, point);
    }

    for (const [id, node] of siteNodes) {
      const next = activeById.get(id);
      if (!next || node.key !== siteNodeKey(next)) {
        scene?.remove(node.root);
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

    if (scene) {
      for (const node of siteNodes.values()) {
        scene.remove(node.root);
      }
    }
    siteNodes.clear();

    const seenGeometries = new Set<THREE.BufferGeometry>();
    const seenMaterials = new Set<THREE.Material>();
    const seenTextures = new Set<THREE.Texture>();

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
      groundAssets.rimGuptaMat.dispose();
      groundAssets.rimRegionalMat.dispose();
      groundAssets.approxRingMat.dispose();
      groundAssets.selectedHaloMat.dispose();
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

        // Bright warm northwest sunlight (315° azimuth) + generous sky & SE bounce fill
        // so camera-facing south facades stay luminous rather than muddy dark brown.
        const hemi = new THREE.HemisphereLight(0xfff9ee, 0xd4c3a7, 1.55);
        scene.add(hemi);

        const sunLight = new THREE.DirectionalLight(0xfff6e3, 2.55);
        sunLight.position.set(-100, 145, -95);
        scene.add(sunLight);

        const fillLight = new THREE.DirectionalLight(0xe6eff6, 1.1);
        fillLight.position.set(90, 85, 110);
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

        for (const point of currentPoints) {
          const [lng, lat] = point.coordinates;
          const existing = siteNodes.get(point.id);
          if (lng < west || lng > east || lat < south || lat > north) {
            if (existing) existing.root.visible = false;
            continue;
          }

          let node = existing;
          if (!node) {
            const created = buildSiteNode(point, groundAssets);
            if (!created) {
              visibleModelFailed = true;
              continue;
            }
            siteNodes.set(point.id, created);
            scene.add(created.root);
            node = created;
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
          const selFactor = isSelected ? 1.04 : 1;
          const siteScale = baseWorldScale * selFactor;

          node.root.position.set(rootX, rootY, rootZ);
          node.root.scale.setScalar(siteScale);
          node.selectedRing.visible = isSelected;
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

        // If any visible site failed to build its miniature, fall back cleanly to actual 2D symbols.
        if (visibleModelFailed) {
          renderingActive = false;
          lastHitCandidates = [];
          hitCandidatesDirty = true;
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
