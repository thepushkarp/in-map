import type { MotifId } from "./motifs";

/**
 * Artistic tiny isometric vector miniature illustrations for the 19 Gupta atlas motifs
 * (7 canonical filter-family motifs + 12 bespoke great-site landmarks).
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
  readonly haloColor?: string;
  readonly haloWidth?: number;
}

interface MotifSpec {
  readonly shadow: (ctx: CanvasRenderingContext2D) => void;
  readonly draw: (d: DrawCtx) => void;
}

// Isometric projection ratios (315-degree top-left illumination matching atlas hillshade).
const ISO_X = 0.866;
const ISO_Y = 0.45;

// Rich mineral architectural miniature palette (Chunar sandstone, kiln-fired terracotta,
// lime stucco, Deccan basalt, dressed limestone, forged iron, olive-sage turf).
const P = {
  creamEdge: "#FBF5E6",
  highlight: "#FFF9EA",
  highlightSoft: "rgba(255, 249, 234, 0.76)",

  shadowOuter: "rgba(38, 30, 23, 0.22)",
  shadowCore: "rgba(34, 26, 20, 0.34)",
  ink: "#261E19",
  inkSoft: "#4B3E34",
  void: "#1E1613",
  voidMid: "#392D25",

  // Warm pale honey Chunar sandstone
  sand: {
    top: "#F6E3BC",
    lit: "#E2BA7B",
    shade: "#A5753E",
    deep: "#734D25",
  } satisfies Tone,

  // Vibrant kiln-fired terracotta-red brick
  terra: {
    top: "#EC8B5E",
    lit: "#D15C33",
    shade: "#913218",
    deep: "#5E1E0E",
  } satisfies Tone,

  // Warm Vindhyan ochre sandstone
  ochre: {
    top: "#E8B173",
    lit: "#CA8649",
    shade: "#90562B",
    deep: "#62371A",
  } satisfies Tone,

  // Luminous lime-white / warm ivory stucco plaster
  stucco: {
    top: "#FAF3E4",
    lit: "#F0E5CE",
    shade: "#C4B395",
    deep: "#918065",
  } satisfies Tone,

  // Cool slate-grey / weathered Deccan basalt cliff rock
  basalt: {
    top: "#ABB3BA",
    lit: "#828C94",
    shade: "#535C65",
    deep: "#323940",
  } satisfies Tone,

  // Pale ivory-cream dressed limestone stele
  limestone: {
    top: "#F7F0E2",
    lit: "#ECE0C8",
    shade: "#BDA884",
    deep: "#8E7A58",
  } satisfies Tone,

  // Forged iron (Mehrauli pillar)
  iron: {
    top: "#868B92",
    lit: "#5E636B",
    shade: "#2C2F35",
    deep: "#1E2025",
  } satisfies Tone,

  // Rich olive-sage grassy tila hill
  turf: {
    top: "#A4B776",
    lit: "#869B5B",
    shade: "#5B6F38",
    deep: "#3E4D25",
  } satisfies Tone,

  // Gleaming gold finial & architectural accents
  gold: {
    top: "#FCE59A",
    lit: "#F1C864",
    shade: "#B8852C",
    deep: "#825B1B",
  } satisfies Tone,

  finialLit: "#F7D473",
  finialShade: "#B27F2A",
  sealRed: "#B83828",
  ironSheen: "#C7CBD0",
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function haloColorOf(d: DrawCtx): string {
  return d.haloColor ?? P.creamEdge;
}

function haloWidthOf(d: DrawCtx): number {
  return d.haloWidth ?? d.m.halo;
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
    const hc = haloColorOf(d);
    ctx.fillStyle = hc;
    ctx.fill();
    ctx.strokeStyle = hc;
    ctx.lineWidth = haloWidthOf(d);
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
    const hc = haloColorOf(d);
    tracePoly(ctx, silhouette);
    ctx.fillStyle = hc;
    ctx.fill();
    ctx.strokeStyle = hc;
    ctx.lineWidth = haloWidthOf(d);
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
    const hc = haloColorOf(d);
    traceBody();
    ctx.fillStyle = hc;
    ctx.fill();
    ctx.strokeStyle = hc;
    ctx.lineWidth = haloWidthOf(d);
    ctx.stroke();
    return;
  }

  // Base lit cylinder body
  traceBody();
  ctx.fillStyle = tone.lit;
  ctx.fill();

  // Right-side cylindrical shade band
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
    const hc = haloColorOf(d);
    traceDome();
    ctx.fillStyle = hc;
    ctx.fill();
    ctx.strokeStyle = hc;
    ctx.lineWidth = haloWidthOf(d);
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
    const pad = 1.9;
    const fPts: Pt[] = [
      iso(u0 - pad, v, z0, ox, oy),
      iso(u1 + pad, v, z0, ox, oy),
      iso(u1 + pad, v, z1 + pad * 1.15, ox, oy),
      iso(u0 - pad, v, z1 + pad * 1.15, ox, oy),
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
    const apex = iso(midU, v, z1 + (z1 - z0) * 0.18, ox, oy);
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

/** Small square harmika + exaggerated triple golden umbrella chattravali spire atop a stupa dome. */
function stupaFinial(d: DrawCtx, cx: number, domeTopY: number, scale = 1): void {
  const { ctx, m, halo } = d;
  const hw = 6.2 * scale;
  const hh = 6.2 * scale;
  const oy = domeTopY + 3.0 * scale;

  isoBox(d, -hw, hw, -hw, hw, 0, hh, cx, oy, P.gold);

  const mastBot = oy - hh - 0.5 * scale;
  const mastTop = mastBot - 15.8 * scale;

  if (halo) {
    const hc = haloColorOf(d);
    const hwStroke = haloWidthOf(d);
    strokeLine(ctx, [cx, mastBot], [cx, mastTop], hc, hwStroke + 2.4 * scale);
    for (let i = 0; i < 3; i += 1) {
      const uy = mastBot - (4.6 + i * 4.4) * scale;
      const ur = (7.8 - i * 1.85) * scale;
      ctx.beginPath();
      ctx.ellipse(cx, uy, ur, ur * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = hc;
      ctx.fill();
      ctx.strokeStyle = hc;
      ctx.lineWidth = hwStroke;
      ctx.stroke();
    }
    return;
  }

  strokeLine(ctx, [cx, mastBot], [cx, mastTop], P.ink, Math.max(m.ink * 0.95, 2.4 * scale));

  for (let i = 0; i < 3; i += 1) {
    const uy = mastBot - (4.6 + i * 4.4) * scale;
    const ur = (7.8 - i * 1.85) * scale;
    ctx.beginPath();
    ctx.ellipse(cx, uy, ur, ur * 0.38, 0, 0, Math.PI * 2);
    ctx.fillStyle = i === 2 ? P.gold.top : P.finialLit;
    ctx.fill();
    ctx.strokeStyle = P.ink;
    ctx.lineWidth = m.fine * 0.92;
    ctx.stroke();
  }
}

/** Small golden lotus/kalasha finial orb for pillars and shikhara crests. */
function goldFinial(d: DrawCtx, cx: number, baseY: number, scale = 1): void {
  const { ctx, m, halo } = d;
  const r = 4.6 * scale;
  const tipY = baseY - 12.5 * scale;

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(cx, tipY);
    ctx.bezierCurveTo(cx + r * 0.9, baseY - 7 * scale, cx + r * 1.15, baseY - 2.5 * scale, cx + r * 0.65, baseY);
    ctx.lineTo(cx - r * 0.65, baseY);
    ctx.bezierCurveTo(cx - r * 1.15, baseY - 2.5 * scale, cx - r * 0.9, baseY - 7 * scale, cx, tipY);
    ctx.closePath();
  };

  if (halo) {
    const hc = haloColorOf(d);
    trace();
    ctx.fillStyle = hc;
    ctx.fill();
    ctx.strokeStyle = hc;
    ctx.lineWidth = haloWidthOf(d);
    ctx.stroke();
    return;
  }

  trace();
  ctx.fillStyle = P.finialLit;
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = m.ink * 0.88;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx - r * 0.25, baseY - 4.8 * scale, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = P.highlight;
  ctx.fill();
}

// ---------------------------------------------------------------------------
// 19 Motif Renderers (7 exaggerated reusable families + 12 bespoke great sites)
// ---------------------------------------------------------------------------

const MOTIF_SPECS: Readonly<Record<MotifId, MotifSpec>> = {
  /** 1. Classical flat-roofed Gupta honey Chunar sandstone garbhagriha shrine. */
  shrine: {
    shadow: (ctx) => drawIsoShadow(ctx, -21, 21, -21, 21, 0, 23),
    draw: (d) => {
      const ox = 0;
      const oy = 23;
      // Taller two-tier stepped sandstone plinth
      isoBox(d, -21, 21, -21, 21, 0, 5.5, ox, oy, P.sand);
      isoBox(d, -17.5, 17.5, -17.5, 17.5, 5.5, 10.5, ox, oy, P.sand, { innerStroke: false });

      // Crisp pale honey sandstone garbhagriha cella
      isoBox(d, -14.5, 14.5, -14.5, 14.5, 10.5, 34, ox, oy, P.sand);

      // Bold wide projecting flat overhanging eaves slab
      isoBox(d, -21.2, 21.2, -21.2, 21.2, 34, 40.5, ox, oy, P.sand);
      // Subtle stepped roof cap with golden sandstone ridge crest
      isoBox(d, -13, 13, -13, 13, 40.5, 44.8, ox, oy, P.gold, { innerStroke: false });

      // Vivid oversized dark sanctuary portal with bright carved frame & entry steps
      leftFacePortal(d, -6.2, 6.2, 14.5, 10.5, 29.5, ox, oy, { frame: P.stucco.top });
      frontLeftSteps(d, -6.4, 6.4, 14.5, 24, 0, 10.2, 3, ox, oy, P.sand);

      // Carved side relief niche + subtle eaves band
      rightFaceNiche(d, 14.5, -5.2, 5.2, 16, 29, ox, oy, P.sand.deep);
      if (!d.halo && d.m.detail) {
        strokeLine(
          d.ctx,
          iso(-14.5, 14.5, 31, ox, oy),
          iso(14.5, 14.5, 31, ox, oy),
          P.sand.shade,
          d.m.fine * 0.85,
        );
      }
    },
  },

  /** 2. Vibrant kiln-fired terracotta-red vihara monastery with sunlit cream court & tall gatehouse. */
  monastery: {
    shadow: (ctx) => drawIsoShadow(ctx, -23, 23, -23, 25, 0, 13),
    draw: (d) => {
      const ox = 0;
      const oy = 13;
      // Outer plinth
      isoBox(d, -23, 23, -23, 23, 0, 3.8, ox, oy, P.sand, { innerStroke: false });

      // Bright sunlit cream-ivory courtyard interior for high contrast against terracotta walls
      if (!d.halo) {
        const court: Pt[] = [
          iso(-14.5, -14.5, 3.8, ox, oy),
          iso(14.5, -14.5, 3.8, ox, oy),
          iso(14.5, 14.5, 3.8, ox, oy),
          iso(-14.5, 14.5, 3.8, ox, oy),
        ];
        paintPoly(d, court, P.stucco.top);
        // Crisply cast shadow from rear cloister wing across courtyard corner
        const cShadow: Pt[] = [
          iso(-14.5, -14.5, 3.8, ox, oy),
          iso(14.5, -14.5, 3.8, ox, oy),
          iso(14.5, -7.5, 3.8, ox, oy),
          iso(-6.5, -7.5, 3.8, ox, oy),
          iso(-6.5, 14.5, 3.8, ox, oy),
          iso(-14.5, 14.5, 3.8, ox, oy),
        ];
        paintPoly(d, cShadow, P.stucco.shade);
      }

      // Back-right terracotta cloister wing & monastic cell doors
      isoBox(d, -22, 22, -22, -14.5, 3.8, 16.5, ox, oy, P.terra, { topFill: P.terra.top });
      for (const u of [-9, 0, 9]) {
        leftFacePortal(d, u - 2.3, u + 2.3, -14.5, 3.8, 11.5, ox, oy, { fill: P.void });
      }

      // Back-left terracotta cloister wing & monastic cell doors
      isoBox(d, -22, -14.5, -14.5, 22, 3.8, 16.5, ox, oy, P.terra, { topFill: P.terra.top });
      for (const v of [-7, 2, 10]) {
        rightFaceNiche(d, -14.5, v - 2.2, v + 2.2, 3.8, 11.5, ox, oy, P.void);
      }

      // Front-right enclosing terracotta wing
      isoBox(d, 14.5, 22, -14.5, 14.5, 3.8, 16.5, ox, oy, P.terra, { topFill: P.terra.top });

      // Front-left wing + unmistakable tall projecting arched gatehouse pavilion
      isoBox(d, -14.5, 22, 14.5, 22, 3.8, 16.5, ox, oy, P.terra, { topFill: P.terra.top });
      isoBox(d, -7.2, 7.2, 13.5, 25.5, 3.8, 26.5, ox, oy, P.terra, { topFill: P.sand.top });
      isoBox(d, -8.8, 8.8, 12.2, 26.8, 26.5, 30.2, ox, oy, P.sand, { topFill: P.stucco.top, innerStroke: false });
      leftFacePortal(d, -3.8, 3.8, 25.5, 3.8, 19.5, ox, oy, { arched: true });
    },
  },

  /** 3. Luminous lime-white stuccoed stupa dome over terracotta drum with tall golden chattravali spire. */
  stupa: {
    shadow: (ctx) => drawGroundShadow(ctx, 0, 26, 33, 14.5),
    draw: (d) => {
      const cx = 0;
      const baseY = 24.5;
      isoCylinder(d, cx, baseY, 31.5, 31.5, 9.2, P.terra);
      isoDome(d, cx, baseY - 8.2, 27.5, 30.5, P.stucco);
      stupaFinial(d, cx, baseY - 38.5, 1.25);
    },
  },

  /** 4. Cool slate-grey basalt Deccan cliff escarpment with oversized ochre-framed horseshoe chaitya arch. */
  cave: {
    shadow: (ctx) => drawGroundShadow(ctx, 1, 29, 37, 12, -0.06),
    draw: (d) => {
      const { ctx, m, halo } = d;
      const cliffOutline: Pt[] = [
        [-36, 25],
        [-33, -18],
        [-15, -36],
        [7, -39],
        [29, -24],
        [37, 19],
        [12, 33],
      ];
      const cliffLeft: Pt[] = [
        [-36, 25],
        [-33, -18],
        [-15, -36],
        [10, -29],
        [12, 33],
      ];
      const cliffTop: Pt[] = [
        [-33, -18],
        [-15, -36],
        [7, -39],
        [29, -24],
        [10, -29],
      ];
      const cliffRight: Pt[] = [
        [10, -29],
        [29, -24],
        [37, 19],
        [12, 33],
      ];

      if (halo) {
        paintPoly(d, cliffOutline, haloColorOf(d));
        return;
      }

      paintPoly(d, cliffTop, P.basalt.top);
      paintPoly(d, cliffLeft, P.basalt.lit);
      paintPoly(d, cliffRight, P.basalt.shade);

      // Fractured basalt strata lines on shaded flank
      if (m.detail) {
        strokeLine(ctx, [15, -14], [31, -8], P.basalt.deep, m.fine * 0.9);
        strokeLine(ctx, [14, 4], [34, 8], P.basalt.deep, m.fine * 0.9);
      }

      // Carved warm ochre cornice brow above the cave mouth
      const brow: Pt[] = [
        [-29, -15],
        [8, -8.5],
        [8, -14.5],
        [-29, -21],
      ];
      paintPoly(d, brow, P.ochre.top, P.inkSoft, m.fine * 0.85);

      // Sunlit highlight along upper-left cliff ridge
      strokeLine(ctx, [-33, -18], [-15, -36], P.highlightSoft, m.hi * 0.95);
      strokeLine(ctx, [-15, -36], [7, -39], P.highlightSoft, m.hi * 0.85);

      // Oversized warm-ochre carved horseshoe chaitya-arch frame
      const cx = -10.5;
      ctx.beginPath();
      ctx.moveTo(cx - 14.5, 27.2);
      ctx.lineTo(cx - 12.8, 13.5);
      ctx.bezierCurveTo(cx - 19.5, 2.5, cx - 17, -14.5, cx, -19.5);
      ctx.bezierCurveTo(cx + 17, -14.5, cx + 19.5, 2.5, cx + 12.8, 13.5);
      ctx.lineTo(cx + 14.5, 31.6);
      ctx.closePath();
      ctx.fillStyle = P.ochre.lit;
      ctx.fill();
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.fine * 1.05;
      ctx.stroke();

      // Dramatic oversized pitch-black horseshoe chaitya interior portal
      ctx.beginPath();
      ctx.moveTo(cx - 10.2, 27.9);
      ctx.lineTo(cx - 8.6, 15.2);
      ctx.bezierCurveTo(cx - 14.5, 5.2, cx - 12.4, -9.8, cx, -14.2);
      ctx.bezierCurveTo(cx + 12.4, -9.8, cx + 14.5, 5.2, cx + 8.6, 15.2);
      ctx.lineTo(cx + 10.2, 31.0);
      ctx.closePath();
      ctx.fillStyle = P.void;
      ctx.fill();
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.fine * 0.95;
      ctx.stroke();

      // Sunlit inner arch highlight rim
      ctx.beginPath();
      ctx.moveTo(cx - 13.2, 3);
      ctx.quadraticCurveTo(cx - 13.5, -12, cx - 1, -17.2);
      ctx.strokeStyle = P.highlightSoft;
      ctx.lineWidth = m.hi * 0.9;
      ctx.stroke();

      // Outer basalt cliff ink contour
      tracePoly(ctx, cliffOutline);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.ink;
      ctx.stroke();
    },
  },

  /** 5. Tall pale ivory-cream dressed limestone arched prashasti stele with dark grooves & vermilion seal. */
  slab: {
    shadow: (ctx) => drawIsoShadow(ctx, -17.5, 17.5, -9, 9, 0, 29),
    draw: (d) => {
      const ox = 0;
      const oy = 29;
      // Stepped stone pedestal base
      isoBox(d, -17, 17, -9, 9, 0, 7.5, ox, oy, P.sand);

      // Tall upright pale ivory-cream dressed limestone stele
      isoBox(d, -13, 13, -4.2, 4.2, 7.5, 52.5, ox, oy, P.limestone);

      // Boldly arched / tapered prashasti crown
      isoFrustum(d, -13, 13, -4.2, 4.2, -7.2, 7.2, -3.5, 3.5, 52.5, 61.5, ox, oy, P.limestone);

      if (!d.halo) {
        // Recessed ivory epigraphic panel on sunlit left-front face (v = 4.2)
        const frame: Pt[] = [
          iso(-10.4, 4.2, 12.5, ox, oy),
          iso(10.4, 4.2, 12.5, ox, oy),
          iso(10.4, 4.2, 48.5, ox, oy),
          iso(-10.4, 4.2, 48.5, ox, oy),
        ];
        paintPoly(d, frame, P.limestone.top, P.limestone.shade, d.m.fine * 0.9);

        // Vermilion & gold royal seal crest medallion near the arched top
        const sealCenter = iso(0, 4.2, 53.5, ox, oy);
        d.ctx.beginPath();
        d.ctx.arc(sealCenter[0], sealCenter[1], 4.2, 0, Math.PI * 2);
        d.ctx.fillStyle = P.sealRed;
        d.ctx.fill();
        d.ctx.strokeStyle = P.finialLit;
        d.ctx.lineWidth = d.m.fine * 0.95;
        d.ctx.stroke();

        // Bold high-contrast dark incised epigraphic grooves
        const lines: readonly [number, number][] = [
          [43, 8.2],
          [35.5, 8.2],
          [28, 8.2],
          [20.5, 5.6],
        ];
        for (const [z, uEnd] of lines) {
          strokeLine(
            d.ctx,
            iso(-8.0, 4.2, z, ox, oy),
            iso(uEnd, 4.2, z, ox, oy),
            P.ink,
            d.m.fine * 1.25,
          );
          if (d.m.detail) {
            strokeLine(
              d.ctx,
              iso(-8.0, 4.2, z - 1.35, ox, oy),
              iso(uEnd, 4.2, z - 1.35, ox, oy),
              P.highlightSoft,
              d.m.fine * 0.6,
            );
          }
        }
      }
    },
  },

  /** 6. Ultra-slender tall buff sandstone stambha pillar with exaggerated flared bell capital & gold finial. */
  pillar: {
    shadow: (ctx) => drawIsoShadow(ctx, -14.5, 14.5, -14.5, 14.5, 0, 32, 5, 2.8),
    draw: (d) => {
      const ox = 0;
      const oy = 32;
      // Stepped square sandstone pedestal
      isoBox(d, -14.5, 14.5, -14.5, 14.5, 0, 5.2, ox, oy, P.sand);
      isoBox(d, -9.8, 9.8, -9.8, 9.8, 5.2, 10.5, ox, oy, P.ochre);

      // Ultra-slender tall tapering buff sandstone shaft
      const shaftBaseY = oy - 9.5;
      isoCylinder(d, ox, shaftBaseY, 4.8, 3.8, 42, P.sand, { showTop: false });

      // Exaggerated wide flared inverted-lotus bell capital
      isoCylinder(d, ox, shaftBaseY - 41.5, 4.2, 11.4, 9.5, P.ochre, { showTop: false });

      // Broad square sandstone abacus slab crowning the flared capital
      isoBox(d, -11.4, 11.4, -11.4, 11.4, 0, 4.6, ox, shaftBaseY - 51.5, P.sand);

      // Gleaming gold royal crest finial atop the abacus
      goldFinial(d, ox, shaftBaseY - 56.2, 1.15);
    },
  },

  /** 7. Rich olive-sage grassy tila mound with stark bright terracotta-red excavated brick cutaway. */
  mound: {
    shadow: (ctx) => drawGroundShadow(ctx, 1, 22.5, 40, 14),
    draw: (d) => {
      const { ctx, m, halo } = d;
      const traceMound = () => {
        ctx.beginPath();
        ctx.moveTo(-40, 19);
        ctx.bezierCurveTo(-36, -1, -22, -23, -2, -24);
        ctx.bezierCurveTo(18, -25, 35, -3, 40, 19);
        ctx.ellipse(0, 19, 40, 14, 0, 0, Math.PI, false);
        ctx.closePath();
      };

      if (halo) {
        const hc = haloColorOf(d);
        traceMound();
        ctx.fillStyle = hc;
        ctx.fill();
        ctx.strokeStyle = hc;
        ctx.lineWidth = haloWidthOf(d);
        ctx.stroke();
        isoBox(d, -13, 6, 3, 17.5, 0, 14, -7, 19.5, P.terra);
        return;
      }

      // Rich olive-sage grassy hillock mass
      traceMound();
      ctx.fillStyle = P.turf.lit;
      ctx.fill();

      // Shaded right grassy slope
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.bezierCurveTo(19, -24, 35, -3, 40, 19);
      ctx.ellipse(0, 19, 40, 14, 0, 0, Math.PI * 0.44, false);
      ctx.bezierCurveTo(12, 17, 12, -10, 0, -24);
      ctx.closePath();
      ctx.fillStyle = P.turf.shade;
      ctx.fill();

      // Sunlit upper-left olive crest cap
      ctx.beginPath();
      ctx.moveTo(-28, 4);
      ctx.bezierCurveTo(-24, -14, -13, -23, -1, -23);
      ctx.bezierCurveTo(-9, -13, -13, -1, -17, 8);
      ctx.closePath();
      ctx.fillStyle = P.turf.top;
      ctx.fill();

      // Subtle earth contour strata line
      if (m.detail) {
        ctx.beginPath();
        ctx.moveTo(-32, 10);
        ctx.quadraticCurveTo(2, 21, 33, 11);
        ctx.strokeStyle = P.turf.deep;
        ctx.lineWidth = m.fine * 0.85;
        ctx.stroke();
      }

      // Highlight along sunlit upper-left grassy ridge
      ctx.beginPath();
      ctx.moveTo(-33, 5);
      ctx.quadraticCurveTo(-21, -20, -2, -22.5);
      ctx.strokeStyle = P.highlightSoft;
      ctx.lineWidth = m.hi * 0.9;
      ctx.stroke();

      // Outer mound ink contour
      traceMound();
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.ink;
      ctx.stroke();

      // Stark bright terracotta-red excavated brick ruin cutaway peeking prominently out of the mound
      isoBox(d, -13, 6, 3, 17.5, 0, 14, -7, 19.5, P.terra);
      if (m.detail) {
        strokeLine(ctx, iso(-13, 17.5, 7, -7, 19.5), iso(6, 17.5, 7, -7, 19.5), P.terra.deep, m.fine * 0.85);
        strokeLine(ctx, iso(6, 17.5, 7, -7, 19.5), iso(6, 3, 7, -7, 19.5), P.terra.deep, m.fine * 0.85);
      }
    },
  },

  /** 8. Bespoke — Sanchi Temple 17 (001): flat-roofed sanctuary + 4-pillar porch. */
  sanchi: {
    shadow: (ctx) => drawIsoShadow(ctx, -19, 22, -16.5, 16.5, -2, 20),
    draw: (d) => {
      const ox = -2;
      const oy = 20;
      isoBox(d, -19, 22.5, -16.5, 16.5, 0, 5.8, ox, oy, P.sand);
      isoBox(d, -17, 20.5, -14.8, 14.8, 5.8, 9.8, ox, oy, P.sand, { innerStroke: false });

      isoBox(d, -16, 3.5, -13.5, 13.5, 9.8, 34, ox, oy, P.sand);
      rightFaceNiche(d, 3.5, -5.8, 5.8, 9.8, 28, ox, oy, P.void);
      isoBox(d, -17.5, 5, -15, 15, 34, 39.5, ox, oy, P.sand);
      isoBox(d, -14.5, -10.5, 15, 17.5, 36.2, 39, ox, oy, P.ochre, { innerStroke: false });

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

      isoBox(d, 3.5, 21.8, -15, 15, 32, 37.2, ox, oy, P.sand);
      isoBox(d, 10.5, 14.5, 15, 17.8, 34.2, 37, ox, oy, P.ochre, { innerStroke: false });
    },
  },

  /** 9. Bespoke — Udayagiri Caves (002): ochre sandstone escarpment, deep Varaha recess & pillared portals. */
  udayagiri: {
    shadow: (ctx) => drawIsoShadow(ctx, -28, 28, -12, 16, 0, 17),
    draw: (d) => {
      const { ctx, m, halo } = d;
      const ox = 0;
      const oy = 17;

      // Wide stratified ochre Vindhyan sandstone ridge escarpment
      isoBox(d, -27, 27, -11, 8, 0, 32, ox, oy, P.ochre);
      // Overhanging stratified cliff brow slab
      isoBox(d, -29, 29, -12, 11, 32, 37.5, ox, oy, P.sand);
      isoBox(d, -23, 21, -10, 6, 37.5, 42.5, ox, oy, P.ochre, { innerStroke: false });

      // Quarried bedrock forecourt step
      frontLeftSteps(d, -10, 10, 8, 16.5, 0, 7, 2, ox, oy, P.sand);

      if (halo) return;

      // Stratified horizontal rock ledge seams on right shaded cliff end
      if (m.detail) {
        strokeLine(ctx, iso(27, -11, 14, ox, oy), iso(27, 8, 14, ox, oy), P.ochre.deep, m.fine * 0.85);
        strokeLine(ctx, iso(27, -11, 23, ox, oy), iso(27, 8, 23, ox, oy), P.ochre.deep, m.fine * 0.85);
      }

      // Centerpiece: Deep shadowed Cave 5 Varaha relief recess on left-front cliff face (v = 8)
      leftFacePortal(d, -8.5, 8.5, 8, 5, 29.5, ox, oy, { fill: P.void, frame: P.sand.top });

      // Bold golden-ochre sculpted Varaha boar relief silhouette standing inside Cave 5!
      const vFootL = iso(-4.5, 8, 6.5, ox, oy);
      const vFootR = iso(4.2, 8, 6.5, ox, oy);
      const vHip = iso(0.2, 8, 14.5, ox, oy);
      const vShoulderL = iso(-5.2, 8, 22.5, ox, oy);
      const vShoulderR = iso(4.8, 8, 21.5, ox, oy);
      const vSnout = iso(-5.6, 8, 26.8, ox, oy);
      const vHeadTop = iso(-0.8, 8, 27.6, ox, oy);
      paintPoly(
        d,
        [vFootL, vHip, vFootR, vShoulderR, vHeadTop, vSnout, vShoulderL],
        P.finialLit,
        P.ochre.deep,
        m.fine * 0.65,
      );

      // Left flanking Cave 6 doorway
      leftFacePortal(d, -23.5, -14.5, 8, 5, 23, ox, oy, { fill: P.void, frame: P.sand.lit });

      // Right flanking Cave 1 colonnaded pillared portico opening
      leftFacePortal(d, 13.5, 24.2, 8, 5, 24, ox, oy, { fill: P.void, frame: P.sand.top });
      for (const pu of [16.8, 21.0]) {
        strokeLine(ctx, iso(pu, 8.2, 5, ox, oy), iso(pu, 8.2, 24, ox, oy), P.sand.top, m.fine * 1.35);
      }
    },
  },

  /** 10. Bespoke — Nachna Parvati Temple (003): two-storey flat-roofed golden sandstone shrine with jali windows. */
  nachna: {
    shadow: (ctx) => drawIsoShadow(ctx, -23, 23, -23, 23, 0, 22),
    draw: (d) => {
      const ox = 0;
      const oy = 22;
      // Broad moulded sandstone plinth (adhishthana) + front steps
      isoBox(d, -23, 23, -23, 23, 0, 7.5, ox, oy, P.sand);
      frontLeftSteps(d, -7.2, 7.2, 23, 30.5, 0, 7.2, 3, ox, oy, P.sand);

      // Wide square enclosed lower flat-roofed hall
      isoBox(d, -17.5, 17.5, -17.5, 17.5, 7.5, 29, ox, oy, P.sand);
      // Carved T-lintel front sanctuary doorway
      leftFacePortal(d, -5.2, 5.2, 17.5, 7.5, 23.5, ox, oy, { frame: P.ochre.top });

      // Signature dark pierced stone jali lattice window on the right-front wall
      rightFaceNiche(d, 17.5, -6.2, 6.2, 13.5, 24.5, ox, oy, P.void);
      if (!d.halo && d.m.detail) {
        // Fine sandstone jali lattice grid bars inside the dark window
        for (const v of [-2.2, 2.2]) {
          strokeLine(d.ctx, iso(17.5, v, 13.8, ox, oy), iso(17.5, v, 24.2, ox, oy), P.sand.lit, d.m.fine * 0.65);
        }
        for (const z of [17.2, 21.0]) {
          strokeLine(d.ctx, iso(17.5, -5.8, z, ox, oy), iso(17.5, 5.8, z, ox, oy), P.sand.lit, d.m.fine * 0.65);
        }
      }

      // Bold overhanging flat lower roof slab + protruding stone waterspout
      isoBox(d, -20.5, 20.5, -20.5, 20.5, 29, 34, ox, oy, P.sand);
      isoBox(d, 20.5, 23.8, -2, 2, 30.2, 33, ox, oy, P.ochre, { innerStroke: false });

      // Distinctive recessed square upper flat-roofed sanctuary pavilion (upari-garbha)
      isoBox(d, -11.5, 11.5, -11.5, 11.5, 34, 49.5, ox, oy, P.ochre);
      leftFacePortal(d, -3.6, 3.6, 11.5, 34, 45.5, ox, oy, { fill: P.void, frame: P.sand.top });
      rightFaceNiche(d, 11.5, -3.5, 3.5, 37.5, 45.5, ox, oy, P.void);
      // Upper flat pavilion roof slab
      isoBox(d, -13.8, 13.8, -13.8, 13.8, 49.5, 54.2, ox, oy, P.sand);
    },
  },

  /** 11. Bespoke — Bhitargaon Brick Temple (004): stepped pyramidal terracotta shikhara. */
  bhitargaon: {
    shadow: (ctx) => drawIsoShadow(ctx, -19.5, 19.5, -19.5, 24.5, 0, 24),
    draw: (d) => {
      const ox = 0;
      const oy = 24;
      isoBox(d, -19.5, 19.5, -19.5, 19.5, 0, 6, ox, oy, P.terra);
      isoBox(d, -17, 17, -17, 17, 6, 21.5, ox, oy, P.terra);

      isoFrustum(d, -16.2, 16.2, -16.2, 16.2, -13.6, 13.6, -13.6, 13.6, 21.5, 32.5, ox, oy, P.terra);
      isoFrustum(d, -13.8, 13.8, -13.8, 13.8, -10.8, 10.8, -10.8, 10.8, 32.5, 43, ox, oy, P.terra);
      isoFrustum(d, -11, 11, -11, 11, -8, 8, -8, 8, 43, 52.5, ox, oy, P.terra);
      isoFrustum(d, -8.2, 8.2, -8.2, 8.2, -6, 6, -6, 6, 52.5, 59, ox, oy, P.terra);

      if (!d.halo) {
        rightFaceNiche(d, 17, -5, 5, 10, 17.5, ox, oy, P.terra.deep);
        rightFaceNiche(d, 14.8, -4, 4, 24, 30, ox, oy, P.terra.deep);
        if (d.m.detail) {
          rightFaceNiche(d, 12.2, -3.2, 3.2, 35, 40.5, ox, oy, P.terra.deep);
        }
      }

      isoBox(d, -9.5, 9.5, 17, 23.5, 6, 25, ox, oy, P.terra);
      isoBox(d, -10.2, -4.4, 17.5, 25.5, 6, 27, ox, oy, P.terra);
      leftFacePortal(d, -4.4, 4.4, 23.5, 6, 19.5, ox, oy, { arched: true });
      frontLeftSteps(d, -4.4, 4.4, 23.5, 28, 0, 6, 2, ox, oy, P.terra);
      isoBox(d, 4.4, 10.2, 17.5, 25.5, 6, 27, ox, oy, P.terra);
    },
  },

  /** 12. Bespoke — Dashavatara Temple, Deogarh (005): broad jagati + ruined cleft shikhara. */
  deogarh: {
    shadow: (ctx) => drawIsoShadow(ctx, -21.5, 21.5, -21.5, 21.5, 0, 21.5),
    draw: (d) => {
      const ox = 0;
      const oy = 21.5;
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

      isoBox(d, -11, 11, -11, 11, 12.5, 34, ox, oy, P.ochre);
      leftFacePortal(d, -4.4, 4.4, 11, 12.5, 28.5, ox, oy, { frame: P.sand.top });
      rightFaceNiche(d, 11, -4.8, 4.8, 17, 29, ox, oy, P.ochre.deep);

      isoBox(d, -12.6, 12.6, -12.6, 12.6, 34, 38, ox, oy, P.ochre);
      isoFrustum(d, -10.5, 10.5, -10.5, 10.5, -9, 9, -9, 9, 38, 45.5, ox, oy, P.ochre);

      isoBox(d, -8.8, -1.6, -6.5, 6.5, 45.5, 53, ox, oy, P.ochre, { innerStroke: false });
      isoBox(d, -7.8, -2.6, -4, 3.5, 53, 56.8, ox, oy, P.ochre, { innerStroke: false });

      isoBox(d, 1.8, 8.8, -6.5, 5.5, 45.5, 52, ox, oy, P.ochre, { innerStroke: false });
      isoBox(d, 2.8, 7.6, -4.5, 2.5, 52, 55.2, ox, oy, P.ochre, { innerStroke: false });
    },
  },

  /** 13. Bespoke — Nalanda Temple 3 (015): 3-tier red-brick terraced temple, grand stairs & 4 pale-stucco corner stupas. */
  nalanda: {
    shadow: (ctx) => drawIsoShadow(ctx, -24, 24, -24, 27, 0, 19),
    draw: (d) => {
      const ox = 0;
      const oy = 19;

      const drawCornerStupa = (u: number, v: number) => {
        isoBox(d, u - 5.2, u + 5.2, v - 5.2, v + 5.2, 0, 16.5, ox, oy, P.terra, {
          topFill: P.stucco.top,
          innerStroke: false,
        });
        const [sx, sy] = iso(u, v, 16.8, ox, oy);
        isoDome(d, sx, sy, 6.6, 8.2, P.stucco);
      };

      // Rear-most corner stupa (back-to-front painter's order)
      drawCornerStupa(-19, -19);

      // Tier 1 red-brick terrace with pale stucco trim
      isoBox(d, -22, 22, -22, 22, 0, 11.5, ox, oy, P.terra, { topFill: P.stucco.lit });

      // Side-rear corner stupas
      drawCornerStupa(19, -19);
      drawCornerStupa(-19, 19);

      // Tier 2 & Tier 3 stepped red-brick terraces
      isoBox(d, -16.5, 16.5, -16.5, 16.5, 11.5, 21.5, ox, oy, P.terra, { topFill: P.stucco.lit });
      isoBox(d, -11.5, 11.5, -11.5, 11.5, 21.5, 30.5, ox, oy, P.terra, { topFill: P.stucco.top });

      // Summit sanctuary brick shrine
      isoBox(d, -7.2, 7.2, -7.2, 7.2, 30.5, 42.5, ox, oy, P.terra, { topFill: P.sand.top });
      leftFacePortal(d, -2.6, 2.6, 7.2, 30.5, 39.5, ox, oy, { fill: P.void });

      // Grand projecting axial stairway climbing all 3 tiers on front-left (+v)
      frontLeftSteps(d, -4.6, 4.6, 11.5, 17, 21.5, 30.5, 2, ox, oy, P.stucco);
      frontLeftSteps(d, -5.2, 5.2, 16.5, 22.5, 11.5, 21.5, 2, ox, oy, P.stucco);
      frontLeftSteps(d, -5.8, 5.8, 22, 29, 0, 11.5, 3, ox, oy, P.stucco);

      // Front-most corner stupa
      drawCornerStupa(19, 19);
    },
  },

  /** 14. Bespoke — Bodh Gaya Mahabodhi Temple (016): soaring terracotta-and-ivory shikhara + 4 corner spires & gold kalasha. */
  mahabodhi: {
    shadow: (ctx) => drawIsoShadow(ctx, -20, 20, -20, 25, 0, 27),
    draw: (d) => {
      const ox = 0;
      const oy = 27;

      const drawCornerSpire = (u: number, v: number) => {
        isoFrustum(d, u - 4.4, u + 4.4, v - 4.4, v + 4.4, u - 1.5, u + 1.5, v - 1.5, v + 1.5, 19.5, 37.5, ox, oy, P.terra, {
          topFill: P.stucco.top,
          innerStroke: false,
        });
        const [gx, gy] = iso(u, v, 37.5, ox, oy);
        goldFinial(d, gx, gy, 0.52);
      };

      // Moulded terracotta & ivory terrace base + sanctum hall
      isoBox(d, -19.5, 19.5, -19.5, 19.5, 0, 6.5, ox, oy, P.terra, { topFill: P.stucco.lit });
      isoBox(d, -16.8, 16.8, -16.8, 16.8, 6.5, 19.5, ox, oy, P.terra, { topFill: P.stucco.top });

      // Rear-most miniature corner spire
      drawCornerSpire(-12.5, -12.5);
      // Side miniature corner spires
      drawCornerSpire(12.5, -12.5);
      drawCornerSpire(-12.5, 12.5);

      // Soaring tall straight-edged terracotta-and-ivory pyramidal shikhara
      isoFrustum(d, -11.5, 11.5, -11.5, 11.5, -9.2, 9.2, -9.2, 9.2, 19.5, 31.5, ox, oy, P.terra, {
        topFill: P.stucco.top,
      });
      isoFrustum(d, -9.2, 9.2, -9.2, 9.2, -7.0, 7.0, -7.0, 7.0, 31.5, 43.5, ox, oy, P.stucco, {
        topFill: P.stucco.top,
      });
      isoFrustum(d, -7.0, 7.0, -7.0, 7.0, -4.9, 4.9, -4.9, 4.9, 43.5, 55, ox, oy, P.terra, {
        topFill: P.stucco.top,
      });
      isoFrustum(d, -4.9, 4.9, -4.9, 4.9, -3.1, 3.1, -3.1, 3.1, 55, 64.5, ox, oy, P.stucco, {
        topFill: P.stucco.top,
      });

      // Vertical rhythm of dark niches along the soaring spire
      if (!d.halo) {
        rightFaceNiche(d, 10.4, -3, 3, 21.5, 29, ox, oy, P.void);
        rightFaceNiche(d, 8.1, -2.5, 2.5, 33.5, 41, ox, oy, P.void);
        if (d.m.detail) {
          rightFaceNiche(d, 6.0, -2, 2, 45.5, 52.5, ox, oy, P.void);
        }
      }

      // Crowning golden amalaka & kalasha finial
      const [topX, topY] = iso(0, 0, 64.5, ox, oy);
      goldFinial(d, topX, topY, 1.05);

      // Front arched vestibule & axial stairs (+v)
      isoBox(d, -7.2, 7.2, 16.5, 23, 6.5, 21, ox, oy, P.terra, { topFill: P.stucco.top });
      leftFacePortal(d, -3.6, 3.6, 23, 6.5, 17.5, ox, oy, { arched: true });
      frontLeftSteps(d, -4.4, 4.4, 23, 27.5, 0, 6.5, 2, ox, oy, P.stucco);

      // Front-most miniature corner spire
      drawCornerSpire(12.5, 12.5);
    },
  },

  /** 15. Bespoke — Eran Sanctuary & Pillar (029): tall Garudadhvaja pillar beside raised platform & monolithic Varaha. */
  eran: {
    shadow: (ctx) => drawIsoShadow(ctx, -27, 27, -16, 18, 0, 23),
    draw: (d) => {
      const ox = 0;
      const oy = 23;

      // Shared precinct terrace unifying pillar and Varaha platform
      isoBox(d, -26, 26, -14, 15, 0, 4.2, ox, oy, P.sand, { innerStroke: false });

      // Right side: Raised sandstone Varaha platform & ruined rear shrine wall
      isoBox(d, 0, 23.5, -12.5, 12.5, 4.2, 11.2, ox, oy, P.sand);
      frontLeftSteps(d, 6, 15, 12.5, 18, 0, 10.5, 2, ox, oy, P.sand);
      // Low ruined sanctuary wall framing the Varaha behind
      isoBox(d, 4, 22, -12, -5.5, 11.2, 27, ox, oy, P.ochre, { innerStroke: false });

      // Monolithic sculpted Varaha boar silhouette standing squarely on the raised platform
      // Sturdy legs
      isoBox(d, 4.5, 8.2, -1.5, 9.2, 11.2, 17.5, ox, oy, P.ochre, { innerStroke: false });
      isoBox(d, 14.2, 17.8, -1.5, 9.2, 11.2, 17.5, ox, oy, P.ochre, { innerStroke: false });
      // Massive barrel torso + upward-tilted boar snout facing front-left (+v)
      isoBox(d, 4.2, 18.2, -2.5, 10.2, 17.2, 27.5, ox, oy, P.ochre);
      isoFrustum(d, 7.5, 15.2, 9.5, 14.8, 8.6, 14.2, 11.5, 17.2, 19.5, 26.5, ox, oy, P.sand, {
        innerStroke: false,
      });

      // Left side: Tall slender monolithic Garudadhvaja pillar of Buddhagupta
      const [px, py] = iso(-16.5, 2, 4.2, ox, oy);
      isoBox(d, -22.5, -10.5, -4, 8, 4.2, 10.5, ox, oy, P.sand);
      isoCylinder(d, px, py - 5.5, 4.2, 3.2, 43, P.sand, { showTop: false });
      isoCylinder(d, px, py - 48, 3.8, 8.8, 7.5, P.ochre, { showTop: false });
      isoBox(d, -8.5, 8.5, -8.5, 8.5, 0, 4.2, px, py - 56, P.sand, { innerStroke: false });
      goldFinial(d, px, py - 60.5, 1.0);
    },
  },

  /** 16. Bespoke — Iron Pillar of Delhi, Mehrauli (050): slender forged-iron shaft & ornate capital. */
  mehrauli: {
    shadow: (ctx) => drawGroundShadow(ctx, 2, 34.5, 19, 8.2),
    draw: (d) => {
      const cx = 0;
      const baseY = 34;
      isoCylinder(d, cx, baseY, 15.5, 15.5, 4.6, P.sand);

      isoCylinder(d, cx, baseY - 4, 4.8, 3.4, 48.5, P.iron, {
        showTop: false,
        sheen: P.ironSheen,
      });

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
      isoBox(d, -3.9, 3.9, -3.9, 3.9, 0, 4.4, cx, baseY - 66.5, P.iron, {
        innerStroke: false,
      });
    },
  },

  /** 17. Bespoke — Dhamekh Stupa, Sarnath (055): two-tone cylindrical stone-and-brick tower stupa. */
  dhamekh: {
    shadow: (ctx) => drawGroundShadow(ctx, 1, 27, 31, 13.5),
    draw: (d) => {
      const { ctx, m, halo } = d;
      const cx = 0;
      const baseY = 26;

      isoCylinder(d, cx, baseY, 28.5, 28.2, 22.5, P.sand);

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

      isoCylinder(d, cx, baseY - 22, 26.8, 21.5, 7.2, P.terra, { showTop: false });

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
        const hc = haloColorOf(d);
        traceBrickTower();
        ctx.fillStyle = hc;
        ctx.fill();
        ctx.strokeStyle = hc;
        ctx.lineWidth = haloWidthOf(d);
        ctx.stroke();
        return;
      }

      traceBrickTower();
      ctx.fillStyle = P.terra.lit;
      ctx.fill();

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

      if (m.detail) {
        strokeLine(ctx, [cx - 8, towerBaseY + 7.5], [cx - 7.5, shoulderY + 1], P.terra.shade, m.fine * 0.65);
        strokeLine(ctx, [cx + 8.5, towerBaseY + 7.5], [cx + 8, shoulderY + 1], P.terra.deep, m.fine * 0.65);
      }

      traceBrickTower();
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.ink;
      ctx.stroke();
    },
  },

  /** 18. Bespoke — Ajanta Caves (093): dark basalt horseshoe cliff arc with Cave 19 chaitya window & colonnaded caves. */
  ajanta: {
    shadow: (ctx) => drawGroundShadow(ctx, 0, 26, 41, 13.5),
    draw: (d) => {
      const { ctx, m, halo } = d;

      // Concave basalt horseshoe gorge cliff silhouette
      const silhouette: Pt[] = [
        [-41, 24],
        [-38, -14],
        [-22, -31],
        [0, -35],
        [23, -31],
        [38, -14],
        [41, 24],
        [22, 28],
        [17, 17],
        [-17, 17],
        [-22, 28],
      ];

      if (halo) {
        paintPoly(d, silhouette, haloColorOf(d));
        return;
      }

      // Upper basalt plateau crest
      paintPoly(
        d,
        [
          [-38, -14],
          [-22, -31],
          [0, -35],
          [23, -31],
          [38, -14],
          [20, -20],
          [0, -23],
          [-20, -20],
        ],
        P.basalt.top,
      );

      // Left curving cliff wing (lit)
      paintPoly(
        d,
        [
          [-41, 24],
          [-38, -14],
          [-20, -20],
          [-17, 17],
          [-22, 28],
        ],
        P.basalt.lit,
      );

      // Central Cave 19 cliff bay
      paintPoly(
        d,
        [
          [-20, -20],
          [0, -23],
          [20, -20],
          [17, 17],
          [-17, 17],
        ],
        P.basalt.shade,
      );

      // Right curving cliff wing (deep basalt shade)
      paintPoly(
        d,
        [
          [20, -20],
          [38, -14],
          [41, 24],
          [22, 28],
          [17, 17],
        ],
        P.basalt.deep,
      );

      // Warm ochre gorge floor apron connecting the horseshoe wings
      paintPoly(
        d,
        [
          [-22, 28],
          [-17, 17],
          [17, 17],
          [22, 28],
          [0, 32],
        ],
        P.ochre.lit,
        P.inkSoft,
        m.fine * 0.85,
      );

      // Prominent centered Cave 19 arched chaitya horseshoe window (warm ochre surround + pitch-black eye)
      ctx.beginPath();
      ctx.moveTo(-11, 2);
      ctx.bezierCurveTo(-13, -11, -7, -18, 0, -19.5);
      ctx.bezierCurveTo(7, -18, 13, -11, 11, 2);
      ctx.closePath();
      ctx.fillStyle = P.ochre.top;
      ctx.fill();
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.fine;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-7.2, 0.5);
      ctx.bezierCurveTo(-8.5, -8.5, -4.5, -13.5, 0, -14.8);
      ctx.bezierCurveTo(4.5, -13.5, 8.5, -8.5, 7.2, 0.5);
      ctx.closePath();
      ctx.fillStyle = P.void;
      ctx.fill();

      // Cave 19 arched sanctuary doorway below the chaitya window
      ctx.beginPath();
      ctx.moveTo(-5.5, 17);
      ctx.lineTo(-5.5, 9.5);
      ctx.quadraticCurveTo(0, 4, 5.5, 9.5);
      ctx.lineTo(5.5, 17);
      ctx.closePath();
      ctx.fillStyle = P.void;
      ctx.fill();
      ctx.strokeStyle = P.ochre.top;
      ctx.lineWidth = m.fine * 0.85;
      ctx.stroke();

      // Flanking colonnaded vihara cave verandas (left & right wings)
      const leftGallery: Pt[] = [
        [-36, 17],
        [-35, 1],
        [-21, -2],
        [-20, 15],
      ];
      paintPoly(d, leftGallery, P.void, P.ochre.lit, m.fine * 0.85);
      for (const px of [-31.5, -26.2]) {
        strokeLine(ctx, [px, 0.2], [px, 16], P.sand.top, m.fine * 1.15);
      }

      const rightGallery: Pt[] = [
        [20, 15],
        [21, -2],
        [35, 1],
        [36, 17],
      ];
      paintPoly(d, rightGallery, P.void, P.ochre.lit, m.fine * 0.85);
      for (const px of [26.2, 31.5]) {
        strokeLine(ctx, [px, 0.2], [px, 16], P.sand.lit, m.fine * 1.15);
      }

      // Sunlit upper ridge highlight
      strokeLine(ctx, [-38, -14], [-22, -31], P.highlightSoft, m.hi * 0.9);
      strokeLine(ctx, [-22, -31], [0, -35], P.highlightSoft, m.hi * 0.85);

      // Outer ink silhouette
      tracePoly(ctx, silhouette);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = m.ink;
      ctx.stroke();
    },
  },

  /** 19. Bespoke — Allahabad Pillar (130): polished buff sandstone shaft on fort bastion plinth with wide lotus capital & incised band. */
  allahabad_pillar: {
    shadow: (ctx) => drawIsoShadow(ctx, -18, 18, -18, 18, 0, 32, 5, 2.8),
    draw: (d) => {
      const { ctx, m, halo } = d;
      const ox = 0;
      const oy = 32;

      // Low weathered fort coping wall behind the bastion plinth
      isoBox(d, -19.5, 19.5, -20, -13.5, 0, 13.5, ox, oy, P.ochre, { innerStroke: false });

      // Stepped square sandstone fort bastion plinth + front steps
      isoBox(d, -17.5, 17.5, -15, 17.5, 0, 7.5, ox, oy, P.sand);
      isoBox(d, -12.5, 12.5, -11, 12.5, 7.5, 13.5, ox, oy, P.sand, { topFill: P.stucco.top });
      frontLeftSteps(d, -5.8, 5.8, 17.5, 23, 0, 7, 2, ox, oy, P.sand);

      // Tall smoothly tapering polished buff Chunar sandstone monolithic shaft
      const shaftBaseY = oy - 12.5;
      isoCylinder(d, ox, shaftBaseY, 5.6, 4.1, 44.5, P.sand, {
        showTop: false,
        sheen: P.highlight,
      });

      // Subtle dark incised Prayaga Prashasti epigraphic band around the mid-shaft
      if (!halo) {
        for (const dy of [16, 20, 24]) {
          const by = shaftBaseY - dy;
          ctx.beginPath();
          ctx.ellipse(ox, by, 4.7, 2.0, 0, 0.15 * Math.PI, 0.85 * Math.PI, false);
          ctx.strokeStyle = P.inkSoft;
          ctx.lineWidth = m.fine * 0.92;
          ctx.stroke();
        }
      }

      // Wide flared fluted Ashokan-Gupta inverted-lotus bell capital
      isoCylinder(d, ox, shaftBaseY - 44, 4.4, 11.2, 9.8, P.ochre, { showTop: false });

      // Broad circular rope-moulded drum abacus crowning the capital
      isoCylinder(d, ox, shaftBaseY - 53.5, 11.4, 11.4, 5.2, P.sand);
    },
  },
};

export interface DrawMotifOptions {
  readonly outlineColor?: string;
}

export function drawMotif(
  ctx: CanvasRenderingContext2D,
  motif: MotifId,
  size: number,
  options?: DrawMotifOptions,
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

    // 2. Optional vivid coloured era outline wrapping outside the cream separation halo
    if (options?.outlineColor) {
      const eraOutlineWidth = m.halo + clamp(2.8 / scale, 4.8, 9.6);
      spec.draw({
        ctx,
        m,
        halo: true,
        haloColor: options.outlineColor,
        haloWidth: eraOutlineWidth,
      });
    }

    // 3. Crisp creamy paper edge wrapping the exterior silhouette for map contrast
    spec.draw({ ctx, m, halo: true });

    // 4. Full multi-tone isometric illustration with highlights and charcoal depth
    spec.draw({ ctx, m, halo: false });
  } finally {
    ctx.restore();
  }
}
