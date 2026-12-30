import type { FeatureCollection, Point } from "geojson";
import { periodBucketForEntry, type MotifFamily, type PeriodBucket } from "./motif-families";
import { resolveMotif, type MotifId, type ReusableMotifId } from "./motifs";

export type SiteCategory =
  | "temple"
  | "cave"
  | "inscription"
  | "archaeological_site";

export const SITE_CATEGORY_IDS: readonly SiteCategory[] = [
  "temple",
  "cave",
  "inscription",
  "archaeological_site",
];

export const VALID_SITE_CATEGORY_SET: ReadonlySet<string> = new Set(SITE_CATEGORY_IDS);

export type SectionInfo = {
  id: number;
  label: string;
  shortLabel: string;
};

export type SourceReference = {
  code: string;
  citation: string;
  url?: string;
};

export type FactCheckVerdict = "ok" | "minor" | "questionable" | "error";

export const VALID_VERDICT_SET: ReadonlySet<string> = new Set<FactCheckVerdict>([
  "ok",
  "minor",
  "questionable",
  "error",
]);

export type FactCheckInfo = {
  verdict: FactCheckVerdict;
  commissionLabel?: string;
  commissionNote?: string;
  errorCorrection?: {
    catalogueSays: string;
    correction: string;
  };
  datingContextNote?: string;
  extraNote?: string;
  openQuestion?: string;
};

export type SiteImage = {
  src: string;
  caption: string;
  /** Optional date of the photograph or archival plate (e.g. "2019", "1904–05"). */
  date?: string;
  credit: string;
  creditUrl?: string;
  licence: string;
  licenceUrl?: string;
  width: number;
  height: number;
};

/** Names a photograph of an entry: the main one, the second one, or a further one by position. */
export type SitePhotoId = "main" | "detail" | `extra${number}`;

export type SiteInscription = {
  /** Script and/or language label (e.g. "Gupta Brahmi · Sanskrit"). */
  script?: string;
  /** Date recorded in or assigned to the inscription (e.g. "GE 82 / 401 CE"). */
  date?: string;
  /** Original inscription excerpt in Unicode Gupta Brahmi script (U+11000–U+1107F). */
  brahmiText?: string;
  /** Original inscription text (transliteration or original script). */
  originalText: string;
  /** English translation paired alongside the original text. */
  translation: string;
  /** Edition or translation attribution (e.g. "Fleet, CII III, no. 3"). */
  source?: string;
};

export type SiteSourceCitation = {
  code: string;
  detail: string;
};

export type CatalogueEntry = {
  id: string;
  section: number;
  name: string;
  location: string;
  /** Modern Indian state/UT or neighbouring country used for political-state browsing. */
  state?: string;
  /** Filter category for this entry on the atlas and in PlacePanel. */
  category: SiteCategory;
  /** Optional reusable monument motif for map symbol rendering (bespoke models apply automatically by ID). */
  motif?: ReusableMotifId;
  /** Additional architectural or epigraphic tags so multi-faceted sites appear across multiple filters. */
  tags?: MotifFamily[];
  /** [longitude, latitude] or null if unresolved. */
  coordinates: [number, number] | null;
  /** Display string (typically "lat, lng"). */
  coordinateDisplay: string | null;
  /** True when coordinates mark an approximate locality rather than exact monument footprint. */
  approximateLocation?: boolean;
  coordinateNote: string;
  coordinateSourceUrl?: string;
  dating: string;
  patron: string;
  /** Historical motive, religious/political purpose, or patronage intent. */
  motive?: string;
  description: string;
  sources: SiteSourceCitation[];
  illustrationDoc?: { label: string; url?: string };
  image?: SiteImage;
  /** Optional zoomable close-up photograph of sculpture, relief, or inscription. */
  detailImage?: SiteImage;
  /** Further photographs, shown after the first two in the same viewer. */
  extraImages?: SiteImage[];
  /** Optional paired inscription text and English translation. */
  inscription?: SiteInscription;
  excludedImageNotice?: string;
  /** Optional short label used inside co-located complex tabs. */
  tabLabel?: string;
  factCheck: FactCheckInfo;
};

export type GroupOverride = {
  label?: string;
};

export type CatalogueDocument = {
  version: 1;
  /** Monotonically increasing next numeric site ID to prevent reusing deleted IDs. */
  nextSiteNumber?: number;
  sections: SectionInfo[];
  sources: SourceReference[];
  sites: CatalogueEntry[];
  /** Complex-level overrides keyed by canonical "lat,lng" coordinate string. */
  groupOverrides: Record<string, GroupOverride>;
};

export type SiteGroup = {
  id: string;
  coordKey: string;
  label: string;
  /** [longitude, latitude] */
  coordinates: [number, number];
  entryIds: string[];
  category: SiteCategory;
  /** 3-way historical phase bucket for this coordinate group (Gupta wins over regional over later). */
  periodBucket: PeriodBucket;
  /** True when every entry at this point is flagged as a non-Gupta commission. */
  isNonGupta: boolean;
  /** Number of entries at this point flagged as regional / later commissions. */
  regionalCount: number;
  /** True when every entry at this point marks an approximate locality. */
  isApproximate: boolean;
  hasError: boolean;
  isUnesco: boolean;
};

export type SitePointProperties = {
  groupId: string;
  primaryEntryId: string;
  label: string;
  category: SiteCategory;
  motif?: MotifId;
  periodBucket: PeriodBucket;
  entryCount: number;
  regionalCount: number;
  isNonGupta: boolean;
  isApproximate: boolean;
  hasError: boolean;
  isUnesco: boolean;
};

export type DerivedCatalogue = {
  sections: readonly SectionInfo[];
  sectionsById: ReadonlyMap<number, SectionInfo>;
  sources: readonly SourceReference[];
  sourcesByCode: ReadonlyMap<string, SourceReference>;
  sites: readonly CatalogueEntry[];
  sitesById: ReadonlyMap<string, CatalogueEntry>;
  siteIndexById: ReadonlyMap<string, number>;
  unlocatedSites: readonly CatalogueEntry[];
  siteGroups: readonly SiteGroup[];
  groupById: ReadonlyMap<string, SiteGroup>;
  groupByEntryId: ReadonlyMap<string, SiteGroup>;
  groupTabLabels: Readonly<Record<string, string>>;
  sitesGeoJson: FeatureCollection<Point, SitePointProperties>;
};

/** Canonical coordinate grouping key: `"${lat},${lng}"` matching existing catalogue groups. */
export function coordKey(coordinates: readonly [number, number]): string {
  return `${coordinates[1]},${coordinates[0]}`;
}

export function formatCoordinateDisplay(coordinates: readonly [number, number]): string {
  return `${coordinates[1]}, ${coordinates[0]}`;
}

export function hasDisclaimer(entry: CatalogueEntry): boolean {
  const fc = entry.factCheck;
  return Boolean(
    fc.verdict !== "ok" ||
      fc.commissionNote ||
      fc.errorCorrection ||
      fc.datingContextNote ||
      fc.extraNote ||
      fc.openQuestion,
  );
}

export function buildSitesGeoJson(
  siteGroups: readonly SiteGroup[],
  sitesById?: ReadonlyMap<string, CatalogueEntry>,
): FeatureCollection<Point, SitePointProperties> {
  return {
    type: "FeatureCollection",
    features: siteGroups.map((group) => {
      const primaryEntry = sitesById?.get(group.entryIds[0]);
      const motif = primaryEntry ? resolveMotif(primaryEntry) : undefined;
      return {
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
          category: group.category,
          ...(motif ? { motif } : {}),
          periodBucket: group.periodBucket,
          entryCount: group.entryIds.length,
          regionalCount: group.regionalCount,
          isNonGupta: group.isNonGupta,
          isApproximate: group.isApproximate,
          hasError: group.hasError,
          isUnesco: group.isUnesco,
        },
      };
    }),
  };
}

export function deriveCatalogue(doc: CatalogueDocument): DerivedCatalogue {
  const sections = doc.sections;
  const sectionsById = new Map<number, SectionInfo>(sections.map((s) => [s.id, s]));

  const sources = doc.sources;
  const sourcesByCode = new Map<string, SourceReference>(sources.map((s) => [s.code, s]));

  const sites = doc.sites;
  const sitesById = new Map<string, CatalogueEntry>(sites.map((s) => [s.id, s]));
  const siteIndexById = new Map<string, number>(sites.map((s, idx) => [s.id, idx]));
  const unlocatedSites = sites.filter((s) => s.coordinates === null);

  const byCoord = new Map<string, CatalogueEntry[]>();
  for (const entry of sites) {
    if (!entry.coordinates) continue;
    const key = coordKey(entry.coordinates);
    const list = byCoord.get(key) ?? [];
    list.push(entry);
    byCoord.set(key, list);
  }

  const overrides = doc.groupOverrides ?? {};
  const siteGroups: SiteGroup[] = [];
  const groupTabLabels: Record<string, string> = {};

  for (const [key, items] of byCoord.entries()) {
    // Primary entry is deterministic: first entry in `doc.sites` order at this coordinate.
    const primary = items[0];
    const override = overrides[key];
    const label = override?.label?.trim() || primary.name;
    const category = primary.category;
    const buckets = items.map((i) => periodBucketForEntry(i));
    const periodBucket: PeriodBucket = buckets.includes("gupta")
      ? "gupta"
      : buckets.includes("regional")
        ? "regional"
        : "later";

    siteGroups.push({
      id: `group-${primary.id}`,
      coordKey: key,
      label,
      coordinates: primary.coordinates!,
      entryIds: items.map((i) => i.id),
      category,
      periodBucket,
      isNonGupta: items.every((i) => Boolean(i.factCheck.commissionLabel)),
      regionalCount: items.filter((i) => Boolean(i.factCheck.commissionLabel)).length,
      isApproximate: items.every((i) => Boolean(i.approximateLocation)),
      hasError: items.some((i) => i.factCheck.verdict === "error"),
      isUnesco: items.some((i) => i.section === 1),
    });

    if (items.length > 1) {
      for (const item of items) {
        if (item.tabLabel?.trim()) {
          groupTabLabels[item.id] = item.tabLabel.trim();
        }
      }
    }
  }

  const groupById = new Map<string, SiteGroup>(siteGroups.map((g) => [g.id, g]));
  const groupByEntryId = new Map<string, SiteGroup>(
    siteGroups.flatMap((g) => g.entryIds.map((entryId) => [entryId, g] as const)),
  );
  const sitesGeoJson = buildSitesGeoJson(siteGroups, sitesById);

  return {
    sections,
    sectionsById,
    sources,
    sourcesByCode,
    sites,
    sitesById,
    siteIndexById,
    unlocatedSites,
    siteGroups,
    groupById,
    groupByEntryId,
    groupTabLabels,
    sitesGeoJson,
  };
}

/** Computes the next sequential zero-padded numeric site ID (minimum 3 digits), honoring monotonic `nextSiteNumber`. */
export function nextSiteId(sites: readonly CatalogueEntry[], nextSiteNumber?: number): string {
  let maxNum = typeof nextSiteNumber === "number" && Number.isInteger(nextSiteNumber) ? nextSiteNumber - 1 : 0;
  for (const site of sites) {
    if (/^\d+$/.test(site.id)) {
      const n = Number.parseInt(site.id, 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return String(maxNum + 1).padStart(3, "0");
}

/**
 * Parses coordinate text or Google Maps URLs into named `{ lng, lat }` values.
 * Prefers explicit place pin coordinates (`!3d<lat>!4d<lng>`, `q=`, `query=`) over
 * viewport camera center (`@lat,lng`) when both exist in a URL.
 */
export function parseCoordinateInput(raw: string): { lng: number; lat: number } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const valid = (lat: number, lng: number): { lng: number; lat: number } | null => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return {
      lat: Math.round(lat * 1_000_000) / 1_000_000,
      lng: Math.round(lng * 1_000_000) / 1_000_000,
    };
  };

  // 1. Google Maps explicit place pin (`!3d<lat>!4d<lng>`)
  const pinMatches = [...trimmed.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)];
  if (pinMatches.length > 0) {
    const last = pinMatches[pinMatches.length - 1];
    return valid(Number(last[1]), Number(last[2]));
  }

  // 2. Query parameters (`query=lat,lng` or `q=lat,lng` or `ll=lat,lng`)
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const url = new URL(trimmed);
      for (const param of ["query", "q", "ll", "destination"]) {
        const value = url.searchParams.get(param);
        if (!value) continue;
        const m = value.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
        if (m) return valid(Number(m[1]), Number(m[2]));
      }
    }
  } catch {
    // Fall through to plain pattern parsing
  }

  // 3. Google Maps viewport (`@lat,lng,zoom`)
  const atMatch = trimmed.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    return valid(Number(atMatch[1]), Number(atMatch[2]));
  }

  // 4. Plain "lat, lng" or "lat lng"
  const plainMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (plainMatch) {
    return valid(Number(plainMatch[1]), Number(plainMatch[2]));
  }

  return null;
}

/**
 * Removes `groupOverrides` keys that no longer correspond to a multi-entry coordinate group
 * (fewer than 2 sites at that coordinate), so single-site pins never retain hidden complex overrides.
 */
export function pruneOrphanGroupOverrides(doc: CatalogueDocument): CatalogueDocument {
  const activeCoordCounts = new Map<string, number>();
  for (const site of doc.sites) {
    if (!site.coordinates) continue;
    const key = coordKey(site.coordinates);
    activeCoordCounts.set(key, (activeCoordCounts.get(key) ?? 0) + 1);
  }

  const nextOverrides: Record<string, GroupOverride> = {};
  for (const [key, override] of Object.entries(doc.groupOverrides ?? {})) {
    const count = activeCoordCounts.get(key) ?? 0;
    if (count < 2) continue;
    const label = override.label?.trim();
    if (label) {
      nextOverrides[key] = { label };
    }
  }

  const maxExisting = doc.sites.reduce((max, s) => {
    if (/^\d+$/.test(s.id)) return Math.max(max, Number.parseInt(s.id, 10));
    return max;
  }, 0);
  const nextSiteNumber = Math.max(doc.nextSiteNumber ?? 0, maxExisting + 1);

  return {
    ...doc,
    nextSiteNumber,
    groupOverrides: nextOverrides,
  };
}
