import type { CatalogueEntry, SiteCategory, SiteGroup } from "./catalogue";

export const REUSABLE_MOTIFS = [
  { id: "shrine", label: "Stone shrine" },
  { id: "brick_temple", label: "Brick temple" },
  { id: "terraced_temple", label: "Terraced temple" },
  { id: "monastery", label: "Monastery" },
  { id: "gateway", label: "Gateway / doorway" },
  { id: "stupa", label: "Stupa" },
  { id: "terraced_stupa", label: "Terraced stupa" },
  { id: "cave", label: "Rock-cut cave" },
  { id: "shelter", label: "Rock shelter" },
  { id: "slab", label: "Inscribed slab" },
  { id: "rock_inscription", label: "Rock inscription" },
  { id: "pillar", label: "Pillar" },
  { id: "mound", label: "Mound / ruins" },
  { id: "foundations", label: "Foundations" },
  { id: "fort", label: "Fort / citadel" },
] as const;

export const BESPOKE_MOTIFS = [
  { siteId: "001", id: "sanchi", label: "Sanchi Temple 17" },
  { siteId: "004", id: "bhitargaon", label: "Bhitargaon Brick Temple" },
  { siteId: "005", id: "deogarh", label: "Deogarh Dashavatara" },
  { siteId: "050", id: "mehrauli", label: "Mehrauli Iron Pillar" },
  { siteId: "055", id: "dhamekh", label: "Dhamekh Stupa" },
] as const;

export type MotifMetadata = (typeof REUSABLE_MOTIFS)[number];
export type ReusableMotifId = MotifMetadata["id"];
export type BespokeMotifId = (typeof BESPOKE_MOTIFS)[number]["id"];
export type MotifId = ReusableMotifId | BespokeMotifId;

export const REUSABLE_MOTIF_IDS: readonly ReusableMotifId[] = REUSABLE_MOTIFS.map((m) => m.id);
export const BESPOKE_MOTIF_IDS: readonly BespokeMotifId[] = BESPOKE_MOTIFS.map((m) => m.id);

export const VALID_REUSABLE_MOTIF_SET: ReadonlySet<string> = new Set(REUSABLE_MOTIF_IDS);
export const BESPOKE_MOTIF_SET: ReadonlySet<string> = new Set(BESPOKE_MOTIF_IDS);

export const BESPOKE_MOTIF_BY_SITE_ID: Readonly<Record<string, BespokeMotifId>> = Object.fromEntries(
  BESPOKE_MOTIFS.map((m) => [m.siteId, m.id]),
) as Record<string, BespokeMotifId>;

export const DEFAULT_MOTIF_BY_CATEGORY: Readonly<Record<SiteCategory, ReusableMotifId>> = {
  temple: "shrine",
  cave: "cave",
  inscription: "slab",
  archaeological_site: "mound",
};

export const MOTIF_LABELS: Readonly<Record<MotifId, string>> = Object.fromEntries(
  [...REUSABLE_MOTIFS, ...BESPOKE_MOTIFS].map((m) => [m.id, m.label]),
) as Record<MotifId, string>;

export function isReusableMotifId(value: unknown): value is ReusableMotifId {
  return typeof value === "string" && VALID_REUSABLE_MOTIF_SET.has(value);
}

export function isBespokeMotifId(value: unknown): value is BespokeMotifId {
  return typeof value === "string" && BESPOKE_MOTIF_SET.has(value);
}

export function bespokeMotifForSiteId(siteId: string): BespokeMotifId | undefined {
  return Object.prototype.hasOwnProperty.call(BESPOKE_MOTIF_BY_SITE_ID, siteId)
    ? BESPOKE_MOTIF_BY_SITE_ID[siteId]
    : undefined;
}

export function defaultMotifForCategory(category: SiteCategory): ReusableMotifId {
  return Object.prototype.hasOwnProperty.call(DEFAULT_MOTIF_BY_CATEGORY, category)
    ? DEFAULT_MOTIF_BY_CATEGORY[category]
    : "shrine";
}

/**
 * Resolves the display motif for a catalogue entry:
 * 1. Automatically applies bespoke monument models to canonical IDs 001/004/005/050/055.
 * 2. Otherwise uses the entry's explicit reusable `motif` when valid.
 * 3. Falls back to the category default for legacy records omitting `motif`.
 */
export function resolveMotif(entry: CatalogueEntry): MotifId {
  const bespoke = bespokeMotifForSiteId(entry.id);
  if (bespoke) return bespoke;
  if (isReusableMotifId(entry.motif)) return entry.motif;
  return defaultMotifForCategory(entry.category);
}

/**
 * Returns the distinct resolved motifs for a site group's (possibly filtered) `entryIds`,
 * preserving first-seen order.
 */
export function groupMotifs(
  group: SiteGroup,
  sitesById: ReadonlyMap<string, CatalogueEntry>,
): MotifId[] {
  const seen = new Set<MotifId>();
  const motifs: MotifId[] = [];
  for (const entryId of group.entryIds) {
    const entry = sitesById.get(entryId);
    if (!entry) continue;
    const motif = resolveMotif(entry);
    if (!seen.has(motif)) {
      seen.add(motif);
      motifs.push(motif);
    }
  }
  return motifs;
}
