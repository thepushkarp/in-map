import type { FeatureCollection, Point } from "geojson";
import { SITE_GROUPS } from "@/data/sites";
import { PALETTE } from "./palette";
import { categoryForGroup, type SiteCategory } from "./site-icons";

export type SitePointProperties = {
  groupId: string;
  primaryEntryId: string;
  label: string;
  category: SiteCategory;
  entryCount: number;
  isNonGupta: boolean;
  isApproximate: boolean;
  hasError: boolean;
  isUnesco: boolean;
};

/**
 * GeoJSON feature collection of all 112 distinct map locations covering all 129 catalogue
 * entries (110 catalogue points + 2 approximate-locality points for #113 and #116).
 */
export const SITES_GEOJSON: FeatureCollection<Point, SitePointProperties> = {
  type: "FeatureCollection",
  features: SITE_GROUPS.map((group) => ({
    type: "Feature",
    id: group.id,
    geometry: {
      type: "Point",
      coordinates: group.coordinates,
    },
    properties: {
      groupId: group.id,
      primaryEntryId: group.entryIds[0],
      label: group.label,
      category: categoryForGroup(group.entryIds[0]),
      entryCount: group.entryIds.length,
      isNonGupta: group.isNonGupta,
      isApproximate: group.isApproximate,
      hasError: group.hasError,
      isUnesco: group.isUnesco,
    },
  })),
};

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
