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
      "M12 3.5 L15.5 7.5 H14.3 L16.8 11 H15.5 L18 14.2 V19.2 H6 V14.2 L8.5 11 H7.2 L9.7 7.5 H8.5 Z",
      "M4.5 19.2 H19.5 V20.8 H4.5 Z",
    ],
    cutoutPaths: ["M10.2 19.2 V15.1 C10.2 14.1 11 13.4 12 13.4 C13 13.4 13.8 14.1 13.8 15.1 V19.2 Z"],
  },
  // Rock-cut cliff arch with horseshoe chaitya cave portal cut out
  cave: {
    fillPaths: [
      "M4.5 19.6 V13.2 C4.5 7.6 7.8 4.4 12 4.4 C16.2 4.4 19.5 7.6 19.5 13.2 V19.6 Z",
    ],
    cutoutPaths: [
      "M8.4 19.6 V14.4 C8.4 11.4 9.9 9.2 12 9.2 C14.1 9.2 15.6 11.4 15.6 14.4 V19.6 Z",
    ],
  },
  // Inscribed stone/copperplate tablet (drawn as stroked frame + script lines on ivory ground)
  inscription: {
    fillPaths: [],
    strokePaths: [
      "M6.4 5.2 H17.6 V18.8 H6.4 Z",
      "M9 9.2 H15",
      "M9 12.2 H15",
      "M9 15.2 H13.2",
    ],
  },
  // Excavated mound / stepped stupa-terrace silhouette covering stupas, monasteries, pillars, and urban ruins
  archaeological_site: {
    fillPaths: [
      "M11.3 4.2 H12.7 V7.4 H11.3 Z",
      "M9.4 7.2 H14.6 V9.3 H9.4 Z",
      "M5.6 17.6 C5.6 12.6 8.3 9.2 12 9.2 C15.7 9.2 18.4 12.6 18.4 17.6 Z",
      "M4.2 17.6 H19.8 V19.8 H4.2 Z",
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
 * Renders a 2× Retina cartographic site marker onto an offscreen canvas for MapLibre.
 * - Compact disc with crisp silhouette for Temple, Cave, Archaeological site; hollow ivory disc for Inscription.
 * - Selected state preserves the site silhouette and colour inside a thin halo in muted red.
 * - Multi-entry complexes (`entryCount > 1`) wear a compact top-right count badge.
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

  const cssSize = 38;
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
  const radius = isSelected ? 10.6 : isComplex ? 10.2 : 9.0;

  const accent = isRegional ? PALETTE.lapisRiver : PALETTE.geru;
  const discFill = isHollow ? PALETTE.kaolin : accent;
  const discStroke = isHollow ? accent : PALETTE.kaolin;
  const glyphColor = isHollow ? accent : PALETTE.kaolin;

  // Soft ground shadow
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy + 0.5, radius + 1.0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(30, 27, 24, 0.2)";
  ctx.fill();
  ctx.restore();

  // Thin halo in muted red for the selected site so it stands out without losing its silhouette
  if (isSelected) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 4.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(168, 66, 54, 0.16)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, radius + 3.8, 0, Math.PI * 2);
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

  // Silhouette glyph
  const glyphBox = isSelected ? 13.4 : isComplex ? 12.8 : 11.6;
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
    ctx.lineWidth = 2.1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const d of glyph.strokePaths) {
      ctx.stroke(new Path2D(d));
    }
  }
  ctx.restore();

  // Multi-entry complex count pill
  if (isComplex) {
    const bx = cx + radius * 0.74;
    const by = cy - radius * 0.74;
    const br = 4.8;

    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = isSelected ? PALETTE.selectionHalo : PALETTE.kaolin;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = isSelected ? PALETTE.kaolin : PALETTE.lampBlack;
    ctx.stroke();

    const badgeText = entryCount > 99 ? "99" : String(entryCount);
    ctx.font = `700 ${badgeText.length >= 2 ? 6.8 : 7.8}px ${resolveCanvasUiFont()}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isSelected ? PALETTE.kaolin : PALETTE.lampBlack;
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
  const size = 48; // 24 CSS px at pixelRatio 2
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const fontSize = text.length >= 3 ? 19 : 22;
  ctx.font = `600 ${fontSize}px ${resolveCanvasUiFont()}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = tone === "light" ? PALETTE.kaolin : PALETTE.lampBlack;
  ctx.fillText(text, size / 2, size / 2 + 1);

  const imageData = ctx.getImageData(0, 0, size, size);
  return {
    width: size,
    height: size,
    data: new Uint8Array(imageData.data.buffer),
  };
}
