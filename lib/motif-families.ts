import type { CatalogueEntry, SiteCategory } from "./catalogue";
import { resolveMotif, type MotifId } from "./motifs";

export type MotifFamily =
  | "temples"
  | "caves"
  | "stupas"
  | "monasteries"
  | "pillars"
  | "inscriptions"
  | "remains";

export type PeriodBucket = "gupta" | "regional" | "later";
export type PeriodFilter = "all" | PeriodBucket;

export const CONTEMPORARY_REGIONAL_LABELS: ReadonlySet<string> = new Set([
  "Vakataka",
  "Aulikara",
  "Licchavi",
  "Western Kshatrapa",
  "Huna period",
  "Pre-Gupta core",
]);

export function periodBucketForCommissionLabel(label?: string): PeriodBucket {
  const trimmed = label?.trim();
  if (!trimmed) return "gupta";
  if (CONTEMPORARY_REGIONAL_LABELS.has(trimmed)) return "regional";
  return "later";
}

export function periodBucketForEntry(entry: Pick<CatalogueEntry, "factCheck">): PeriodBucket {
  return periodBucketForCommissionLabel(entry.factCheck.commissionLabel);
}

export type MotifFamilyInfo = {
  readonly id: MotifFamily;
  readonly label: string;
  readonly singularLabel: string;
  readonly icon: MotifId;
  readonly hint: string;
};

export const MOTIF_FAMILIES: readonly MotifFamilyInfo[] = [
  {
    id: "temples",
    label: "Temples",
    singularLabel: "Temple",
    icon: "shrine",
    hint: "Stone shrines, brick & terraced temples (incl. Sanchi, Nachna, Bhitargaon, Deogarh, Nalanda, Mahabodhi, Eran)",
  },
  {
    id: "caves",
    label: "Caves",
    singularLabel: "Cave",
    icon: "cave",
    hint: "Rock-cut caves & rock shelters (incl. Ajanta, Udayagiri)",
  },
  {
    id: "stupas",
    label: "Stupas",
    singularLabel: "Stupa",
    icon: "stupa",
    hint: "Hemispherical & terraced stupas (incl. Dhamekh)",
  },
  {
    id: "monasteries",
    label: "Monasteries",
    singularLabel: "Monastery",
    icon: "monastery",
    hint: "Monastic viharas & courtyards",
  },
  {
    id: "pillars",
    label: "Pillars",
    singularLabel: "Pillar",
    icon: "pillar",
    hint: "Free-standing stambhas (incl. Mehrauli Iron Pillar, Allahabad Pillar)",
  },
  {
    id: "inscriptions",
    label: "Inscriptions",
    singularLabel: "Inscription",
    icon: "slab",
    hint: "Inscribed slabs & rock inscriptions",
  },
  {
    id: "remains",
    label: "Archaeological remains",
    singularLabel: "Archaeological remains",
    icon: "mound",
    hint: "Gateways, mounds, foundations & forts",
  },
] as const;

export const FAMILY_LABEL: Readonly<Record<MotifFamily, string>> = Object.fromEntries(
  MOTIF_FAMILIES.map((family) => [family.id, family.label]),
) as Record<MotifFamily, string>;

export const FAMILY_SINGULAR_LABEL: Readonly<Record<MotifFamily, string>> = Object.fromEntries(
  MOTIF_FAMILIES.map((family) => [family.id, family.singularLabel]),
) as Record<MotifFamily, string>;

const FAMILY_BY_MOTIF: Readonly<Record<MotifId, MotifFamily>> = {
  shrine: "temples",
  sanchi: "temples",
  bhitargaon: "temples",
  deogarh: "temples",
  mahabodhi: "temples",
  nalanda: "temples",
  nachna: "temples",
  eran: "temples",

  cave: "caves",
  ajanta: "caves",
  udayagiri: "caves",

  stupa: "stupas",
  dhamekh: "stupas",

  monastery: "monasteries",

  pillar: "pillars",
  mehrauli: "pillars",
  allahabad_pillar: "pillars",

  slab: "inscriptions",

  mound: "remains",
};

const FAMILY_BY_LEGACY_CATEGORY: Readonly<Record<SiteCategory, MotifFamily>> = {
  temple: "temples",
  cave: "caves",
  inscription: "inscriptions",
  archaeological_site: "remains",
};

/** Maps any of the 19 atlas monument motifs (7 family + 12 bespoke) to its explorer family. */
export function familyForMotif(motif: MotifId): MotifFamily {
  return FAMILY_BY_MOTIF[motif];
}

/** Maps a catalogue entry directly to its 7-family classification via `resolveMotif`. */
export function familyForEntry(entry: CatalogueEntry): MotifFamily {
  return familyForMotif(resolveMotif(entry));
}

/** Maps a coarse 4-way schema category to its corresponding family when no entry motif is available. */
export function familyForLegacyCategory(category: SiteCategory): MotifFamily {
  return FAMILY_BY_LEGACY_CATEGORY[category] ?? "temples";
}

/**
 * Evaluates whether a catalogue entry matches the active explorer filters:
 * - Motif families (OR semantics when non-empty), classified via `resolveMotif(entry)` rather than
 *   coarse catalogue category.
 * - Period scope (AND semantics), partitioning entries across Gupta, contemporary regional, and later phases.
 */
export function matchesSiteFilters(
  entry: CatalogueEntry,
  families: readonly MotifFamily[],
  period: PeriodFilter,
): boolean {
  if (families.length > 0) {
    const family = familyForMotif(resolveMotif(entry));
    if (!families.includes(family)) return false;
  }
  if (period !== "all" && periodBucketForEntry(entry) !== period) return false;
  return true;
}
