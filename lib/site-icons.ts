import type { CatalogueEntry, SiteCategory, SiteGroup } from "./catalogue";
import { VALID_SITE_CATEGORY_SET } from "./catalogue";
import { PALETTE } from "./palette";

export type { SiteCategory };

export const SITE_CATEGORIES: readonly { id: SiteCategory; label: string }[] = [
  { id: "temple", label: "Temple" },
  { id: "cave", label: "Cave" },
  { id: "inscription", label: "Inscription" },
  { id: "archaeological_site", label: "Archaeological site" },
];

export const CATEGORY_LABEL: Readonly<Record<SiteCategory, string>> = Object.fromEntries(
  SITE_CATEGORIES.map((c) => [c.id, c.label]),
) as Record<SiteCategory, string>;

export function categoryForEntry(entry: Pick<CatalogueEntry, "category">): SiteCategory {
  return VALID_SITE_CATEGORY_SET.has(entry.category) ? entry.category : "temple";
}

export function categoryForGroup(group: Pick<SiteGroup, "category">): SiteCategory {
  return VALID_SITE_CATEGORY_SET.has(group.category) ? group.category : "temple";
}

export function hasExplicitEntryCategory(entry: Pick<CatalogueEntry, "category">): boolean {
  return VALID_SITE_CATEGORY_SET.has(entry.category);
}

/**
 * Four simple cartographic silhouettes on a 24×24 coordinate space:
 * Temple, Cave, Inscription, and Archaeological site.
 * Shared between MapLibre Canvas markers (`Path2D`) and React `<svg>` components.
 */
export const CATEGORY_GLYPH_PATHS: Readonly<
  Record<SiteCategory, { fillPaths: readonly string[]; strokePaths?: readonly string[]; cutoutPaths?: readonly string[] }>
> = {
  // Stepped shikhara temple over a sanctuary base with a centered portal cutout
  temple: {
    fillPaths: [
      "M12 3.2 L15.7 7.4 H14.4 L17 11 H15.6 L18.2 14.3 V19.4 H5.8 V14.3 L8.4 11 H7 L9.6 7.4 H8.3 Z",
      "M4.2 19.4 H19.8 V21 H4.2 Z",
    ],
    cutoutPaths: ["M10.1 19.4 V15.1 C10.1 14 10.95 13.3 12 13.3 C13.05 13.3 13.9 14 13.9 15.1 V19.4 Z"],
  },
  // Rock-cut cliff arch with horseshoe chaitya cave portal cut out
  cave: {
    fillPaths: [
      "M4.2 19.8 V13 C4.2 7.2 7.6 4 12 4 C16.4 4 19.8 7.2 19.8 13 V19.8 Z",
    ],
    cutoutPaths: [
      "M8.2 19.8 V14.3 C8.2 11.2 9.8 9 12 9 C14.2 9 15.8 11.2 15.8 14.3 V19.8 Z",
    ],
  },
  // Inscribed stone/copperplate tablet (stroked frame + script lines on warm paper ground)
  inscription: {
    fillPaths: [],
    strokePaths: [
      "M6.1 4.9 H17.9 V19.1 H6.1 Z",
      "M8.8 9 H15.2",
      "M8.8 12.1 H15.2",
      "M8.8 15.2 H13.4",
    ],
  },
  // Excavated mound / stepped stupa-terrace silhouette covering stupas, monasteries, pillars, and urban ruins
  archaeological_site: {
    fillPaths: [
      "M11.2 3.8 H12.8 V7.2 H11.2 Z",
      "M9.1 7 H14.9 V9.2 H9.1 Z",
      "M5.2 17.8 C5.2 12.4 8.1 9 12 9 C15.9 9 18.8 12.4 18.8 17.8 Z",
      "M3.8 17.8 H20.2 V20 H3.8 Z",
    ],
  },
};

function resolveCanvasUiFont(): string {
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    const family = window
      .getComputedStyle(document.documentElement)
      .getPropertyValue("--font-source-sans")
      .trim();
    if (family) return `${family}, "Source Sans 3", system-ui, sans-serif`;
  }
  return '"Source Sans 3", system-ui, sans-serif';
}

export type MarkerVariant = "gupta" | "regional" | "selected_gupta" | "selected_regional";

/**
 * Renders a 2× Retina engraved-pigment site impression onto an offscreen canvas for MapLibre.
 * - Gupta-period: burnt vermilion `#9F3C24` disc with warm paper `#FCF7EA` silhouette.
 * - Regional / later: deep mineral slate `#40566B` disc with a subtle lower brass/paper rim cue.
 * - Inscription: hollow paper disc with coloured tablet silhouette and 1.8px rim.
 * - Selected state: crisp static `#A33E42` madder-red ring separated by a 3px paper gap.
 */
export function createSiteMarkerImage(
  category: SiteCategory,
  variant: MarkerVariant,
  entryCount: number,
): { width: number; height: number; data: Uint8Array } | null {
  if (typeof document === "undefined") return null;

  const isSelected = variant === "selected_gupta" || variant === "selected_regional";
  const isRegional = variant === "regional" || variant === "selected_regional";
  const isComplex = entryCount > 1;
  const isHollow = category === "inscription";

  const cssSize = 44;
  const scale = 2;
  const px = cssSize * scale;
  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.scale(scale, scale);

  const cx = cssSize / 2;
  const cy = cssSize / 2;
  const radius = isSelected ? 11.2 : isComplex ? 10.8 : 9.8;

  const accent = isRegional ? PALETTE.regional : PALETTE.geru;
  const discFill = isHollow ? PALETTE.paper : accent;
  const discStroke = isHollow ? accent : PALETTE.paper;
  const glyphColor = isHollow ? accent : PALETTE.paper;

  // Quiet paper-impression ground shadow (ink at 12%)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy + 0.75, radius + 1.0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(40, 36, 31, 0.14)";
  ctx.fill();
  ctx.restore();

  // Static muted madder-red selection ring separated from the disc by a crisp 3px paper gap
  if (isSelected) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 4.0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.paper;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, radius + 4.4, 0, Math.PI * 2);
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = PALETTE.selectionHalo;
    ctx.stroke();
    ctx.restore();
  }

  // Main site badge disc
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = discFill;
  ctx.fill();
  ctx.lineWidth = isHollow ? 1.85 : 1.5;
  ctx.strokeStyle = discStroke;
  ctx.stroke();

  // Non-colour supplementary arc cue on regional markers so Gupta vs. regional survives colour-vision differences
  if (isRegional && !isHollow) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 1.5, Math.PI * 0.22, Math.PI * 0.78);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = "rgba(252, 247, 234, 0.78)";
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
  }

  // Optically enlarged silhouette glyph (+14%)
  const glyphBox = isSelected ? 15.2 : isComplex ? 14.6 : 13.4;
  const glyphScale = glyphBox / 24;
  const glyph = CATEGORY_GLYPH_PATHS[category];

  ctx.save();
  ctx.translate(cx - glyphBox / 2, cy - glyphBox / 2);
  ctx.scale(glyphScale, glyphScale);

  if (glyph.fillPaths.length > 0) {
    ctx.fillStyle = glyphColor;
    for (const d of glyph.fillPaths) {
      ctx.fill(new Path2D(d));
    }
  }
  if (glyph.cutoutPaths && glyph.cutoutPaths.length > 0) {
    ctx.fillStyle = discFill;
    for (const d of glyph.cutoutPaths) {
      ctx.fill(new Path2D(d));
    }
  }
  if (glyph.strokePaths && glyph.strokePaths.length > 0) {
    ctx.strokeStyle = glyphColor;
    ctx.lineWidth = 2.15;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const d of glyph.strokePaths) {
      ctx.stroke(new Path2D(d));
    }
  }
  ctx.restore();

  // Legible multi-entry complex count pill (12–14px diameter, 9.5–10px semibold numeral)
  if (isComplex) {
    const bx = cx + radius * 0.76;
    const by = cy - radius * 0.76;
    const br = 6.2;

    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = isSelected ? PALETTE.selectionHalo : PALETTE.paper;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = isSelected ? PALETTE.paper : PALETTE.ink;
    ctx.stroke();

    const badgeText = entryCount > 99 ? "99" : String(entryCount);
    ctx.font = `600 ${badgeText.length >= 2 ? 8.5 : 9.8}px ${resolveCanvasUiFont()}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isSelected ? PALETTE.paper : PALETTE.ink;
    ctx.fillText(badgeText, bx, by + 0.4);
  }

  const imageData = ctx.getImageData(0, 0, px, px);
  return {
    width: px,
    height: px,
    data: new Uint8Array(imageData.data.buffer),
  };
}

/**
 * Renders a crisp 2× Retina numeric glyph onto an offscreen canvas for MapLibre `symbol` layers.
 * Avoids requiring an external PBF `glyphs` font server while using the page's loaded web font.
 */
export function createCountLabelImage(
  text: string,
  tone: "light" | "dark" = "light",
): { width: number; height: number; data: Uint8Array } | null {
  if (typeof document === "undefined") return null;
  const size = 52; // 26 CSS px at pixelRatio 2
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const fontSize = text.length >= 3 ? 22 : 25;
  ctx.font = `600 ${fontSize}px ${resolveCanvasUiFont()}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = tone === "light" ? PALETTE.paper : PALETTE.ink;
  ctx.fillText(text, size / 2, size / 2 + 1);

  const imageData = ctx.getImageData(0, 0, size, size);
  return {
    width: size,
    height: size,
    data: new Uint8Array(imageData.data.buffer),
  };
}
