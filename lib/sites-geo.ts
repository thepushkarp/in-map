import type { FeatureCollection, Point } from "geojson";
import { SITE_GROUPS } from "@/data/sites";
import { buildSitesGeoJson, type SitePointProperties } from "./catalogue";
import { createCountLabelImage } from "./site-icons";

export type { SitePointProperties };
export { buildSitesGeoJson, createCountLabelImage };

/**
 * Static bundled GeoJSON feature collection derived from `data/catalogue.json`.
 * Client UI components derive live GeoJSON dynamically via `deriveCatalogue()`.
 */
export const SITES_GEOJSON: FeatureCollection<Point, SitePointProperties> =
  buildSitesGeoJson(SITE_GROUPS);
