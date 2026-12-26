/**
 * Concise cartographic map-only names for mid-zoom and close-up monument labels.
 * Full scholarly titles remain preserved in hover cards, search results, and PlacePanel.
 */
const CURATED_MAP_LABELS: Readonly<Record<string, string>> = {
  "Ramtek hill temples of Narasimha, Varaha and Trivikrama": "Ramtek hill temples",
  "Mansar sanctuary on Hidimba Tekdi MNS III": "Mansar sanctuary",
  "Mansar palace or royal residence MNS II": "Mansar palace",
  "Tala Devrani and Jethani temples": "Tala twin temples",
  "Sirpur Anandaprabhu Kutivihara": "Sirpur monastery",
  "Bodh Gaya Mahabodhi temple": "Bodh Gaya",
  "Shravasti twin brick shrines": "Shravasti shrines",
  "Allahabad pillar inscription": "Allahabad pillar",
  "Ghatotkacha Buddhist vihara": "Ghatotkacha vihara",
  "Sirpur Lakshmana temple": "Sirpur Lakshmana",
};

const TRENCH_CODE_RE = /\s+(?:MNS\s+[IVX]+|ACI+)\b/gi;
const PARENTHETICAL_RE = /\s*\([^)]*\)\s*/g;

export function formatMapSiteLabel(rawLabel: string): string {
  const trimmed = rawLabel.trim();
  if (!trimmed) return trimmed;
  const curated = CURATED_MAP_LABELS[trimmed];
  if (curated) return curated;

  let cleaned = trimmed
    .replace(TRENCH_CODE_RE, "")
    .replace(PARENTHETICAL_RE, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Strip overly long trailing descriptive clauses (" of ...", " on ...", " or ...") on map labels.
  if (cleaned.length > 34) {
    const shortened = cleaned
      .replace(/\s+(?:of|on|or|at|in|with|near)\s+.+$/i, "")
      .trim();
    if (shortened.length >= 10) {
      cleaned = shortened;
    }
  }

  return cleaned || trimmed;
}
