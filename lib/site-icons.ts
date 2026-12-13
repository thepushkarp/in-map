import type { CatalogueEntry, SiteCategory, SiteGroup } from "./catalogue";
import { VALID_SITE_CATEGORY_SET } from "./catalogue";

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
 * Rendered by React `<svg>` category badges and filters (`SiteCategoryIcon`).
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
