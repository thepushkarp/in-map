"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { isAudioOptedIn, playCloudPartSfx } from "@/lib/intro-sfx";
import styles from "./CloudIntro.module.css";

export type CloudIntroProps = {
  /** True once the underlying map basemap is loaded and ready to reveal. */
  mapReady: boolean;
  /** Skip the intro entirely (e.g. when landing directly on `?site=001` or reduced motion). */
  skip?: boolean;
  /** Loading progress percentage (0–100) displayed over the veiled clouds before parting. */
  progress?: number;
  /** Calm stage caption describing the current loading phase (e.g. "Charting the subcontinent…"). */
  statusLabel?: string;
  /** Called at the exact moment the clouds begin parting so AtlasMap can launch the zoom-in camera glide. */
  onPartStart?: () => void;
  /** Called when the user explicitly clicks Skip so AtlasMap can snap to the settled overview camera. */
  onSkip?: () => void;
  /** Called once the intro has completely finished dissolving and can be unmounted. */
  onComplete?: () => void;
};

const SETTLE_MS = 180;
const PART_MS = 2350;

const motionQuery = "(prefers-reduced-motion: reduce)";

function subscribeMotion(update: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

type CloudRenderer = {
  canvas: HTMLCanvasElement;
  /** Paints one frame. `progress` is 0 (solid cover) to 1 (fully transparent). */
  draw: (progress: number, seconds: number, cssWidth: number, cssHeight: number) => void;
  dispose: () => void;
};

/** Clouds are soft, so a pixel budget keeps the march cheap beside MapLibre at any window size. */
const MAX_GPU_PIXELS = 600_000;
const NOISE_SIZE = 128;

const VERTEX_SHADER = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * Bakes one slice of a tileable 3D noise volume. R holds cumulus masses (value noise plus rounded
 * Worley lobes) stretched to a mean of about 0.5, which the coverage thresholds in CLOUD_SHADER
 * rely on; G holds fine lobes that carve the cauliflower surface. The hash is integer-based because
 * sin() hashes lose precision and show patterns on mobile GPUs.
 */
const NOISE_SHADER = `#version 300 es
precision highp float;
precision highp int;
uniform float uSlice;
out vec2 outNoise;

vec3 hash(ivec3 cell, int freq, uint seed) {
  uvec3 v = uvec3((cell + freq) % freq) + seed;
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.0;
}

float valueNoise(vec3 p, int freq) {
  p *= float(freq);
  ivec3 c = ivec3(floor(p));
  vec3 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float result = 0.0;
  for (int i = 0; i < 8; i++) {
    ivec3 o = ivec3(i & 1, (i >> 1) & 1, (i >> 2) & 1);
    vec3 w = mix(1.0 - f, f, vec3(o));
    result += w.x * w.y * w.z * hash(c + o, freq, 17u).x;
  }
  return result;
}

float lobes(vec3 p, int freq) {
  p *= float(freq);
  ivec3 c = ivec3(floor(p));
  vec3 f = fract(p);
  float nearest = 1.0;
  for (int z = -1; z <= 1; z++)
  for (int y = -1; y <= 1; y++)
  for (int x = -1; x <= 1; x++) {
    ivec3 o = ivec3(x, y, z);
    vec3 d = vec3(o) + hash(c + o, freq, 71u) - f;
    nearest = min(nearest, dot(d, d));
  }
  return 1.0 - nearest;
}

void main() {
  vec3 p = vec3(gl_FragCoord.xy / ${NOISE_SIZE}.0, uSlice);
  float mass = 0.5 * valueNoise(p, 3) + 0.3 * valueNoise(p, 6) + 0.2 * valueNoise(p, 12);
  float billow = 0.6 * lobes(p, 6) + 0.27 * lobes(p, 12) + 0.13 * lobes(p, 24);
  float detail = 0.5 * lobes(p, 8) + 0.3 * lobes(p, 16) + 0.2 * lobes(p, 32);
  outNoise = vec2(clamp((0.5 * (mass + billow) - 0.585) * 2.4 + 0.5, 0.0, 1.0), detail);
}`;

/**
 * Marches a cloud slab (z from 0 to 1, z up) from a camera that descends into it. Perspective
 * supplies the parallax and the outward rush. The clearing lowers density before thresholding
 * instead of masking alpha, so its rim follows the cloud lobes rather than a circle.
 */
const CLOUD_SHADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec2 uRes;
uniform float uProgress;
uniform float uSeconds;
out vec4 outColor;

const int STEPS = 36;
const float FOV = 1.1;
const float AXIS_Z = 0.4;
const float END_CAMERA_Z = 0.9;
// Toward the sun: screen top-left, about 40 degrees above the deck.
const vec3 SUN = vec3(-0.568, 0.509, 0.647);
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);

vec2 axisSlope;
float front;
float evaporation;
float spread;

/** 0 where cover is intact, 1 where it has cleared. Exactly 0 everywhere at progress 0. */
float opening(vec3 q) {
  vec2 d = q.xy - axisSlope * (q.z - AXIS_Z);
  float r = length(d)
    + 0.2 * sin(d.x * 2.3 + d.y * 0.9 + 1.3)
    + 0.2 * sin(d.y * 2.9 - d.x * 1.4 - 0.8);
  return clamp(1.0 - smoothstep(-0.9, 0.9, r - front) + evaporation, 0.0, 1.0);
}

vec3 noiseSpace(vec3 q) {
  vec2 xy = TURN * (q.xy * spread + vec2(0.024, 0.011) * uSeconds);
  // Shearing the slice through the volume keeps its period from showing as a repeated tile.
  return vec3(xy, q.z + dot(xy, vec2(0.37, 0.23)));
}

float density(vec3 q, float open, bool fine) {
  vec3 s = noiseSpace(q);
  // The threshold rises with height, so only the strongest masses build tall domes.
  float field = textureLod(uNoise, s * 0.256, 0.0).r - (0.9 * q.z - 0.05) - 1.15 * open;
  if (field <= 0.0) return 0.0;
  // 0.11 is the mean of the fine erosion, so coarse samples keep the same average cover.
  field -= fine ? 0.34 * (1.0 - textureLod(uNoise, s * 0.92 + 0.31, 0.0).g) : 0.11;
  return clamp(field * mix(14.0, 3.5, open), 0.0, 1.0);
}

float sunlight(vec3 q, float open) {
  float depth = 0.0;
  float reach = 0.04;
  float span = 0.05;
  for (int i = 0; i < 4; i++) {
    depth += density(q + SUN * reach, open, i < 2) * span;
    reach *= 2.2;
    span *= 1.75;
  }
  depth *= 7.0;
  // The slower second term stands in for multiple scattering, which keeps thick cloud luminous.
  float light = 0.62 * exp(-depth) + 0.38 * exp(-0.22 * depth);
  return smoothstep(0.02, 0.85, light);
}

void main() {
  float shortSide = min(uRes.x, uRes.y);
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / shortSide;
  float corner = 0.5 * length(uRes) / shortSide;

  // Finishing just before the unmount timer means removal never cuts off visible cloud.
  float t = clamp(uProgress / 0.95, 0.0, 1.0);
  float travel = mix(t * t * (3.0 - 2.0 * t), 1.0 - (1.0 - t) * (1.0 - t), 0.5);
  float cameraZ = mix(2.5, END_CAMERA_Z, travel);
  // The end radius follows the corner distance so tall phones clear as fully as wide desktops.
  front = mix(-1.35, corner * FOV * END_CAMERA_Z + 1.25, travel);
  evaporation = 0.5 * smoothstep(0.55, 1.0, t);
  spread = 1.0 - 0.18 * travel;

  vec3 forward = vec3(0.0, 0.1593, -0.9872);
  vec3 up = vec3(0.0, 0.9872, 0.1593);
  axisSlope = forward.xy / forward.z;
  vec3 origin = vec3(0.0, 0.0, AXIS_Z) + forward * ((cameraZ - AXIS_Z) / forward.z);
  vec3 ray = normalize(forward + FOV * (p.x * vec3(1.0, 0.0, 0.0) + p.y * up));
  ray.z = min(ray.z, -0.15);

  float enter = max(0.0, (1.0 - origin.z) / ray.z);
  float leave = -origin.z / ray.z;
  float stepLength = (leave - enter) / float(STEPS);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float towardSun = 0.5 + 0.5 * dot(normalize(ray.xy + 1e-4), normalize(SUN.xy));

  vec3 color = vec3(0.0);
  float through = 1.0;
  for (int i = 0; i < STEPS; i++) {
    float along = enter + (float(i) + jitter) * stepLength;
    vec3 q = origin + ray * along;
    float open = opening(q);
    if (open >= 0.98) continue;
    // Thinning cloud right at the lens avoids a white-out as the camera drops into the slab.
    float d = density(q, open, true) * smoothstep(0.02, 0.3, along);
    if (d <= 0.004) continue;

    float lit = sunlight(q, open);
    vec3 shade = mix(vec3(0.604, 0.647, 0.694), vec3(0.76, 0.795, 0.83), q.z);
    vec3 c = mix(shade, vec3(1.0, 0.992, 0.976), lit);
    float rim = (1.0 - d) * lit * (0.35 + 0.65 * towardSun);
    c = mix(c, vec3(1.0, 0.925, 0.79), rim * (0.18 + 0.3 * open));

    float absorbed = 1.0 - exp(-22.0 * d * stepLength);
    color += through * absorbed * c;
    through *= 1.0 - absorbed;
    if (through < 0.02) {
      color /= 1.0 - through;
      through = 0.0;
      break;
    }
  }

  // Haze below the deck closes every gap at progress 0, then tears open along the same noise.
  vec3 ground = origin + ray * leave;
  float hazeOpen = opening(ground);
  float tear = textureLod(uNoise, noiseSpace(ground) * 0.41, 0.0).r - 0.5;
  float haze = 1.0 - smoothstep(0.1, 0.6, hazeOpen + 0.4 * tear * smoothstep(0.0, 0.25, hazeOpen));
  vec3 hazeColor = mix(vec3(0.69, 0.73, 0.77), vec3(0.93, 0.93, 0.915), smoothstep(0.0, 0.4, hazeOpen));
  color += through * haze * hazeColor;
  through *= 1.0 - haze;

  float alpha = 1.0 - through;
  color = clamp(color + (jitter - 0.5) / 255.0 * alpha, 0.0, alpha);
  // Premultiplied output: straight alpha would fringe the wisps against the map.
  outColor = vec4(color, alpha) * (1.0 - smoothstep(0.8, 1.0, t));
}`;

function linkProgram(gl: WebGL2RenderingContext, label: string, fragmentSource: string) {
  const program = gl.createProgram();
  const sources = [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, fragmentSource],
  ] as const;
  const shaders = sources.map(([type, source]) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error(`Cloud intro could not create the ${label} shader`);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = [...shaders.map((shader) => gl.getShaderInfoLog(shader)), gl.getProgramInfoLog(program)];
    throw new Error(`Cloud intro ${label} program failed: ${logs.filter(Boolean).join("\n")}`);
  }
  return program;
}

function bakeNoise(gl: WebGL2RenderingContext) {
  const program = linkProgram(gl, "noise", NOISE_SHADER);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, texture);
  gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RG8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.viewport(0, 0, NOISE_SIZE, NOISE_SIZE);
  gl.useProgram(program);
  const slice = gl.getUniformLocation(program, "uSlice");
  for (let z = 0; z < NOISE_SIZE; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, texture, 0, z);
    gl.uniform1f(slice, (z + 0.5) / NOISE_SIZE);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(framebuffer);
  gl.deleteProgram(program);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error(`Cloud intro noise volume is not renderable (framebuffer status ${status})`);
  }
}

/** Returns null when WebGL2 is unavailable; throws when it is available but the shaders fail. */
function createGpuClouds(): CloudRenderer | null {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) return null;
  // Browsers cap live contexts, so free this one now rather than waiting for garbage collection.
  const dispose = () => gl.getExtension("WEBGL_lose_context")?.loseContext();

  try {
    const program = linkProgram(gl, "cloud", CLOUD_SHADER);
    bakeNoise(gl);
    gl.useProgram(program);
    // uNoise keeps its default of texture unit 0, where bakeNoise leaves the volume bound.
    const resolution = gl.getUniformLocation(program, "uRes");
    const progressAt = gl.getUniformLocation(program, "uProgress");
    const secondsAt = gl.getUniformLocation(program, "uSeconds");

    return {
      canvas,
      dispose,
      draw(progress, seconds, cssWidth, cssHeight) {
        const scale = Math.min(1, Math.sqrt(MAX_GPU_PIXELS / (cssWidth * cssHeight)));
        const width = Math.max(1, Math.round(cssWidth * scale));
        const height = Math.max(1, Math.round(cssHeight * scale));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        gl.viewport(0, 0, width, height);
        gl.uniform2f(resolution, width, height);
        gl.uniform1f(progressAt, progress);
        gl.uniform1f(secondsAt, seconds);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

const FIELD_SIZE = 256;
const FIELD_MASK = FIELD_SIZE - 1;

/** Tileable billowed FBM, normalised to 0..1. */
function buildCloudField() {
  const field = new Float32Array(FIELD_SIZE * FIELD_SIZE);
  let amplitude = 1;
  for (let cells = 4; cells <= 64; cells *= 2) {
    const lattice = Float32Array.from({ length: cells * cells }, () => Math.random());
    const at = (x: number, y: number) => lattice[(y % cells) * cells + (x % cells)];
    for (let y = 0; y < FIELD_SIZE; y++) {
      const v = (y / FIELD_SIZE) * cells;
      const iy = Math.floor(v);
      const fy = (v - iy) ** 2 * (3 - 2 * (v - iy));
      for (let x = 0; x < FIELD_SIZE; x++) {
        const u = (x / FIELD_SIZE) * cells;
        const ix = Math.floor(u);
        const fx = (u - ix) ** 2 * (3 - 2 * (u - ix));
        const top = at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx;
        const bottom = at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx;
        // Folding the noise gives rounded crests with sharp creases, as cumulus has.
        field[y * FIELD_SIZE + x] += amplitude * Math.abs(2 * (top * (1 - fy) + bottom * fy) - 1);
      }
    }
    amplitude *= 0.5;
  }
  let low = Infinity;
  let high = -Infinity;
  for (const value of field) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return field.map((value) => (value - low) / (high - low));
}

function smoothstep(from: number, to: number, value: number) {
  const x = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return x * x * (3 - 2 * x);
}

/** CPU stand-in for when the cloud shader cannot run: two shaded FBM layers at a tiny resolution. */
function createCpuClouds(): CloudRenderer | null {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return null;

  const field = buildCloudField();
  const sample = (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const row = (iy & FIELD_MASK) * FIELD_SIZE;
    const next = ((iy + 1) & FIELD_MASK) * FIELD_SIZE;
    const left = ix & FIELD_MASK;
    const right = (ix + 1) & FIELD_MASK;
    return (
      (field[row + left] * (1 - fx) + field[row + right] * fx) * (1 - fy) +
      (field[next + left] * (1 - fx) + field[next + right] * fx) * fy
    );
  };

  return {
    canvas,
    dispose() {},
    draw(progress, seconds, cssWidth, cssHeight) {
      const scale = Math.sqrt(24_000 / (cssWidth * cssHeight));
      const width = Math.max(1, Math.round(cssWidth * scale));
      const height = Math.max(1, Math.round(cssHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const image = context.createImageData(width, height);
      const shortSide = Math.min(width, height);
      const corner = Math.hypot(width, height) / (2 * shortSide);
      const t = Math.min(1, progress / 0.95);
      const travel = t * (2 - t);
      const front = -0.6 + (corner + 1.2) * travel;
      const fade = 1 - smoothstep(0.8, 1, t);
      const drift = seconds * 2;

      for (let y = 0, i = 0; y < height; y++) {
        const py = (y - height / 2) / shortSide;
        for (let x = 0; x < width; x++, i += 4) {
          const px = (x - width / 2) / shortSide;
          const open = 1 - smoothstep(-0.5, 0.5, Math.hypot(px, py) - front);
          let color = 0;
          let alpha = 0;
          // The near layer is larger and expands faster, which gives the descent its parallax.
          for (let layer = 0; layer < 2; layer++) {
            const zoom = layer ? 95 / (1 + 1.6 * travel) : 150 / (1 + 0.6 * travel);
            const u = px * zoom + drift + layer * 91;
            const v = py * zoom + layer * 47;
            const h = sample(u, v);
            const cover = layer
              ? 0.85 * smoothstep(0.35, 0.75, h - 1.2 * open)
              : smoothstep(0, 0.3, h + 0.3 - 1.6 * open);
            const lit = Math.min(1, Math.max(0, 0.45 + 0.5 * h + 2.2 * (h - sample(u - 4, v - 4))));
            color = color * (1 - cover) + lit * cover;
            alpha = alpha * (1 - cover) + cover;
          }
          const lit = alpha > 0 ? color / alpha : 0;
          image.data[i] = 160 + 95 * lit;
          image.data[i + 1] = 171 + 82 * lit;
          image.data[i + 2] = 183 + 66 * lit;
          image.data[i + 3] = 255 * alpha * fade;
        }
      }
      context.putImageData(image, 0, 0);
    },
  };
}

function createClouds(): CloudRenderer | null {
  try {
    const gpu = createGpuClouds();
    if (gpu) return gpu;
  } catch (error) {
    console.error("Cloud intro is using its 2D fallback:", error);
  }
  return createCpuClouds();
}

/** Renders clouds into `host` every frame until the returned cleanup runs. */
function runClouds(host: HTMLElement, getProgress: () => number) {
  let clouds: CloudRenderer | null = null;
  let width = host.clientWidth;
  let height = host.clientHeight;
  const mountedAt = performance.now();

  const paint = () => {
    if (!clouds || !width || !height) return;
    if (document.visibilityState === "hidden") return;
    clouds.draw(getProgress(), (performance.now() - mountedAt) / 1000, width, height);
    // The CSS mist only covers the wait for the first frame; behind the clouds it would hide the map.
    host.dataset.painted = "true";
  };
  const unmount = () => {
    const current = clouds;
    clouds = null;
    current?.canvas.remove();
    current?.dispose();
  };
  // Each renderer brings its own canvas: a canvas whose context was lost or claimed cannot be
  // reused, and Strict Mode runs the calling effect twice on the same host element.
  const mount = (next: CloudRenderer | null) => {
    clouds = next;
    if (!next) return;
    next.canvas.className = styles.canvas;
    next.canvas.addEventListener("webglcontextlost", () => {
      // dispose() also loses the context, but by then this renderer is no longer current.
      if (clouds !== next) return;
      unmount();
      mount(createCpuClouds());
    });
    host.append(next.canvas);
    paint();
  };

  mount(createClouds());
  let frame: number = requestAnimationFrame(function tick() {
    paint();
    frame = requestAnimationFrame(tick);
  });
  const observer = new ResizeObserver(() => {
    width = host.clientWidth;
    height = host.clientHeight;
  });
  observer.observe(host);

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    unmount();
    delete host.dataset.painted;
  };
}

/**
 * Automatic cloud-parting entrance: holds under full cover while the basemap initializes, then
 * descends through the deck without requiring a click to enter.
 */
export default function CloudIntro({
  mapReady,
  skip = false,
  progress,
  statusLabel,
  onPartStart,
  onSkip,
  onComplete,
}: CloudIntroProps) {
  const reduced = useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(motionQuery).matches,
    () => false,
  );
  const bypass = skip || reduced;
  const [phase, setPhase] = useState<"veiled" | "parting" | "done">("veiled");
  const [syntheticBoost, setSyntheticBoost] = useState(0);
  const hostRef = useRef<HTMLDivElement>(null);
  const partStartedAt = useRef<number | null>(null);
  const completed = useRef(false);

  const startParting = useEffectEvent(() => {
    if (partStartedAt.current !== null || completed.current || bypass) return;
    partStartedAt.current = performance.now();
    setPhase("parting");
    onPartStart?.();
    if (isAudioOptedIn()) {
      void playCloudPartSfx();
    }
  });

  const completeIntro = () => {
    if (completed.current) return;
    completed.current = true;
    setPhase("done");
    onComplete?.();
  };

  const handleSkip = () => {
    if (completed.current) return;
    onSkip?.();
    completeIntro();
  };

  const finish = useEffectEvent(() => {
    completeIntro();
  });

  // Gentle synthetic progress ease while veiled on early milestones so the bar feels alive.
  useEffect(() => {
    if (bypass || phase !== "veiled") return;
    const interval = window.setInterval(() => {
      setSyntheticBoost((prev) => (prev >= 20 ? prev : prev + 2));
    }, 140);
    return () => window.clearInterval(interval);
  }, [bypass, phase]);

  const readyToPart = phase === "veiled" && mapReady;
  useEffect(() => {
    if (phase === "done") return;
    if (bypass) {
      finish();
      return;
    }
    // Timers, not animation frames, drive the lifecycle: frames pause in hidden tabs, and a
    // renderer failure must never leave the map covered.
    if (phase === "parting") {
      const timer = window.setTimeout(() => finish(), PART_MS);
      return () => window.clearTimeout(timer);
    }
    if (readyToPart) {
      const timer = window.setTimeout(() => startParting(), SETTLE_MS);
      return () => window.clearTimeout(timer);
    }
  }, [bypass, readyToPart, phase]);

  const visible = !bypass && phase !== "done";
  useEffect(() => {
    const host = hostRef.current;
    if (!visible || !host) return;
    return runClouds(host, () => {
      const since = partStartedAt.current;
      return since === null ? 0 : Math.min(1, (performance.now() - since) / PART_MS);
    });
  }, [visible]);

  if (!visible) return null;

  const rawProgress =
    typeof progress === "number" && Number.isFinite(progress) ? progress : mapReady ? 100 : 0;
  const easedProgress =
    rawProgress < 44 ? Math.min(38, rawProgress + syntheticBoost) : rawProgress;
  const clampedProgress = Math.max(0, Math.min(100, easedProgress));
  const roundedProgress = Math.round(clampedProgress);
  const progressAriaLabel = statusLabel || "Loading Gupta India";
  const captionText = statusLabel || "Charting the subcontinent…";

  return (
    <div className={styles.intro} data-phase={phase}>
      <div ref={hostRef} className={styles.clouds} data-phase={phase} aria-hidden="true" />
      <div className={styles.loaderWrap} aria-hidden={phase !== "veiled"}>
        <div className={styles.loaderCard}>
          <div className={styles.loaderInner}>
            <div className={styles.loaderHeader}>
              <p className={styles.loaderTitle}>Gupta India</p>
              <span className={styles.loaderPercent}>{roundedProgress}%</span>
            </div>
            <div className={styles.railWrap}>
              <div
                className={styles.progressRail}
                role="progressbar"
                aria-valuenow={roundedProgress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={progressAriaLabel}
              >
                <div
                  className={styles.progressFill}
                  style={{ width: `${clampedProgress}%` }}
                />
              </div>
            </div>
            <div className={styles.loaderFooter}>
              <p className={styles.loaderCaption}>{captionText}</p>
              <button
                type="button"
                className={styles.skipButton}
                onClick={handleSkip}
              >
                Skip
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
