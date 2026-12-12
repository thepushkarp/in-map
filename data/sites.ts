// Backed by the canonical editable catalogue in `data/catalogue.json`.
// Production UI components receive live catalogue data from the server via props;
// these static exports are retained for server fallback and automated tests.

import rawCatalogue from "./catalogue.json";
import {
  deriveCatalogue,
  hasDisclaimer,
  type CatalogueDocument,
  type CatalogueEntry,
  type FactCheckInfo,
  type FactCheckVerdict,
  type GroupOverride,
  type SectionInfo,
  type SiteCategory,
  type SiteGroup,
  type SiteImage,
  type SiteSourceCitation,
  type SourceReference,
} from "@/lib/catalogue";

export type {
  CatalogueDocument,
  CatalogueEntry,
  FactCheckInfo,
  FactCheckVerdict,
  GroupOverride,
  SectionInfo,
  SiteCategory,
  SiteGroup,
  SiteImage,
  SiteSourceCitation,
  SourceReference,
};

export const BUNDLED_CATALOGUE: CatalogueDocument = rawCatalogue as unknown as CatalogueDocument;

const derived = deriveCatalogue(BUNDLED_CATALOGUE);

export const SECTIONS = derived.sections;
export const SECTIONS_BY_ID = derived.sectionsById;
export const SITES = derived.sites;
export const SITES_BY_ID = derived.sitesById;
export const UNLOCATED_SITES = derived.unlocatedSites;
export const SITE_GROUPS = derived.siteGroups;
export const GROUP_BY_ID = derived.groupById;
export const GROUP_BY_ENTRY_ID = derived.groupByEntryId;
export const GROUP_TAB_LABELS = derived.groupTabLabels;

export { hasDisclaimer };
