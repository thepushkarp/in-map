import type { CatalogueEntry, SiteCategory, SiteGroup } from "./catalogue";
import { VALID_SITE_CATEGORY_SET } from "./catalogue";
import { PALETTE } from "./palette";

export type { SiteCategory };

export const SITE_CATEGORIES: readonly { id: SiteCategory; label: string }[] = [
  { id: "temple", label: "Temple / Shrine" },
  { id: "stupa_monastery", label: "Stupa & Monastery" },
  { id: "cave", label: "Rock-cut Cave" },
  { id: "pillar", label: "Pillar / Column" },
  { id: "inscription", label: "Inscriptional Record" },
  { id: "urban_fort", label: "Urban / Fort / Palace" },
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
 * Minimalist Ajanta silhouettes on a 24×24 coordinate space.
 * Shared between MapLibre Canvas markers (`Path2D`) and React `<svg>` components.
 */
export const CATEGORY_GLYPH_PATHS: Readonly<
  Record<SiteCategory, { fillPaths: readonly string[]; strokePaths?: readonly string[]; cutoutPaths?: readonly string[] }>
> = {
  // Stepped shikhara temple over a flat sanctuary base with a centered portal cutout
  temple: {
    fillPaths: [
      "M12 3.5 L15.5 7.5 H14.3 L16.8 11 H15.5 L18 14.2 V19.2 H6 V14.2 L8.5 11 H7.2 L9.7 7.5 H8.5 Z",
      "M4.5 19.2 H19.5 V20.8 H4.5 Z",
    ],
    cutoutPaths: ["M10.2 19.2 V15.1 C10.2 14.1 11 13.4 12 13.4 C13 13.4 13.8 14.1 13.8 15.1 V19.2 Z"],
  },
  // Domed Buddhist stupa with harmika box and crowning spire on a raised terrace
  stupa_monastery: {
    fillPaths: [
      "M11.3 4 H12.7 V7.4 H11.3 Z",
      "M9.4 7.2 H14.6 V9.4 H9.4 Z",
      "M5.5 17.8 C5.5 12.6 8.3 9.2 12 9.2 C15.7 9.2 18.5 12.6 18.5 17.8 Z",
      "M4.2 17.8 H19.8 V19.8 H4.2 Z",
    ],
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
  // Freestanding stambha column with crowning capital, bell abacus, shaft, and stepped base
  pillar: {
    fillPaths: [
      "M9.5 4.2 H14.5 L13.8 6.4 H10.2 Z",
      "M8.6 6.8 H15.4 V8.4 H8.6 Z",
      "M10.4 8.4 H13.6 V17.6 H10.4 Z",
      "M7.4 17.6 H16.6 V19.2 H7.4 Z",
      "M5.8 19.2 H18.2 V20.7 H5.8 Z",
    ],
  },
  // Inscribed stone/copperplate tablet (drawn as stroked frame + script lines on kaolin ground)
  inscription: {
    fillPaths: [],
    strokePaths: [
      "M6.4 5.2 H17.6 V18.8 H6.4 Z",
      "M9 9.2 H15",
      "M9 12.2 H15",
      "M9 15.2 H13.2",
    ],
  },
  // Crenellated fortification rampart / palace gateway
  urban_fort: {
    fillPaths: [
      "M5 7 H7.8 V9.5 H10.5 V7 H13.5 V9.5 H16.2 V7 H19 V19.6 H5 Z",
    ],
    cutoutPaths: [
      "M9.8 19.6 V14.8 C9.8 13.5 10.8 12.6 12 12.6 C13.2 12.6 14.2 13.5 14.2 14.8 V19.6 Z",
    ],
  },
};

export type MarkerVariant = "gupta" | "regional" | "selected";

/**
 * Renders a 2× Retina Ajanta-styled site icon badge onto an offscreen canvas for MapLibre.
 * - Standing sites: coloured disc (`geru` or `lapisRiver`) with `kaolin` border and `kaolin` glyph.
 * - Inscriptional records: hollow `kaolin` disc with coloured border and coloured tablet glyph.
 * - Selected state: larger `hartal` gold disc with `geru` border and `lampBlack` glyph.
 * - Multi-entry complexes (`entryCount > 1`): includes a crisp top-right count badge (`2`–`9+`).
 */
export function createSiteMarkerImage(
  category: SiteCategory,
  variant: MarkerVariant,
  entryCount: number,
): { width: number; height: number; data: Uint8Array } | null {
  if (typeof document === "undefined") return null;

  const isSelected = variant === "selected";
  const isComplex = entryCount > 1;
  const isHollow = category === "inscription" && !isSelected;

  const cssSize = 34;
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
  const radius = isSelected ? 12.5 : isComplex ? 11.4 : 10.2;

  const accent =
    variant === "selected"
      ? PALETTE.hartal
      : variant === "regional"
        ? PALETTE.lapisRiver
        : PALETTE.geru;

  const discFill = isHollow ? PALETTE.kaolin : accent;
  const discStroke = isSelected ? PALETTE.geru : isHollow ? accent : PALETTE.kaolin;
  const glyphColor = isSelected ? PALETTE.lampBlack : isHollow ? accent : PALETTE.kaolin;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy + 0.5, radius + 1.1, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(30, 27, 24, 0.24)";
  ctx.fill();
  ctx.restore();

  if (isSelected) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 3.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(201, 151, 58, 0.34)";
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = discFill;
  ctx.fill();
  ctx.lineWidth = isSelected ? 2 : isHollow ? 2 : 1.65;
  ctx.strokeStyle = discStroke;
  ctx.stroke();

  const glyphBox = isSelected ? 15.2 : isComplex ? 14 : 12.8;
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

  if (isComplex) {
    const bx = cx + radius * 0.72;
    const by = cy - radius * 0.72;
    const br = 5.4;

    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = isSelected ? PALETTE.geru : PALETTE.kaolin;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = isSelected ? PALETTE.kaolin : PALETTE.lampBlack;
    ctx.stroke();

    const badgeText = entryCount > 99 ? "99" : String(entryCount);
    ctx.font = `700 ${badgeText.length >= 2 ? 7.2 : 8.5}px "Anek Latin", system-ui, sans-serif`;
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
  ctx.font = `600 ${fontSize}px "Anek Latin", system-ui, sans-serif`;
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
