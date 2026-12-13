import type { MotifId } from "./motifs";

/**
 * Artistic tiny isometric vector miniature illustrations for the 20 Gupta atlas motifs.
 * Drawn centered at (0, 0) within [-size / 2, +size / 2] in local px on a 100x100 canonical space.
 * Pure 2D Canvas API with no external dependencies; restores full canvas state on exit.
 */

type Pt = readonly [number, number];

interface Tone {
  readonly top: string;
  readonly lit: string;
  readonly shade: string;
  readonly deep?: string;
}

interface Metrics {
  readonly ink: number;
  readonly fine: number;
  readonly hi: number;
  readonly halo: number;
  readonly detail: boolean;
}

interface DrawCtx {
  readonly ctx: CanvasRenderingContext2D;
  readonly m: Metrics;
  readonly halo: boolean;
}

interface MotifSpec {
  readonly shadow: (ctx: CanvasRenderingContext2D) => void;
  readonly draw: (d: DrawCtx) => void;
}

// Isometric projection ratios (315-degree top-left illumination matching atlas hillshade).
const ISO_X = 0.866;
const ISO_Y = 0.45;

// Warm Indian architectural miniature palette tuned for legibility on earthy sage/ochre terrain.
const P = {
  creamEdge: "#FBF5E6",
  highlight: "#FFF9EA",
  highlightSoft: "rgba(255, 249, 234, 0.72)",

  shadowOuter: "rgba(38, 30, 23, 0.22)",
  shadowCore: "rgba(34, 26, 20, 0.34)",
  ink: "#2B231D",
  inkSoft: "#4D4035",
  void: "#231B17",
  voidMid: "#3B2F27",

  sand: {
    top: "#EBD09F",
    lit: "#D6A86E",
    shade: "#96673A",
    deep: "#6D4827",
  } satisfies Tone,

  terra: {
    top: "#E38B5E",
    lit: "#C86239",
    shade: "#88371D",
    deep: "#5D2311",
  } satisfies Tone,

  ochre: {
    top: "#DFA96E",
    lit: "#C28048",
    shade: "#8B542E",
    deep: "#5F371D",
  } satisfies Tone,

  rock: {
    top: "#C7B497",
    lit: "#A59073",
    shade: "#74624C",
    deep: "#4B3E30",
  } satisfies Tone,

  iron: {
    top: "#868B92",
    lit: "#5E636B",
    shade: "#2C2F35",
    deep: "#1E2025",
  } satisfies Tone,

  earth: {
    top: "#CBB67E",
    lit: "#AF9661",
    shade: "#7E6941",
    deep: "#5B4B2E",
  } satisfies Tone,

  finialLit: "#F0CD82",
  finialShade: "#B08036",
  moss: "#788856",
  ironSheen: "#C7CBD0",
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function iso(u: number, v: number, z: number, ox: number, oy: number): Pt {
  return [ox + (u - v) * ISO_X, oy + (u + v) * ISO_Y - z];
}

function tracePoly(ctx: CanvasRenderingContext2D, pts: readonly Pt[]): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

function paintPoly(
  d: DrawCtx,
  pts: readonly Pt[],
  fill: string,
  stroke?: string,
  lineWidth?: number,
): void {
  const { ctx, m, halo } = d;
  tracePoly(ctx, pts);
  if (halo) {
    ctx.fillStyle = P.creamEdge;
    ctx.fill();
    ctx.strokeStyle = P.creamEdge;
    ctx.lineWidth = m.halo;
    ctx.stroke();
    return;
  }
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth ?? m.ink;
    ctx.stroke();
  }
}

function strokeLine(
  ctx: CanvasRenderingContext2D,
  a: Pt,
  b: Pt,
  color: string,
  width: number,
): void {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotation = 0,
): void {
  ctx.beginPath();
  ctx.ellipse(cx + 3.2, cy + 2.4, rx, ry, rotation, 0, Math.PI * 2);
  ctx.fillStyle = P.shadowOuter;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(cx + 1.6, cy + 1.2, rx * 0.78, ry * 0.74, rotation, 0, Math.PI * 2);
  ctx.fillStyle = P.shadowCore;
  ctx.fill();
}

function drawIsoShadow(
  ctx: CanvasRenderingContext2D,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  ox: number,
  oy: number,
  shiftX = 4.2,
  shiftY = 2.6,
): void {
  const expand = 2.2;
  const outer: Pt[] = [
    iso(u0 - expand, v0 - expand, 0, ox + shiftX, oy + shiftY),
    iso(u1 + expand, v0 - expand, 0, ox + shiftX, oy + shiftY),
    iso(u1 + expand, v1 + expand, 0, ox + shiftX, oy + shiftY),
    iso(u0 - expand, v1 + expand, 0, ox + shiftX, oy + shiftY),
  ];
  tracePoly(ctx, outer);
  ctx.fillStyle = P.shadowOuter;
  ctx.fill();

  const inner: Pt[] = [
    iso(u0, v0, 0, ox + shiftX * 0.45, oy + shiftY * 0.5),
    iso(u1, v0, 0, ox + shiftX * 0.45, oy + shiftY * 0.5),
    iso(u1, v1, 0, ox + shiftX * 0.45, oy + shiftY * 0.5),
    iso(u0, v1, 0, ox + shiftX * 0.45, oy + shiftY * 0.5),
  ];
  tracePoly(ctx, inner);
  ctx.fillStyle = P.shadowCore;
  ctx.fill();
}

/**
 * Draws an isometric rectangular prism (or tapered frustum when top bounds differ)
 * with sunlit top plane, warm lit left-front face, deep shaded right-front face,
 * crisp charcoal ink outline, and top-left rim highlight.
 */
function isoFrustum(
  d: DrawCtx,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  tu0: number,
  tu1: number,
  tv0: number,
  tv1: number,
  z0: number,
  z1: number,
  ox: number,
  oy: number,
  tone: Tone,
  opts?: { topFill?: string; highlightTop?: boolean; innerStroke?: boolean },
): void {
  const { ctx, m, halo } = d;
  const bL = iso(u0, v1, z0, ox, oy);
  const bF = iso(u1, v1, z0, ox, oy);
  const bR = iso(u1, v0, z0, ox, oy);
  const tB = iso(tu0, tv0, z1, ox, oy);
  const tR = iso(tu1, tv0, z1, ox, oy);
  const tF = iso(tu1, tv1, z1, ox, oy);
  const tL = iso(tu0, tv1, z1, ox, oy);

  const silhouette: Pt[] = [tB, tR, bR, bF, bL, tL];

  if (halo) {
    tracePoly(ctx, silhouette);
    ctx.fillStyle = P.creamEdge;
    ctx.fill();
    ctx.strokeStyle = P.creamEdge;
    ctx.lineWidth = m.halo;
    ctx.stroke();
    return;
  }

  // Left-front sunlit face
  tracePoly(ctx, [bL, bF, tF, tL]);
  ctx.fillStyle = tone.lit;
  ctx.fill();

  // Right-front shaded face
  tracePoly(ctx, [bF, bR, tR, tF]);
  ctx.fillStyle = tone.shade;
  ctx.fill();

  // Top sunlit plane
  tracePoly(ctx, [tB, tR, tF, tL]);
  ctx.fillStyle = opts?.topFill ?? tone.top;
  ctx.fill();

  // Subtle top-left sunlit highlight along upper-left eaves
  if (opts?.highlightTop !== false) {
    strokeLine(ctx, tB, tL, P.highlightSoft, m.hi * 0.85);
    strokeLine(ctx, tL, tF, P.highlightSoft, m.hi * 0.72);
  }

  // Interior structural edge lines
  if (opts?.innerStroke !== false) {
    const innerColor = P.inkSoft;
    const innerW = m.fine * 0.82;
    strokeLine(ctx, tF, bF, innerColor, innerW);
    strokeLine(ctx, tL, tF, innerColor, innerW * 0.85);
    strokeLine(ctx, tF, tR, innerColor, innerW * 0.85);
  }

  // Outer silhouette ink contour
  tracePoly(ctx, silhouette);
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = m.ink;
  ctx.stroke();
}

function isoBox(
  d: DrawCtx,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z0: number,
  z1: number,
  ox: number,
  oy: number,
  tone: Tone,
  opts?: { topFill?: string; highlightTop?: boolean; innerStroke?: boolean },
): void {
  isoFrustum(d, u0, u1, v0, v1, u0, u1, v0, v1, z0, z1, ox, oy, tone, opts);
}

/**
 * Draws an isometric cylinder / tapered drum centered horizontally at cx,
 * standing from base center (cx, baseY) up by height h.
 */
function isoCylinder(
  d: DrawCtx,
  cx: number,
  baseY: number,
  rxBot: number,
  rxTop: number,
  h: number,
  tone: Tone,
  opts?: { showTop?: boolean; sheen?: string },
): void {
  const { ctx, m, halo } = d;
  const ryBot = rxBot * 0.45;
  const ryTop = rxTop * 0.45;
  const topY = baseY - h;

  const traceBody = () => {
    ctx.beginPath();
    ctx.ellipse(cx, topY, rxTop, ryTop, 0, Math.PI, 0, false);
    ctx.lineTo(cx + rxBot, baseY);
    ctx.ellipse(cx, baseY, rxBot, ryBot, 0, 0, Math.PI, false);
    ctx.closePath();
  };

  if (halo) {
    traceBody();
    ctx.fillStyle = P.creamEdge;
    ctx.fill();
    ctx.strokeStyle = P.creamEdge;
    ctx.lineWidth = m.halo;
    ctx.stroke();
    return;
  }

  // Base lit cylinder body
  traceBody();
  ctx.fillStyle = tone.lit;
  ctx.fill();

  // Right-side cylindrical shade band (covers full height so showTop: false stays seamless)
  ctx.beginPath();
  ctx.ellipse(cx, topY, rxTop, ryTop, 0, -Math.PI * 0.47, 0, false);
  ctx.lineTo(cx + rxBot, baseY);
  ctx.ellipse(cx, baseY, rxBot, ryBot, 0, 0, Math.PI * 0.47, false);
  ctx.closePath();
  ctx.fillStyle = tone.shade;
  ctx.fill();

  // Deep shadow strip at far right tangent
  if (tone.deep) {
    ctx.beginPath();
    ctx.ellipse(cx, topY, rxTop, ryTop, 0, -Math.PI * 0.24, 0, false);
    ctx.lineTo(cx + rxBot, baseY);
    ctx.ellipse(cx, baseY, rxBot, ryBot, 0, 0, Math.PI * 0.24, false);
    ctx.closePath();
    ctx.fillStyle = tone.deep;
    ctx.fill();
  }

  // Sunlit vertical specular highlight on upper-left flank
  ctx.beginPath();
  ctx.moveTo(cx - rxTop * 0.62, topY - ryTop * 0.72);
  ctx.lineTo(cx - rxTop * 0.34, topY - ryTop * 0.88);
  ctx.lineTo(cx - rxBot * 0.34, baseY + ryBot * 0.92);
  ctx.lineTo(cx - rxBot * 0.62, baseY + ryBot * 0.76);
  ctx.closePath();
  ctx.fillStyle = opts?.sheen ?? P.highlightSoft;
  ctx.fill();

  // Top elliptical deck
  if (opts?.showTop !== false) {
    ctx.beginPath();
    ctx.ellipse(cx, topY, rxTop, ryTop, 0, 0, Math.PI * 2);
    ctx.fillStyle = tone.top;
    ctx.fill();

    // Sunlit top-left rim arc
    ctx.beginPath();
    ctx.ellipse(cx, topY, rxTop * 0.92, ryTop * 0.92, 0, Math.PI * 0.92, Math.PI * 1.62);
    ctx.strokeStyle = P.highlight;
    ctx.lineWidth = m.hi * 0.72;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(cx, topY, rxTop, ryTop, 0, 0, Math.PI * 2);
    ctx.strokeStyle = P.inkSoft;
    ctx.lineWidth = m.fine * 0.85;
    ctx.stroke();
  }

  // Crisp silhouette ink contour
  traceBody();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = m.ink;
  ctx.stroke();
}

/**
 * Draws an isometric hemispherical/parabolic dome centered at (cx, baseY).
 */
function isoDome(
  d: DrawCtx,
  cx: number,
  baseY: number,
  rx: number,
  dh: number,
  tone: Tone,
): void {
  const { ctx, m, halo } = d;
  const ry = rx * 0.44;

  const traceDome = () => {
    ctx.beginPath();
    ctx.moveTo(cx - rx, baseY);
    ctx.bezierCurveTo(
      cx - rx,
      baseY - dh * 0.86,
      cx - rx * 0.45,
      baseY - dh,
      cx,
      baseY - dh,
    );
    ctx.bezierCurveTo(
      cx + rx * 0.45,
      baseY - dh,
      cx + rx,
      baseY - dh * 0.86,
      cx + rx,
      baseY,
    );
    ctx.ellipse(cx, baseY, rx, ry, 0, 0, Math.PI, false);
    ctx.closePath();
  };

  if (halo) {
    traceDome();
    ctx.fillStyle = P.creamEdge;
    ctx.fill();
    ctx.strokeStyle = P.creamEdge;
    ctx.lineWidth = m.halo;
    ctx.stroke();
    return;
  }

  // Warm lit dome body
  traceDome();
  ctx.fillStyle = tone.lit;
  ctx.fill();

  // Right-side sculpted shade crescent
  ctx.beginPath();
  ctx.moveTo(cx + rx * 0.05, baseY - dh * 0.99);
  ctx.bezierCurveTo(
    cx + rx * 0.48,
    baseY - dh * 0.99,
    cx + rx,
    baseY - dh * 0.84,
    cx + rx,
    baseY,
  );
  ctx.ellipse(cx, baseY, rx, ry, 0, 0, Math.PI * 0.48, false);
  ctx.bezierCurveTo(
    cx + rx * 0.36,
    baseY - dh * 0.25,
    cx + rx * 0.34,
    baseY - dh * 0.72,
    cx + rx * 0.05,
    baseY - dh * 0.99,
  );
  ctx.closePath();
  ctx.fillStyle = tone.shade;
  ctx.fill();

  // Upper-left sunlit cap highlight
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.72, baseY - dh * 0.24);
  ctx.bezierCurveTo(
    cx - rx * 0.72,
    baseY - dh * 0.74,
    cx - rx * 0.34,
    baseY - dh * 0.94,
    cx - rx * 0.04,
    baseY - dh * 0.92,
  );
  ctx.bezierCurveTo(
    cx - rx * 0.28,
    baseY - dh * 0.74,
    cx - rx * 0.44,
    baseY - dh * 0.46,
    cx - rx * 0.48,
    baseY - dh * 0.16,
  );
  ctx.closePath();
  ctx.fillStyle = tone.top;
  ctx.fill();

  // Specular rim gleam
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.74, baseY - dh * 0.28);
  ctx.quadraticCurveTo(cx - rx * 0.64, baseY - dh * 0.78, cx - rx * 0.16, baseY - dh * 0.92);
  ctx.strokeStyle = P.highlightSoft;
  ctx.lineWidth = m.hi * 0.95;
  ctx.stroke();

  // Crisp charcoal dome contour
  traceDome();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = m.ink;
  ctx.stroke();
}

/** Recessed dark doorway or blind niche on the left-front face (fixed v). */
function leftFacePortal(
  d: DrawCtx,
  u0: number,
  u1: number,
  v: number,
  z0: number,
  z1: number,
  ox: number,
  oy: number,
  opts?: { arched?: boolean; fill?: string; frame?: string },
): void {
  if (d.halo) return;
  const { ctx, m } = d;
  const bl = iso(u0, v, z0, ox, oy);
  const br = iso(u1, v, z0, ox, oy);

  if (opts?.frame) {
    const pad = 1.8;
    const fPts: Pt[] = [
      iso(u0 - pad, v, z0, ox, oy),
      iso(u1 + pad, v, z0, ox, oy),
      iso(u1 + pad, v, z1 + pad * 1.1, ox, oy),
      iso(u0 - pad, v, z1 + pad * 1.1, ox, oy),
    ];
    tracePoly(ctx, fPts);
    ctx.fillStyle = opts.frame;
    ctx.fill();
    ctx.strokeStyle = P.inkSoft;
    ctx.lineWidth = m.fine * 0.8;
    ctx.stroke();
  }

  ctx.beginPath();
  if (opts?.arched) {
    const midU = (u0 + u1) * 0.5;
    const springZ = z0 + (z1 - z0) * 0.58;
    const sl = iso(u0, v, springZ, ox, oy);
    const sr = iso(u1, v, springZ, ox, oy);
    const apex = iso(midU, v, z1 + (z1 - z0) * 0.16, ox, oy);
    ctx.moveTo(bl[0], bl[1]);
    ctx.lineTo(sl[0], sl[1]);
    ctx.quadraticCurveTo(iso(u0, v, z1, ox, oy)[0], iso(u0, v, z1, ox, oy)[1], apex[0], apex[1]);
    ctx.quadraticCurveTo(iso(u1, v, z1, ox, oy)[0], iso(u1, v, z1, ox, oy)[1], sr[0], sr[1]);
    ctx.lineTo(br[0], br[1]);
  } else {
    const tl = iso(u0, v, z1, ox, oy);
    const tr = iso(u1, v, z1, ox, oy);
    ctx.moveTo(bl[0], bl[1]);
    ctx.lineTo(tl[0], tl[1]);
    ctx.lineTo(tr[0], tr[1]);
    ctx.lineTo(br[0], br[1]);
  }
  ctx.closePath();
  ctx.fillStyle = opts?.fill ?? P.void;
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = m.fine * 0.9;
  ctx.stroke();
}

/** Recessed dark doorway or carved niche on the right-front face (fixed u). */
function rightFaceNiche(
  d: DrawCtx,
  u: number,
  v0: number,
  v1: number,
  z0: number,
  z1: number,
  ox: number,
  oy: number,
  fill: string = P.voidMid,
): void {
  if (d.halo) return;
  const pts: Pt[] = [
    iso(u, v0, z0, ox, oy),
    iso(u, v1, z0, ox, oy),
    iso(u, v1, z1, ox, oy),
    iso(u, v0, z1, ox, oy),
  ];
  tracePoly(d.ctx, pts);
  d.ctx.fillStyle = fill;
  d.ctx.fill();
  d.ctx.strokeStyle = P.inkSoft;
  d.ctx.lineWidth = d.m.fine * 0.85;
  d.ctx.stroke();
}

/** Draws a short flight of isometric steps projecting toward front-left (+v). */
function frontLeftSteps(
  d: DrawCtx,
  u0: number,
  u1: number,
  vStart: number,
  vEnd: number,
  z0: number,
  z1: number,
  steps: number,
  ox: number,
  oy: number,
  tone: Tone,
): void {
  const dv = (vEnd - vStart) / steps;
  const dz = (z1 - z0) / steps;
  for (let i = 0; i < steps; i += 1) {
    const sv0 = vStart + i * dv;
    const sv1 = vStart + (i + 1) * dv;
    const sz1 = z1 - i * dz;
    isoBox(d, u0, u1, sv0, sv1, z0, sz1, ox, oy, tone, {
      innerStroke: d.m.detail,
      highlightTop: i === 0,
    });
  }
}

/** Small square harmika + triple umbrella finial atop a stupa dome. */
function stupaFinial(d: DrawCtx, cx: number, domeTopY: number, scale = 1): void {
  const { ctx, m, halo } = d;
  const hw = 6.2 * scale;
  const hh = 6.5 * scale;
  const oy = domeTopY + 3.2 * scale;

  isoBox(d, -hw, hw, -hw, hw, 0, hh, cx, oy, {
    top: P.finialLit,
    lit: P.ochre.top,
    shade: P.finialShade,
  });

  const mastBot = oy - hh - 0.5 * scale;
  const mastTop = mastBot - 13.5 * scale;

  if (halo) {
    strokeLine(ctx, [cx, mastBot], [cx, mastTop], P.creamEdge, m.halo + 2.4 * scale);
    for (let i = 0; i < 3; i += 1) {
      const uy = mastBot - (4.2 + i * 3.8) * scale;
      const ur = (6.8 - i * 1.65) * scale;
      ctx.beginPath();
      ctx.ellipse(cx, uy, ur, ur * 0.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = P.creamEdge;
      ctx.fill();
      ctx.strokeStyle = P.creamEdge;
      ctx.lineWidth = m.halo;
      ctx.stroke();
    }
    return;
  }

  strokeLine(ctx, [cx, mastBot], [cx, mastTop], P.ink, Math.max(m.ink * 0.9, 2.2 * scale));

  for (let i = 0; i < 3; i += 1) {
    const uy = mastBot - (4.2 + i * 3.8) * scale;
    const ur = (6.8 - i * 1.65) * scale;
    ctx.beginPath();
    ctx.ellipse(cx, uy, ur, ur * 0.36, 0, 0, Math.PI * 2);
    ctx.fillStyle = i === 2 ? P.finialLit : P.sand.top;
    ctx.fill();
    ctx.strokeStyle = P.ink;
    ctx.lineWidth = m.fine * 0.9;
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------
// 20 Motif Renderers (15 architectural types + 5 bespoke flagship monuments)
// ---------------------------------------------------------------------------

const MOTIF_SPECS: Readonly<Record<MotifId, MotifSpec>> = {
  /** 1. Classical flat-roofed square Gupta sandstone garbhagriha shrine. */
  shrine: {
    shadow: (ctx) => drawIsoShadow(ctx, -20, 20, -20, 20, 0, 21),
    draw: (d) => {
      const ox = 0;
      const oy = 21;
      isoBox(d, -20, 20, -20, 20, 0, 7, ox, oy, P.sand);
      isoBox(d, -15, 15, -15, 15, 7, 34, ox, oy, P.sand);

      // Molded cornice overhang & low flat roof slab
      isoBox(d, -18.5, 18.5, -18.5, 18.5, 34, 40, ox, oy, P.sand);
      isoBox(d, -13.5, 13.5, -13.5, 13.5, 40, 43.5, ox, oy, P.sand, { innerStroke: false });

      // Recessed sanctuary doorway + carved surround + entry steps
      leftFacePortal(d, -5.2, 5.2, 15, 7, 25.5, ox, oy, { frame: P.sand.top });
      frontLeftSteps(d, -5.8, 5.8, 15, 22.5, 0, 6.2, 2, ox, oy, P.sand);

      // Subtle side relief niche & stone stringcourse
      rightFaceNiche(d, 15, -4.8, 4.8, 14, 27, ox, oy, P.sand.deep);
      if (!d.halo && d.m.detail) {
        strokeLine(
          d.ctx,
          iso(-15, 15, 30.5, ox, oy),
          iso(15, 15, 30.5, ox, oy),
          P.sand.shade,
          d.m.fine * 0.8,
        );
        strokeLine(
          d.ctx,
          iso(15, 15, 30.5, ox, oy),
          iso(15, -15, 30.5, ox, oy),
          P.sand.deep,
          d.m.fine * 0.8,
        );
      }
    },
  },

  /** 2. Tall curvilinear / stepped terracotta brick shikhara temple with amalaka crown. */
  brick_temple: {
    shadow: (ctx) => drawIsoShadow(ctx, -17, 17, -17, 17, 0, 27),
    draw: (d) => {
      const ox = 0;
      const oy = 27;
      isoBox(d, -16.8, 16.8, -16.8, 16.8, 0, 6.5, ox, oy, P.terra);
      isoBox(d, -13.6, 13.6, -13.6, 13.6, 6.5, 22, ox, oy, P.terra);
      leftFacePortal(d, -4.5, 4.5, 13.6, 6.5, 18.8, ox, oy, { arched: true, frame: P.terra.top });
      rightFaceNiche(d, 13.6, -3.8, 3.8, 10.5, 18.5, ox, oy, P.terra.deep);

      // Curvilinear 4-tier shikhara spire tapering smoothly upward
      isoFrustum(d, -14.2, 14.2, -14.2, 14.2, -11.6, 11.6, -11.6, 11.6, 22, 31.5, ox, oy, P.terra);
      isoFrustum(d, -12, 12, -12, 12, -9.2, 9.2, -9.2, 9.2, 31.5, 41, ox, oy, P.terra);
      isoFrustum(d, -9.6, 9.6, -9.6, 9.6, -6.5, 6.5, -6.5, 6.5, 41, 49.5, ox, oy, P.terra);
      isoFrustum(d, -6.8, 6.8, -6.8, 6.8, -4.1, 4.1, -4.1, 4.1, 49.5, 56, ox, oy, P.terra);

      // Ribbed golden-sandstone amalaka & pointed kalasha finial
      const apexY = oy - 57.5;
      if (d.halo) {
        d.ctx.beginPath();
        d.ctx.ellipse(ox, apexY - 2, 6.2, 3.5, 0, 0, Math.PI * 2);
        d.ctx.fillStyle = P.creamEdge;
        d.ctx.fill();
        d.ctx.strokeStyle = P.creamEdge;
        d.ctx.lineWidth = d.m.halo;
        d.ctx.stroke();
        paintPoly(d, [[ox - 2.6, apexY - 4], [ox, apexY - 10.5], [ox + 2.6, apexY - 4]], P.creamEdge);
      } else {
        d.ctx.beginPath();
        d.ctx.ellipse(ox, apexY - 2, 6.2, 3.4, 0, 0, Math.PI * 2);
        d.ctx.fillStyle = P.finialLit;
        d.ctx.fill();
        d.ctx.beginPath();
        d.ctx.ellipse(ox + 1.8, apexY - 1.6, 4.2, 2.7, 0, -Math.PI * 0.45, Math.PI * 0.65);
        d.ctx.fillStyle = P.finialShade;
        d.ctx.fill();
        d.ctx.beginPath();
        d.ctx.ellipse(ox, apexY - 2, 6.2, 3.4, 0, 0, Math.PI * 2);
        d.ctx.strokeStyle = P.ink;
        d.ctx.lineWidth = d.m.ink * 0.9;
        d.ctx.stroke();

        paintPoly(
          d,
          [[ox - 2.6, apexY - 4.2], [ox, apexY - 10.5], [ox + 2.6, apexY - 4.2]],
          P.finialLit,
          P.ink,
          d.m.fine,
        );
      }
    },
  },

  /** 3. Multi-tiered stepped ziggurat terraced temple with projecting frontal staircase. */
  terraced_temple: {
    shadow: (ctx) => drawIsoShadow(ctx, -21.5, 21.5, -21.5, 21.5, 0, 21),
    draw: (d) => {
      const ox = 0;
      const oy = 21;
      // Three bold diminishing square terraces with warm sandstone decks
      isoBox(d, -21.5, 21.5, -21.5, 21.5, 0, 10.5, ox, oy, P.terra, { topFill: P.sand.top });
      isoBox(d, -15.5, 15.5, -15.5, 15.5, 10.5, 21, ox, oy, P.terra, { topFill: P.sand.top });
      isoBox(d, -10, 10, -10, 10, 21, 30.5, ox, oy, P.ochre, { topFill: P.sand.top });

      // Small crowning sanctuary shrine atop the upper terrace
      isoBox(d, -6.2, 6.2, -6.2, 6.2, 30.5, 41.5, ox, oy, P.sand);
      isoBox(d, -7.4, 7.4, -7.4, 7.4, 41.5, 45, ox, oy, P.sand, { innerStroke: false });
      leftFacePortal(d, -2.5, 2.5, 6.2, 30.5, 38.5, ox, oy);

      // Central projecting staircase climbing the lower two terraces
      frontLeftSteps(d, -4.4, 4.4, 15.5, 25.5, 0, 19.5, 4, ox, oy, P.sand);
    },
  },

  /** 4. Quadrangular Gupta vihara monastery with hollow recessed inner courtyard. */
  monastery: {
    shadow: (ctx) => drawIsoShadow(ctx, -22, 22, -22, 22, 0, 11),
    draw: (d) => {
      const ox = 0;
      const oy = 11;
      // Outer foundation plinth
      isoBox(d, -22, 22, -22, 22, 0, 3.5, ox, oy, P.sand, { innerStroke: false });

      // Sunken courtyard pavement
      if (!d.halo) {
        const court: Pt[] = [
          iso(-14, -14, 3.5, ox, oy),
          iso(14, -14, 3.5, ox, oy),
          iso(14, 14, 3.5, ox, oy),
          iso(-14, 14, 3.5, ox, oy),
        ];
        paintPoly(d, court, P.sand.lit);
        // Cast shadow from back-left cloister wing across courtyard corner
        const cShadow: Pt[] = [
          iso(-14, -14, 3.5, ox, oy),
          iso(14, -14, 3.5, ox, oy),
          iso(14, -6, 3.5, ox, oy),
          iso(-5, -6, 3.5, ox, oy),
          iso(-5, 14, 3.5, ox, oy),
          iso(-14, 14, 3.5, ox, oy),
        ];
        paintPoly(d, cShadow, P.sand.shade);
      }

      // Back-right wing & inner cell doors
      isoBox(d, -21, 21, -21, -13.5, 3.5, 16.5, ox, oy, P.terra, { topFill: P.terra.top });
      for (const u of [-8.5, 0, 8.5]) {
        leftFacePortal(d, u - 2.1, u + 2.1, -13.5, 3.5, 11, ox, oy, { fill: P.void });
      }

      // Back-left wing & inner cell doors
      isoBox(d, -21, -13.5, -13.5, 21, 3.5, 16.5, ox, oy, P.terra, { topFill: P.terra.top });
      for (const v of [-7, 2, 10]) {
        rightFaceNiche(d, -13.5, v - 2, v + 2, 3.5, 11, ox, oy, P.void);
      }

      // Front-right enclosing wing
      isoBox(d, 13.5, 21, -13.5, 13.5, 3.5, 16.5, ox, oy, P.terra, { topFill: P.terra.top });

      // Front-left wing + elevated central gateway pavilion
      isoBox(d, -13.5, 21, 13.5, 21, 3.5, 16.5, ox, oy, P.terra, { topFill: P.terra.top });
      isoBox(d, -5.8, 5.8, 12.8, 22.8, 3.5, 22.5, ox, oy, P.terra, { topFill: P.sand.top });
      leftFacePortal(d, -2.8, 2.8, 22.8, 3.5, 14.5, ox, oy, { arched: true });
    },
  },

  /** 5. Free-standing carved sandstone ceremonial gateway / torana arch with open daylight center. */
  gateway: {
    shadow: (ctx) => {
      drawIsoShadow(ctx, -20.5, -11.5, -5.5, 5.5, 0, 23, 3.8, 2.4);
      drawIsoShadow(ctx, 11.5, 20.5, -5.5, 5.5, 0, 23, 3.8, 2.4);
    },
    draw: (d) => {
      const ox = 0;
      const oy = 23;
      // Left & right stepped column bases
      isoBox(d, -20.5, -11, -5.5, 5.5, 0, 6.2, ox, oy, P.sand);
      isoBox(d, 11, 20.5, -5.5, 5.5, 0, 6.2, ox, oy, P.sand);

      // Left & right sculpted sandstone pillars (leaving generous open central daylight arch)
      isoBox(d, -18.2, -12.5, -3.5, 3.5, 6.2, 34, ox, oy, P.sand);
      isoBox(d, 12.5, 18.2, -3.5, 3.5, 6.2, 34, ox, oy, P.sand);

      // Capital brackets flaring gently under lintel
      isoBox(d, -19.5, -10.5, -4.4, 4.4, 30.2, 34.4, ox, oy, P.ochre, { innerStroke: false });
      isoBox(d, 10.5, 19.5, -4.4, 4.4, 30.2, 34.4, ox, oy, P.ochre, { innerStroke: false });

      // Lower carved stone architrave beam
      isoBox(d, -22.5, 22.5, -5, 5, 34.4, 39.8, ox, oy, P.sand);

      // Short decorative spacer uprights between architraves
      isoBox(d, -16.5, -12.5, -3.2, 3.2, 39.8, 43.2, ox, oy, P.ochre, { innerStroke: false });
      isoBox(d, -2.1, 2.1, -3.2, 3.2, 39.8, 43.2, ox, oy, P.ochre, { innerStroke: false });
      isoBox(d, 12.5, 16.5, -3.2, 3.2, 39.8, 43.2, ox, oy, P.ochre, { innerStroke: false });

      // Upper ceremonial torana beam + crowning crest finial
      isoBox(d, -24.5, 24.5, -4.2, 4.2, 43.2, 48, ox, oy, P.sand);
      isoBox(d, -3.8, 3.8, -3, 3, 48, 52, ox, oy, {
        top: P.finialLit,
        lit: P.ochre.top,
        shade: P.finialShade,
      });
    },
  },

  /** 6. Classical hemispherical Buddhist stupa with harmika railing & triple umbrella spire. */
  stupa: {
    shadow: (ctx) => drawGroundShadow(ctx, 0, 23, 33, 15),
    draw: (d) => {
      const cx = 0;
      const baseY = 21.5;
      isoCylinder(d, cx, baseY, 31, 31, 8.5, P.terra);
      isoDome(d, cx, baseY - 7.5, 26.8, 30.5, P.sand);
      stupaFinial(d, cx, baseY - 38, 1.0);
    },
  },

  /** 7. Square stepped terracotta-terraced stupa crowned by a sandstone dome & harmika. */
  terraced_stupa: {
    shadow: (ctx) => drawIsoShadow(ctx, -21, 21, -21, 21, 0, 18.5),
    draw: (d) => {
      const ox = 0;
      const oy = 18.5;
      isoBox(d, -21, 21, -21, 21, 0, 9.5, ox, oy, P.terra, { topFill: P.sand.top });
      frontLeftSteps(d, -4.5, 4.5, 21, 25.5, 0, 8.5, 2, ox, oy, P.terra);
      isoBox(d, -14.8, 14.8, -14.8, 14.8, 9.5, 19.2, ox, oy, P.terra, { topFill: P.sand.top });

      const drumY = oy - 18.8;
      isoCylinder(d, ox, drumY, 15.8, 15.8, 4.5, P.ochre);
      isoDome(d, ox, drumY - 4, 14.6, 18.2, P.sand);
      stupaFinial(d, ox, drumY - 22.2, 0.72);
    },
  },

  /** 8. Monumental rock-cut cliff cave facade pierced by a horseshoe chaitya-arch portal. */
  cave: {
    shadow: (ctx) => drawGroundShadow(ctx, 1, 28, 36, 12, -0.06),
    draw: (d) => {
      const { ctx, m, halo } = d;
      const cliffLeft: Pt[] = [
        [-34, 24],
        [-31, -18],
        [-14, -34],
        [10, -28],
        [12, 32],
      ];
      const cliffTop: Pt[] = [
        [-31, -18],
        [-14, -34],
        [6, -37],
        [28, -24],
        [10, -28],
      ];
      const cliffRight: Pt[] = [
        [10, -28],
        [28, -24],
        [36, 19],
        [12, 32],
      ];

      if (halo) {
        const outline: Pt[] = [
          [-34, 24],
          [-31, -18],
          [-14, -34],
          [6, -37],
          [28, -24],
          [36, 19],
          [12, 32],
        ];
        paintPoly(d, outline, P.creamEdge);
        return;
      }

      paintPoly(d, cliffTop, P.rock.top);
      paintPoly(d, cliffLeft, P.rock.lit);
      paintPoly(d, cliffRight, P.rock.shade);

      // Rock strata accents on shaded flank
      if (m.detail) {
        strokeLine(ctx, [15, -14], [30, -8], P.rock.deep, m.fine * 0.85);
        strokeLine(ctx, [14, 4], [33, 8], P.rock.deep, m.fine * 0.85);
      }

      // Carved warm ochre cornice brow above the cave mouth
      const brow: Pt[] = [
        [-27, -14],
        [7, -8],
        [7, -14],
        [-27, -20],
      ];
      paintPoly(d, brow, P.ochre.top, P.inkSoft, m.fine * 0.85);

      // Sunlit highlight along upper-left cliff ridge
      strokeLine(ctx, [-31, -18], [-14, -34], P.highlightSoft, m.hi * 0.9);
      strokeLine(ctx, [-14, -34], [6, -37], P.highlightSoft, m.hi * 0.8);

      // Outer carved horseshoe chaitya-arch molding aligned to the cliff base line
      const cx = -9.5;
      ctx.beginPath();
      ctx.moveTo(cx - 12.5, 26.1);
      ctx.lineTo(cx - 11, 14);
      ctx.bezierCurveTo(cx - 16.5, 4, cx - 14.5, -11, cx, -15.5);
      ctx.bezierCurveTo(cx + 14.5, -11, cx + 16.5, 4, cx + 11, 14);
      ctx.lineTo(cx + 12.5, 30.4);
      ctx.closePath();
      ctx.fillStyle = P.ochre.lit;
      ctx.fill();
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.fine;
      ctx.stroke();

      // Deep charcoal horseshoe chaitya interior portal
      ctx.beginPath();
      ctx.moveTo(cx - 8.8, 26.7);
      ctx.lineTo(cx - 7.4, 15.5);
      ctx.bezierCurveTo(cx - 12.2, 6.5, cx - 10.6, -6.5, cx, -10.4);
      ctx.bezierCurveTo(cx + 10.6, -6.5, cx + 12.2, 6.5, cx + 7.4, 15.5);
      ctx.lineTo(cx + 8.8, 29.8);
      ctx.closePath();
      ctx.fillStyle = P.void;
      ctx.fill();
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.fine * 0.9;
      ctx.stroke();

      // Sunlit inner arch highlight rim
      ctx.beginPath();
      ctx.moveTo(cx - 11.2, 4);
      ctx.quadraticCurveTo(cx - 11.5, -9, cx - 1, -13.5);
      ctx.strokeStyle = P.highlightSoft;
      ctx.lineWidth = m.hi * 0.85;
      ctx.stroke();

      // Outer cliff ink contour
      tracePoly(ctx, [
        [-34, 24],
        [-31, -18],
        [-14, -34],
        [6, -37],
        [28, -24],
        [36, 19],
        [12, 32],
      ]);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.ink;
      ctx.stroke();
    },
  },

  /** 9. Asymmetric natural cantilevered overhanging rock shelter with wide cavern mouth. */
  shelter: {
    shadow: (ctx) => drawGroundShadow(ctx, 0, 27, 37, 11.5, 0.04),
    draw: (d) => {
      const { ctx, m, halo } = d;
      const outer: Pt[] = [
        [-38, -14],
        [-22, -29],
        [16, -24],
        [37, 4],
        [33, 29],
        [-18, 32],
        [-34, 23],
        [-27, 6],
        [-38, -2],
      ];

      if (halo) {
        paintPoly(d, outer, P.creamEdge);
        return;
      }

      // Warm stone floor apron inside the shelter
      paintPoly(d, [[-34, 23], [-14, 11], [24, 19], [33, 29], [-18, 32]], P.sand.lit);

      // Deep sheltered dark horizontal cavern mouth tucked beneath the rock overhang
      const cavern: Pt[] = [
        [-32, 22],
        [-32, -2],
        [14, -2],
        [20, 26],
        [-14, 27],
      ];
      paintPoly(d, cavern, P.void);

      // Rear-right supporting natural boulder mass
      const anchor: Pt[] = [
        [10, -4],
        [37, 4],
        [33, 29],
        [12, 27],
      ];
      paintPoly(d, anchor, P.rock.shade);

      // Cantilevered sunlit upper overhang slab (iconic slanted rock brow!)
      const browTop: Pt[] = [
        [-38, -14],
        [-22, -29],
        [16, -24],
        [37, 4],
        [12, -3],
        [-24, -10],
      ];
      paintPoly(d, browTop, P.rock.top);

      // Thick sunlit front-left edge of the overhanging brow
      const browFace: Pt[] = [
        [-38, -14],
        [-24, -10],
        [12, -3],
        [10, 8],
        [-28, 3],
        [-38, -2],
      ];
      paintPoly(d, browFace, P.ochre.lit);

      // Dark shadowed underside of cantilevered overhang
      const under: Pt[] = [
        [-36, -1],
        [-26, 4],
        [10, 8],
        [8, 13],
        [-28, 9],
      ];
      paintPoly(d, under, P.rock.deep);

      // Small sunlit talus stone at shelter mouth
      paintPoly(d, [[-29, 25], [-23, 20], [-15, 24], [-18, 30]], P.rock.lit, P.ink, m.fine * 0.9);

      // Crisp top-left ridge highlight
      strokeLine(ctx, [-38, -14], [-22, -29], P.highlight, m.hi * 0.95);
      strokeLine(ctx, [-22, -29], [16, -24], P.highlightSoft, m.hi * 0.8);

      // Exterior ink contour
      tracePoly(ctx, outer);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.ink;
      ctx.stroke();
    },
  },

  /** 10. Dressed upright inscribed stone stele / prashasti slab with chiseled grooves. */
  slab: {
    shadow: (ctx) => drawIsoShadow(ctx, -17, 17, -9, 9, 0, 26),
    draw: (d) => {
      const ox = 0;
      const oy = 26;
      // Stepped stone pedestal base
      isoBox(d, -16.5, 16.5, -8.5, 8.5, 0, 7.5, ox, oy, P.sand);

      // Upright dressed rectangular stele
      isoBox(d, -12.5, 12.5, -4, 4, 7.5, 52, ox, oy, P.sand);

      // Softly tapered/arched top crest
      isoFrustum(d, -12.5, 12.5, -4, 4, -8.2, 8.2, -3.5, 3.5, 52, 58, ox, oy, P.sand);

      if (!d.halo) {
        // Recessed epigraphic frame panel on sunlit left-front face (v = 4)
        const frame: Pt[] = [
          iso(-9.8, 4, 13, ox, oy),
          iso(9.8, 4, 13, ox, oy),
          iso(9.8, 4, 47.5, ox, oy),
          iso(-9.8, 4, 47.5, ox, oy),
        ];
        paintPoly(d, frame, P.sand.top, P.sand.shade, d.m.fine * 0.8);

        // Chiseled horizontal script grooves (abstract engraved lines, no letters)
        const lines: readonly [number, number][] = [
          [42.5, 7.6],
          [35.5, 7.6],
          [28.5, 7.6],
          [21.5, 5.2],
        ];
        for (const [z, uEnd] of lines) {
          strokeLine(
            d.ctx,
            iso(-7.4, 4, z, ox, oy),
            iso(uEnd, 4, z, ox, oy),
            P.inkSoft,
            d.m.fine * 1.05,
          );
          if (d.m.detail) {
            strokeLine(
              d.ctx,
              iso(-7.4, 4, z - 1.3, ox, oy),
              iso(uEnd, 4, z - 1.3, ox, oy),
              P.highlightSoft,
              d.m.fine * 0.55,
            );
          }
        }
      }
    },
  },

  /** 11. Natural craggy boulder outcrop with a smoothed, horizontally incised inscription panel. */
  rock_inscription: {
    shadow: (ctx) => drawGroundShadow(ctx, 1, 23, 37, 12.5, -0.05),
    draw: (d) => {
      const { ctx, m, halo } = d;
      const outline: Pt[] = [
        [-38, 17],
        [-33, -8],
        [-14, -25],
        [14, -22],
        [34, -5],
        [38, 18],
        [14, 30],
        [-18, 29],
      ];

      if (halo) {
        paintPoly(d, outline, P.creamEdge);
        return;
      }

      // Faceted granite/basalt boulder planes
      paintPoly(d, [[-33, -8], [-14, -25], [14, -22], [11, -5], [-16, -2]], P.rock.top);
      paintPoly(d, [[-38, 17], [-33, -8], [-16, -2], [11, -5], [14, 30], [-18, 29]], P.rock.lit);
      paintPoly(d, [[11, -5], [14, -22], [34, -5], [38, 18], [14, 30]], P.rock.shade);
      paintPoly(d, [[24, 2], [34, -5], [38, 18], [14, 30]], P.rock.deep);

      // Smoothed buff-sandstone inset inscription panel carved into front-left face
      const panel: Pt[] = [
        [-27, 1],
        [4, -1],
        [6, 22],
        [-24, 23],
      ];
      paintPoly(d, panel, P.sand.top, P.ink, m.fine * 0.95);

      // Chiseled horizontal epigraphic grooves (no letters)
      const grooveYs = [6, 11.5, 17];
      const grooveEnds = [0.5, 1, -4.5];
      for (let i = 0; i < grooveYs.length; i += 1) {
        strokeLine(
          ctx,
          [-21.5, grooveYs[i]],
          [grooveEnds[i], grooveYs[i] - 0.8],
          P.inkSoft,
          m.fine * 1.1,
        );
      }

      // Sunlit top-left boulder ridge highlight
      strokeLine(ctx, [-33, -8], [-14, -25], P.highlight, m.hi * 0.9);
      strokeLine(ctx, [-14, -25], [14, -22], P.highlightSoft, m.hi * 0.8);

      // Crisp boulder outline
      tracePoly(ctx, outline);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.ink;
      ctx.stroke();
    },
  },

  /** 12. Free-standing Gupta carved sandstone stambha pillar with lotus-bell capital & square abacus. */
  pillar: {
    shadow: (ctx) => drawIsoShadow(ctx, -14.5, 14.5, -14.5, 14.5, 0, 28, 5, 2.8),
    draw: (d) => {
      const ox = 0;
      const oy = 28;
      // Two-tier square sandstone pedestal
      isoBox(d, -14.5, 14.5, -14.5, 14.5, 0, 5.5, ox, oy, P.sand);
      isoBox(d, -10, 10, -10, 10, 5.5, 11, ox, oy, P.ochre);

      // Tall tapering sandstone shaft
      const shaftBaseY = oy - 10;
      isoCylinder(d, ox, shaftBaseY, 6.2, 5.1, 37, P.sand, { showTop: false });

      // Flared lotus-bell capital opening cleanly toward the broad abacus
      isoCylinder(d, ox, shaftBaseY - 36.5, 5.4, 9.8, 8.5, P.ochre, { showTop: false });

      // Broad square sandstone abacus slab crowning the capital
      isoBox(d, -9.5, 9.5, -9.5, 9.5, 0, 4.8, ox, shaftBaseY - 45.5, P.sand);
    },
  },

  /** 13. Archaeological earthen mound / tila with contour shoulder & exposed brick corner. */
  mound: {
    shadow: (ctx) => drawGroundShadow(ctx, 1, 21.5, 39, 13.5),
    draw: (d) => {
      const { ctx, m, halo } = d;
      const traceMound = () => {
        ctx.beginPath();
        ctx.moveTo(-39, 18);
        ctx.bezierCurveTo(-36, 0, -22, -20, -2, -21);
        ctx.bezierCurveTo(18, -22, 34, -2, 39, 18);
        ctx.ellipse(0, 18, 39, 13.5, 0, 0, Math.PI, false);
        ctx.closePath();
      };

      if (halo) {
        traceMound();
        ctx.fillStyle = P.creamEdge;
        ctx.fill();
        ctx.strokeStyle = P.creamEdge;
        ctx.lineWidth = m.halo;
        ctx.stroke();
        return;
      }

      // Sunlit earthen mound mass
      traceMound();
      ctx.fillStyle = P.earth.lit;
      ctx.fill();

      // Right shaded hillside slope
      ctx.beginPath();
      ctx.moveTo(0, -21);
      ctx.bezierCurveTo(19, -21, 34, -2, 39, 18);
      ctx.ellipse(0, 18, 39, 13.5, 0, 0, Math.PI * 0.44, false);
      ctx.bezierCurveTo(12, 16, 12, -8, 0, -21);
      ctx.closePath();
      ctx.fillStyle = P.earth.shade;
      ctx.fill();

      // Sunlit upper-left crest cap
      ctx.beginPath();
      ctx.moveTo(-27, 4);
      ctx.bezierCurveTo(-24, -12, -13, -20, -1, -20);
      ctx.bezierCurveTo(-9, -11, -12, 0, -16, 8);
      ctx.closePath();
      ctx.fillStyle = P.earth.top;
      ctx.fill();

      // Subtle sage-turf contour accent on upper shoulder
      ctx.beginPath();
      ctx.ellipse(-7, -8, 12, 4.5, -0.18, 0, Math.PI * 2);
      ctx.fillStyle = P.moss;
      ctx.fill();

      // Gentle archaeological contour line
      if (m.detail) {
        ctx.beginPath();
        ctx.moveTo(-31, 10);
        ctx.quadraticCurveTo(0, 20, 32, 11);
        ctx.strokeStyle = P.earth.deep;
        ctx.lineWidth = m.fine * 0.8;
        ctx.stroke();
      }

      // Highlight along sunlit upper-left ridge
      ctx.beginPath();
      ctx.moveTo(-32, 5);
      ctx.quadraticCurveTo(-21, -17, -2, -19.5);
      ctx.strokeStyle = P.highlightSoft;
      ctx.lineWidth = m.hi * 0.9;
      ctx.stroke();

      // Outer mound contour
      traceMound();
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.ink;
      ctx.stroke();

      // Exposed terracotta-brick ruin corner peeking from the front-left excavated cut
      isoBox(d, -10, 3, 2, 14, 0, 9.5, -6, 17, P.terra);
    },
  },

  /** 14. Excavated low cutaway terracotta-brick foundation walls over cleared sandy rooms. */
  foundations: {
    shadow: (ctx) => drawIsoShadow(ctx, -21, 21, -21, 21, 0, 10),
    draw: (d) => {
      const ox = 0;
      const oy = 10;
      // Cleared sandy archaeological pad
      isoBox(d, -21, 21, -21, 21, 0, 3.2, ox, oy, P.sand, { topFill: P.sand.top });

      // Back-right broken brick foundation wall (stepped down toward right end)
      isoBox(d, -20, 5, -20, -14.2, 3.2, 16, ox, oy, P.terra);
      isoBox(d, 5, 16, -20, -14.2, 3.2, 10.5, ox, oy, P.terra);

      // Back-left broken brick foundation wall (stepped down toward front)
      isoBox(d, -20, -14.2, -14.2, 4, 3.2, 15, ox, oy, P.terra);
      isoBox(d, -20, -14.2, 4, 14, 3.2, 9.2, ox, oy, P.terra);

      // Interior dividing cross-wall revealing two distinct excavated chambers
      isoBox(d, -14.2, 5.5, -2.5, 2.5, 3.2, 11.2, ox, oy, P.terra);

      // Front-right low ruined wall
      isoBox(d, 13.5, 19.5, -9, 6, 3.2, 11, ox, oy, P.terra);
      isoBox(d, 13.5, 19.5, 6, 15, 3.2, 7.2, ox, oy, P.terra);

      // Front-left threshold foundation sill
      isoBox(d, -6.5, 6.5, 14.2, 19.5, 3.2, 8.2, ox, oy, P.ochre);
    },
  },

  /** 15. Fortified citadel rampart corner with stout bastion tower, merlons & arched gate. */
  fort: {
    shadow: (ctx) => drawIsoShadow(ctx, -21, 16, -21, 16, 0, 17),
    draw: (d) => {
      const ox = 0;
      const oy = 17;
      // Enclosed raised inner citadel ground
      isoBox(d, -18, 10, -18, 10, 0, 16, ox, oy, P.sand, { innerStroke: false });

      // Right-front defensive stone rampart wall + 3 merlons
      isoBox(d, 4, 13, -21, 4, 0, 29, ox, oy, P.rock);
      for (const v0 of [-20, -11.5, -3]) {
        isoBox(d, 5, 13, v0, v0 + 5.2, 29, 36, ox, oy, P.rock, {
          topFill: P.sand.top,
          innerStroke: false,
        });
      }

      // Left-front defensive stone rampart wall + dark arched citadel gate + 3 merlons
      isoBox(d, -21, 4, 4, 13, 0, 29, ox, oy, P.rock);
      leftFacePortal(d, -14.5, -4.5, 13, 0, 17.5, ox, oy, { arched: true, frame: P.ochre.top });
      for (const u0 of [-20, -11.5, -3]) {
        isoBox(d, u0, u0 + 5.2, 5, 13, 29, 36, ox, oy, P.rock, {
          topFill: P.sand.top,
          innerStroke: false,
        });
      }

      // Stout projecting forward corner bastion tower + 4 corner merlons
      isoBox(d, 2, 16, 2, 16, 0, 34, ox, oy, P.ochre, { topFill: P.sand.top });
      isoBox(d, 2, 7.2, 2, 7.2, 34, 41, ox, oy, P.ochre, { topFill: P.sand.top, innerStroke: false });
      isoBox(d, 10.8, 16, 2, 7.2, 34, 41, ox, oy, P.ochre, { topFill: P.sand.top, innerStroke: false });
      isoBox(d, 2, 7.2, 10.8, 16, 34, 41, ox, oy, P.ochre, { topFill: P.sand.top, innerStroke: false });
      isoBox(d, 10.8, 16, 10.8, 16, 34, 41, ox, oy, P.ochre, { topFill: P.sand.top, innerStroke: false });
    },
  },

  /** 16. Bespoke — Sanchi Temple 17 (public/sites/001.jpg): flat-roofed sanctuary + 4-pillar porch. */
  sanchi: {
    shadow: (ctx) => drawIsoShadow(ctx, -19, 22, -16.5, 16.5, -2, 20),
    draw: (d) => {
      const ox = -2;
      const oy = 20;
      // Two-stepped dressed sandstone platform
      isoBox(d, -19, 22.5, -16.5, 16.5, 0, 5.8, ox, oy, P.sand);
      isoBox(d, -17, 20.5, -14.8, 14.8, 5.8, 9.8, ox, oy, P.sand, { innerStroke: false });

      // Rear cubical flat-roofed sandstone garbhagriha (slightly higher than portico)
      isoBox(d, -16, 3.5, -13.5, 13.5, 9.8, 34, ox, oy, P.sand);
      // Deep shadowed sanctum doorway facing into the open portico
      rightFaceNiche(d, 3.5, -5.8, 5.8, 9.8, 28, ox, oy, P.void);
      // Sanctuary projecting flat roof cornice + rooftop stone water-spout
      isoBox(d, -17.5, 5, -15, 15, 34, 39.5, ox, oy, P.sand);
      isoBox(d, -14.5, -10.5, 15, 17.5, 36.2, 39, ox, oy, P.ochre, { innerStroke: false });

      // Deep shadowed portico recess so the four front sandstone pillars pop crisply
      if (!d.halo) {
        paintPoly(
          d,
          [
            iso(3.5, -13.5, 9.8, ox, oy),
            iso(19.5, -13.5, 9.8, ox, oy),
            iso(19.5, 13.5, 9.8, ox, oy),
            iso(3.5, 13.5, 9.8, ox, oy),
          ],
          P.voidMid,
        );
      }

      // Open colonnade pillars with broad carved square capitals in strict back-to-front order
      const drawPillar = (u: number, v: number) => {
        isoBox(d, u - 1.1, u + 1.1, v - 1.1, v + 1.1, 9.8, 27.8, ox, oy, P.ochre, {
          innerStroke: false,
        });
        isoBox(d, u - 1.75, u + 1.75, v - 1.75, v + 1.75, 27.8, 32, ox, oy, P.sand, {
          innerStroke: false,
        });
      };
      drawPillar(10.5, -12);
      drawPillar(18, -12);
      drawPillar(18, -4);
      drawPillar(10.5, 12);
      drawPillar(18, 4);
      drawPillar(18, 12);

      // Projecting flat sandstone portico entablature & roof slab
      isoBox(d, 3.5, 21.8, -15, 15, 32, 37.2, ox, oy, P.sand);
      // Iconic projecting roof water-spout beam on front-left cornice (001.jpg)
      isoBox(d, 10.5, 14.5, 15, 17.8, 34.2, 37, ox, oy, P.ochre, { innerStroke: false });
    },
  },

  /** 17. Bespoke — Bhitargaon Brick Temple (public/sites/004.jpg): stepped pyramidal terracotta shikhara. */
  bhitargaon: {
    shadow: (ctx) => drawIsoShadow(ctx, -19.5, 19.5, -19.5, 24.5, 0, 24),
    draw: (d) => {
      const ox = 0;
      const oy = 24;
      // Stepped burnt-brick platform
      isoBox(d, -19.5, 19.5, -19.5, 19.5, 0, 6, ox, oy, P.terra);
      // Broad brick sanctum body
      isoBox(d, -17, 17, -17, 17, 6, 21.5, ox, oy, P.terra);

      // Stepped pyramidal terracotta shikhara with distinctive flat truncated summit
      isoFrustum(d, -16.2, 16.2, -16.2, 16.2, -13.6, 13.6, -13.6, 13.6, 21.5, 32.5, ox, oy, P.terra);
      isoFrustum(d, -13.8, 13.8, -13.8, 13.8, -10.8, 10.8, -10.8, 10.8, 32.5, 43, ox, oy, P.terra);
      isoFrustum(d, -11, 11, -11, 11, -8, 8, -8, 8, 43, 52.5, ox, oy, P.terra);
      isoFrustum(d, -8.2, 8.2, -8.2, 8.2, -6, 6, -6, 6, 52.5, 59, ox, oy, P.terra);

      // Recessed chaitya-arch (kudu) decorative niches climbing the brick tiers
      if (!d.halo) {
        rightFaceNiche(d, 17, -5, 5, 10, 17.5, ox, oy, P.terra.deep);
        rightFaceNiche(d, 14.8, -4, 4, 24, 30, ox, oy, P.terra.deep);
        if (d.m.detail) {
          rightFaceNiche(d, 12.2, -3.2, 3.2, 35, 40.5, ox, oy, P.terra.deep);
        }
      }

      // Iconic projecting brick entrance vestibule in strict back-to-front depth order
      isoBox(d, -9.5, 9.5, 17, 23.5, 6, 25, ox, oy, P.terra);
      isoBox(d, -10.2, -4.4, 17.5, 25.5, 6, 27, ox, oy, P.terra);
      leftFacePortal(d, -4.4, 4.4, 23.5, 6, 19.5, ox, oy, { arched: true });
      frontLeftSteps(d, -4.4, 4.4, 23.5, 28, 0, 6, 2, ox, oy, P.terra);
      isoBox(d, 4.4, 10.2, 17.5, 25.5, 6, 27, ox, oy, P.terra);
    },
  },

  /** 18. Bespoke — Dashavatara Temple, Deogarh (public/sites/005.jpg): broad jagati + ruined cleft shikhara. */
  deogarh: {
    shadow: (ctx) => drawIsoShadow(ctx, -21.5, 21.5, -21.5, 21.5, 0, 21.5),
    draw: (d) => {
      const ox = 0;
      const oy = 21.5;
      // Prominent wide pale-sandstone ashlar jagati terrace (signature of 005.jpg)
      isoBox(d, -21.5, 21.5, -21.5, 21.5, 0, 12.5, ox, oy, P.sand);
      if (!d.halo && d.m.detail) {
        strokeLine(
          d.ctx,
          iso(-21.5, 21.5, 6.2, ox, oy),
          iso(21.5, 21.5, 6.2, ox, oy),
          P.sand.shade,
          d.m.fine * 0.8,
        );
        strokeLine(
          d.ctx,
          iso(21.5, 21.5, 6.2, ox, oy),
          iso(21.5, -21.5, 6.2, ox, oy),
          P.sand.deep,
          d.m.fine * 0.8,
        );
      }
      frontLeftSteps(d, -4.8, 4.8, 21.5, 26, 0, 10.5, 2, ox, oy, P.sand);

      // Weathered red-ochre sandstone sanctum with ornate doorway & sculpted side rathika niche
      isoBox(d, -11, 11, -11, 11, 12.5, 34, ox, oy, P.ochre);
      leftFacePortal(d, -4.4, 4.4, 11, 12.5, 28.5, ox, oy, { frame: P.sand.top });
      rightFaceNiche(d, 11, -4.8, 4.8, 17, 29, ox, oy, P.ochre.deep);

      // Overhanging cornice + lower weathered shikhara tier
      isoBox(d, -12.6, 12.6, -12.6, 12.6, 34, 38, ox, oy, P.ochre);
      isoFrustum(d, -10.5, 10.5, -10.5, 10.5, -9, 9, -9, 9, 38, 45.5, ox, oy, P.ochre);

      // Iconic weathered twin-peaked / notched cleft ruin summit (005.jpg)
      isoBox(d, -8.8, -1.6, -6.5, 6.5, 45.5, 53, ox, oy, P.ochre, { innerStroke: false });
      isoBox(d, -7.8, -2.6, -4, 3.5, 53, 56.8, ox, oy, P.ochre, { innerStroke: false });

      isoBox(d, 1.8, 8.8, -6.5, 5.5, 45.5, 52, ox, oy, P.ochre, { innerStroke: false });
      isoBox(d, 2.8, 7.6, -4.5, 2.5, 52, 55.2, ox, oy, P.ochre, { innerStroke: false });
    },
  },

  /** 19. Bespoke — Iron Pillar of Delhi, Mehrauli (public/sites/050.jpg): slender forged-iron shaft & ornate capital. */
  mehrauli: {
    shadow: (ctx) => drawGroundShadow(ctx, 2, 34.5, 19, 8.2),
    draw: (d) => {
      const cx = 0;
      const baseY = 34;
      // Low circular pale-sandstone curb pedestal
      isoCylinder(d, cx, baseY, 15.5, 15.5, 4.6, P.sand);

      // Tall slender tapering dark forged-iron shaft with crisp metallic gleam
      isoCylinder(d, cx, baseY - 4, 4.8, 3.4, 48.5, P.iron, {
        showTop: false,
        sheen: P.ironSheen,
      });

      // Signature multi-tiered ornate iron capital (bell -> corded ring -> bulbous amalaka -> square box)
      isoCylinder(d, cx, baseY - 52, 5.8, 4.4, 5.5, P.iron, {
        showTop: false,
        sheen: P.ironSheen,
      });
      isoCylinder(d, cx, baseY - 57.5, 4.2, 4.8, 2.6, P.iron, {
        showTop: false,
        sheen: P.ironSheen,
      });
      isoCylinder(d, cx, baseY - 60, 5.9, 5.4, 6.4, P.iron, {
        showTop: false,
        sheen: P.ironSheen,
      });
      if (!d.halo && d.m.detail) {
        strokeLine(d.ctx, [cx - 5.2, baseY - 63], [cx + 5.2, baseY - 63], P.ironSheen, d.m.fine * 0.75);
      }
      // Small crowning square forged-iron abacus block
      isoBox(d, -3.9, 3.9, -3.9, 3.9, 0, 4.4, cx, baseY - 66.5, P.iron, {
        innerStroke: false,
      });
    },
  },

  /** 20. Bespoke — Dhamekh Stupa, Sarnath (public/sites/055.jpg): two-tone cylindrical stone-and-brick tower stupa. */
  dhamekh: {
    shadow: (ctx) => drawGroundShadow(ctx, 1, 27, 31, 13.5),
    draw: (d) => {
      const { ctx, m, halo } = d;
      const cx = 0;
      const baseY = 26;

      // Wide lower buff-sandstone cylindrical drum (front wall spans y = 16.2..38.8 at center)
      isoCylinder(d, cx, baseY, 28.5, 28.2, 22.5, P.sand);

      // Carved arched projection panels & recessed Buddha niches positioned squarely on the sandstone drum
      if (!halo) {
        const niches: readonly [number, number, number][] = [
          [-16.2, 26.2, 4.4],
          [0, 29.2, 5.2],
          [16.2, 26.2, 4.4],
        ];
        for (const [nx, ny, nw] of niches) {
          ctx.beginPath();
          ctx.moveTo(nx - nw * 1.1, ny + 7.2);
          ctx.lineTo(nx - nw * 0.9, ny - 3.6);
          ctx.quadraticCurveTo(nx, ny - 9.8, nx + nw * 0.9, ny - 3.6);
          ctx.lineTo(nx + nw * 1.1, ny + 7.2);
          ctx.closePath();
          ctx.strokeStyle = P.inkSoft;
          ctx.lineWidth = m.fine * 0.85;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(nx - nw * 0.52, ny + 1.8);
          ctx.lineTo(nx - nw * 0.52, ny - 2.2);
          ctx.quadraticCurveTo(nx, ny - 6.0, nx + nw * 0.52, ny - 2.2);
          ctx.lineTo(nx + nw * 0.52, ny + 1.8);
          ctx.closePath();
          ctx.fillStyle = P.void;
          ctx.fill();
        }
      }

      // Inward-stepping terracotta shoulder curving into the tall brick tower
      isoCylinder(d, cx, baseY - 22, 26.8, 21.5, 7.2, P.terra, { showTop: false });

      // Seamless tall cylindrical terracotta-brick upper drum + gently rounded dome cap (055.jpg)
      const towerBaseY = baseY - 29;
      const rxB = 21.5;
      const rxT = 20.2;
      const ryB = rxB * 0.45;
      const shoulderY = towerBaseY - 28;
      const crownY = shoulderY - 11.5;

      const traceBrickTower = () => {
        ctx.beginPath();
        ctx.moveTo(cx - rxB, towerBaseY);
        ctx.lineTo(cx - rxT, shoulderY);
        ctx.bezierCurveTo(cx - rxT, shoulderY - 8.8, cx - rxT * 0.46, crownY, cx, crownY);
        ctx.bezierCurveTo(cx + rxT * 0.46, crownY, cx + rxT, shoulderY - 8.8, cx + rxT, shoulderY);
        ctx.lineTo(cx + rxB, towerBaseY);
        ctx.ellipse(cx, towerBaseY, rxB, ryB, 0, 0, Math.PI, false);
        ctx.closePath();
      };

      if (halo) {
        traceBrickTower();
        ctx.fillStyle = P.creamEdge;
        ctx.fill();
        ctx.strokeStyle = P.creamEdge;
        ctx.lineWidth = m.halo;
        ctx.stroke();
        return;
      }

      // Lit terracotta tower fill
      traceBrickTower();
      ctx.fillStyle = P.terra.lit;
      ctx.fill();

      // Right-side cylindrical & dome shadow
      ctx.beginPath();
      ctx.moveTo(cx + 1.5, crownY + 0.2);
      ctx.bezierCurveTo(cx + rxT * 0.5, crownY + 0.2, cx + rxT, shoulderY - 8.5, cx + rxT, shoulderY);
      ctx.lineTo(cx + rxB, towerBaseY);
      ctx.ellipse(cx, towerBaseY, rxB, ryB, 0, 0, Math.PI * 0.46, false);
      ctx.lineTo(cx + 3.2, shoulderY + 2);
      ctx.quadraticCurveTo(cx + 4.5, shoulderY - 5, cx + 1.5, crownY + 0.2);
      ctx.closePath();
      ctx.fillStyle = P.terra.shade;
      ctx.fill();

      // Sunlit upper-left brick highlight band + crown gleam
      ctx.beginPath();
      ctx.moveTo(cx - rxT * 0.62, shoulderY + 1);
      ctx.quadraticCurveTo(cx - rxT * 0.58, crownY + 3.5, cx - rxT * 0.14, crownY + 1.8);
      ctx.quadraticCurveTo(cx - rxT * 0.34, crownY + 5, cx - rxT * 0.34, shoulderY + 2);
      ctx.lineTo(cx - rxB * 0.34, towerBaseY + ryB * 0.88);
      ctx.lineTo(cx - rxB * 0.62, towerBaseY + ryB * 0.72);
      ctx.closePath();
      ctx.fillStyle = P.terra.top;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(cx - rxT * 0.7, shoulderY - 2);
      ctx.quadraticCurveTo(cx - rxT * 0.58, crownY + 2.5, cx - rxT * 0.16, crownY + 1.4);
      ctx.strokeStyle = P.highlightSoft;
      ctx.lineWidth = m.hi * 0.85;
      ctx.stroke();

      // Subtle vertical brick masonry rib lines (055.jpg)
      if (m.detail) {
        strokeLine(ctx, [cx - 8, towerBaseY + 7.5], [cx - 7.5, shoulderY + 1], P.terra.shade, m.fine * 0.65);
        strokeLine(ctx, [cx + 8.5, towerBaseY + 7.5], [cx + 8, shoulderY + 1], P.terra.deep, m.fine * 0.65);
      }

      // Crisp charcoal outline around the brick tower
      traceBrickTower();
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.ink;
      ctx.stroke();
    },
  },
};

export function drawMotif(
  ctx: CanvasRenderingContext2D,
  motif: MotifId,
  size: number,
): void {
  if (!Number.isFinite(size) || size <= 0) return;

  const scale = size / 100;
  const m: Metrics = {
    ink: clamp(1.05 / scale, 2.3, 4.6),
    fine: clamp(0.68 / scale, 1.5, 3.0),
    hi: clamp(0.85 / scale, 1.8, 3.4),
    halo: clamp(2.4 / scale, 5.2, 8.0),
    detail: size >= 19,
  };

  const spec = MOTIF_SPECS[motif] ?? MOTIF_SPECS.shrine;

  ctx.save();
  try {
    ctx.scale(scale, scale);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // 1. Soft grounded contact shadow beneath the monument footprint
    spec.shadow(ctx);

    // 2. Crisp creamy paper edge wrapping the exterior silhouette for map contrast
    spec.draw({ ctx, m, halo: true });

    // 3. Full multi-tone isometric illustration with highlights and charcoal depth
    spec.draw({ ctx, m, halo: false });
  } finally {
    ctx.restore();
  }
}
