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

export type PeriodFilter = "all" | "gupta" | "regional";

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
    hint: "Stone shrines, brick & terraced temples (incl. Sanchi, Bhitargaon, Deogarh)",
  },
  {
    id: "caves",
    label: "Caves",
    singularLabel: "Cave",
    icon: "cave",
    hint: "Rock-cut caves & rock shelters",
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
    hint: "Free-standing stambhas (incl. Mehrauli Iron Pillar)",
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

  cave: "caves",

  stupa: "stupas",
  dhamekh: "stupas",

  monastery: "monasteries",

  pillar: "pillars",
  mehrauli: "pillars",

  slab: "inscriptions",

  mound: "remains",
};

const FAMILY_BY_LEGACY_CATEGORY: Readonly<Record<SiteCategory, MotifFamily>> = {
  temple: "temples",
  cave: "caves",
  inscription: "inscriptions",
  archaeological_site: "remains",
};

/** Maps any of the 12 atlas monument motifs (7 family + 5 bespoke) to its explorer family. */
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
 * - Period scope (AND semantics), preserving `factCheck.commissionLabel` for regional/later sites.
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
  const isRegional = Boolean(entry.factCheck.commissionLabel);
  if (period === "gupta" && isRegional) return false;
  if (period === "regional" && !isRegional) return false;
  return true;
}
