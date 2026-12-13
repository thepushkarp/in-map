import type { CatalogueEntry } from "./catalogue";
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
  readonly icon: MotifId;
  readonly hint: string;
};

export const MOTIF_FAMILIES: readonly MotifFamilyInfo[] = [
  {
    id: "temples",
    label: "Temples",
    icon: "shrine",
    hint: "Stone shrines, brick & terraced temples (incl. Sanchi, Bhitargaon, Deogarh)",
  },
  {
    id: "caves",
    label: "Caves",
    icon: "cave",
    hint: "Rock-cut caves & rock shelters",
  },
  {
    id: "stupas",
    label: "Stupas",
    icon: "stupa",
    hint: "Hemispherical & terraced stupas (incl. Dhamekh)",
  },
  {
    id: "monasteries",
    label: "Monasteries",
    icon: "monastery",
    hint: "Monastic viharas & courtyards",
  },
  {
    id: "pillars",
    label: "Pillars",
    icon: "pillar",
    hint: "Free-standing stambhas (incl. Mehrauli Iron Pillar)",
  },
  {
    id: "inscriptions",
    label: "Inscriptions",
    icon: "slab",
    hint: "Inscribed slabs & rock inscriptions",
  },
  {
    id: "remains",
    label: "Archaeological remains",
    icon: "mound",
    hint: "Gateways, mounds, foundations & forts",
  },
] as const;

const FAMILY_BY_MOTIF: Readonly<Record<MotifId, MotifFamily>> = {
  shrine: "temples",
  brick_temple: "temples",
  terraced_temple: "temples",
  sanchi: "temples",
  bhitargaon: "temples",
  deogarh: "temples",

  cave: "caves",
  shelter: "caves",

  stupa: "stupas",
  terraced_stupa: "stupas",
  dhamekh: "stupas",

  monastery: "monasteries",

  pillar: "pillars",
  mehrauli: "pillars",

  slab: "inscriptions",
  rock_inscription: "inscriptions",

  gateway: "remains",
  mound: "remains",
  foundations: "remains",
  fort: "remains",
};

/** Maps any of the 20 atlas monument motifs (15 reusable + 5 bespoke) to its explorer family. */
export function familyForMotif(motif: MotifId): MotifFamily {
  return FAMILY_BY_MOTIF[motif];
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
