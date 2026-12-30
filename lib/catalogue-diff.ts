import type { CatalogueDocument, CatalogueEntry } from "./catalogue";

export type SiteDiffItem = {
  id: string;
  name: string;
  changedFields: string[];
};

export type GroupOverrideDiffItem = {
  coordKey: string;
  action: "added" | "removed" | "modified";
  label?: string;
};

export type CatalogueDiffSummary = {
  sitesAdded: { id: string; name: string }[];
  sitesRemoved: { id: string; name: string }[];
  sitesModified: SiteDiffItem[];
  sitesReordered: boolean;
  sourcesAdded: string[];
  sourcesRemoved: string[];
  sourcesModified: string[];
  sectionsChanged: boolean;
  groupOverridesChanged: GroupOverrideDiffItem[];
  /** Filenames whose image bytes differ between revisions even if metadata/filename match. */
  imagesChanged: string[];
  totalChanges: number;
};

const COMPARED_SITE_FIELDS: readonly (keyof CatalogueEntry)[] = [
  "name",
  "section",
  "category",
  "motif",
  "tags",
  "location",
  "state",
  "coordinates",
  "coordinateDisplay",
  "approximateLocation",
  "coordinateNote",
  "coordinateSourceUrl",
  "dating",
  "patron",
  "motive",
  "description",
  "sources",
  "illustrationDoc",
  "image",
  "detailImage",
  "extraImages",
  "inscription",
  "excludedImageNotice",
  "tabLabel",
  "factCheck",
];

/**
 * Structural equality insensitive to object property insertion order while preserving array order
 * and treating omitted/undefined keys as equivalent.
 */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || a === undefined || b === undefined) {
    return (a ?? null) === (b ?? null);
  }
  if (typeof a !== typeof b) return false;
  if (typeof a !== "object") return false;

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }

  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA).filter((k) => objA[k] !== undefined);
  const keysB = Object.keys(objB).filter((k) => objB[k] !== undefined);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(objB, key)) return false;
    if (!deepEqual(objA[key], objB[key])) return false;
  }
  return true;
}

/**
 * Computes a structured diff showing what changes when moving from `base` to `next`.
 * Optional `imageChanges` allows revision comparisons to report image-only byte differences.
 */
export function diffCatalogues(
  base: CatalogueDocument,
  next: CatalogueDocument,
  imageChanges: readonly string[] = [],
): CatalogueDiffSummary {
  const baseSites = new Map(base.sites.map((s) => [s.id, s]));
  const nextSites = new Map(next.sites.map((s) => [s.id, s]));

  const sitesAdded: { id: string; name: string }[] = [];
  const sitesRemoved: { id: string; name: string }[] = [];
  const sitesModified: SiteDiffItem[] = [];

  for (const site of next.sites) {
    const prev = baseSites.get(site.id);
    if (!prev) {
      sitesAdded.push({ id: site.id, name: site.name });
      continue;
    }
    const changedFields: string[] = [];
    for (const field of COMPARED_SITE_FIELDS) {
      if (!deepEqual(prev[field], site[field])) {
        changedFields.push(field);
      }
    }
    if (changedFields.length > 0) {
      sitesModified.push({ id: site.id, name: site.name, changedFields });
    }
  }

  for (const site of base.sites) {
    if (!nextSites.has(site.id)) {
      sitesRemoved.push({ id: site.id, name: site.name });
    }
  }

  // Detect site ordering changes among shared site IDs
  const sharedBaseOrder = base.sites.filter((s) => nextSites.has(s.id)).map((s) => s.id);
  const sharedNextOrder = next.sites.filter((s) => baseSites.has(s.id)).map((s) => s.id);
  const sitesReordered = !deepEqual(sharedBaseOrder, sharedNextOrder);

  const baseSources = new Map(base.sources.map((s) => [s.code, s]));
  const nextSources = new Map(next.sources.map((s) => [s.code, s]));
  const sourcesAdded: string[] = [];
  const sourcesRemoved: string[] = [];
  const sourcesModified: string[] = [];

  for (const src of next.sources) {
    const prev = baseSources.get(src.code);
    if (!prev) {
      sourcesAdded.push(src.code);
    } else if (!deepEqual(prev, src)) {
      sourcesModified.push(src.code);
    }
  }
  for (const src of base.sources) {
    if (!nextSources.has(src.code)) {
      sourcesRemoved.push(src.code);
    }
  }

  const sectionsChanged = !deepEqual(base.sections, next.sections);

  const baseOverrides = base.groupOverrides ?? {};
  const nextOverrides = next.groupOverrides ?? {};
  const allOverrideKeys = new Set([...Object.keys(baseOverrides), ...Object.keys(nextOverrides)]);
  const groupOverridesChanged: GroupOverrideDiffItem[] = [];

  for (const key of allOverrideKeys) {
    const prev = baseOverrides[key];
    const curr = nextOverrides[key];
    if (!prev && curr) {
      groupOverridesChanged.push({ coordKey: key, action: "added", label: curr.label });
    } else if (prev && !curr) {
      groupOverridesChanged.push({ coordKey: key, action: "removed", label: prev.label });
    } else if (!deepEqual(prev, curr)) {
      groupOverridesChanged.push({ coordKey: key, action: "modified", label: curr?.label ?? prev?.label });
    }
  }

  const imagesChanged = [...new Set(imageChanges)].sort();

  const totalChanges =
    sitesAdded.length +
    sitesRemoved.length +
    sitesModified.length +
    (sitesReordered ? 1 : 0) +
    sourcesAdded.length +
    sourcesRemoved.length +
    sourcesModified.length +
    (sectionsChanged ? 1 : 0) +
    groupOverridesChanged.length +
    imagesChanged.length;

  return {
    sitesAdded,
    sitesRemoved,
    sitesModified,
    sitesReordered,
    sourcesAdded,
    sourcesRemoved,
    sourcesModified,
    sectionsChanged,
    groupOverridesChanged,
    imagesChanged,
    totalChanges,
  };
}

/** Builds a concise, human-readable commit message summarizing catalogue edits. */
export function buildDefaultCommitMessage(diff: CatalogueDiffSummary): string {
  const parts: string[] = [];
  if (diff.sitesAdded.length === 1) {
    parts.push(`add #${diff.sitesAdded[0].id} ${diff.sitesAdded[0].name}`);
  } else if (diff.sitesAdded.length > 1) {
    parts.push(`add ${diff.sitesAdded.length} sites`);
  }

  if (diff.sitesModified.length === 1) {
    parts.push(`update #${diff.sitesModified[0].id} ${diff.sitesModified[0].name}`);
  } else if (diff.sitesModified.length > 1) {
    parts.push(`update ${diff.sitesModified.length} sites`);
  }

  if (diff.sitesRemoved.length === 1) {
    parts.push(`remove #${diff.sitesRemoved[0].id} ${diff.sitesRemoved[0].name}`);
  } else if (diff.sitesRemoved.length > 1) {
    parts.push(`remove ${diff.sitesRemoved.length} sites`);
  }

  if (diff.sitesReordered) parts.push("reorder sites");

  const sourceCount = diff.sourcesAdded.length + diff.sourcesModified.length + diff.sourcesRemoved.length;
  if (sourceCount > 0) {
    parts.push(`update ${sourceCount} bibliography source${sourceCount === 1 ? "" : "s"}`);
  }
  if (diff.sectionsChanged) parts.push("update sections");
  if (diff.groupOverridesChanged.length > 0) parts.push("update complex labels");
  if (diff.imagesChanged.length > 0) parts.push(`update ${diff.imagesChanged.length} photo(s)`);

  if (parts.length === 0) return "admin: update catalogue";
  return `admin: ${parts.join(", ")}`;
}
