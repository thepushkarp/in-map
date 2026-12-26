import type { CatalogueEntry } from "./catalogue";
import type { ReignStop } from "@/data/reigns";
import { periodBucketForEntry } from "./motif-families";

export type SiteDateInfo = {
  /** Exact inscribed CE years when the monument/inscription carries a dated era record. */
  exactYears: number[];
  /** Inclusive earliest plausible CE year for reign overlap matching. */
  rangeStart: number;
  /** Inclusive latest plausible CE year for reign overlap matching. */
  rangeEnd: number;
  /** True when the entry carries at least one exact dated inscription/era year. */
  isExact: boolean;
  /** Concise label suitable for timeline chips and map badges (e.g. "401 CE", "5th c. CE"). */
  shortLabel: string;
  /** Full CE interval wording when an era conversion spans two calendar years (e.g. "401–402 CE"). */
  eraIntervalLabel?: string;
  /** True when the dated identification carries an explicit scholarly qualification. */
  isConditional?: boolean;
};

export type SiteReignStatus = "exact" | "range" | "outside";

type CenturyModifier = "early" | "mid" | "late" | "later" | "second-half" | null;

const CENTURY_WORDS: Readonly<Record<string, number>> = {
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
};

const ORDINAL_LABELS: Readonly<Record<number, string>> = {
  3: "3rd",
  4: "4th",
  5: "5th",
  6: "6th",
  7: "7th",
  8: "8th",
};

const CENTURY_WORD_PATTERN = "(third|fourth|fifth|sixth|seventh|eighth)";
const MODIFIER_PATTERN = "(early|mid|late|later)";

/**
 * Calibrated start year for a century + optional qualifier:
 * - early 5th -> 400, mid 5th -> 435, second-half 5th -> 450, late/later 5th -> 465, 5th -> 400.
 */
function centuryStart(century: number, modifier: CenturyModifier): number {
  const base = (century - 1) * 100;
  switch (modifier) {
    case "mid":
      return base + 35;
    case "second-half":
      return base + 50;
    case "late":
    case "later":
      return base + 65;
    case "early":
    case null:
    default:
      return base;
  }
}

/**
 * Calibrated end year for a century + optional qualifier:
 * - early 5th -> 440, mid 5th -> 465, late/later/second-half/unqualified 5th -> 500.
 */
function centuryEnd(century: number, modifier: CenturyModifier): number {
  const base = (century - 1) * 100;
  switch (modifier) {
    case "early":
      return base + 40;
    case "mid":
      return base + 65;
    case "second-half":
    case "late":
    case "later":
    case null:
    default:
      return base + 100;
  }
}

function formatSingleCenturyLabel(century: number, modifier: CenturyModifier): string {
  const ord = ORDINAL_LABELS[century] ?? `${century}th`;
  switch (modifier) {
    case "early":
      return `Early ${ord} c.`;
    case "mid":
      return `Mid-${ord} c.`;
    case "second-half":
    case "late":
    case "later":
      return `Late ${ord} c.`;
    case null:
    default:
      return `${ord} c. CE`;
  }
}

function formatRangeCenturyLabel(
  startCentury: number,
  startMod: CenturyModifier,
  endCentury: number,
  endMod: CenturyModifier,
): string {
  const sOrd = ORDINAL_LABELS[startCentury] ?? `${startCentury}th`;
  const eOrd = ORDINAL_LABELS[endCentury] ?? `${endCentury}th`;
  if (startCentury === endCentury) {
    if (startMod === "mid" && (endMod === "late" || endMod === "later")) {
      return `Mid–late ${sOrd} c.`;
    }
    return formatSingleCenturyLabel(startCentury, startMod ?? endMod);
  }
  const sPrefix =
    startMod === "early"
      ? "Early "
      : startMod === "mid"
        ? "Mid-"
        : startMod === "late" || startMod === "later"
          ? "Late "
          : "";
  const ePrefix =
    endMod === "early"
      ? "early "
      : endMod === "mid"
        ? "mid-"
        : endMod === "late" || endMod === "later"
          ? "late "
          : "";
  if (!sPrefix && !ePrefix) {
    return `${sOrd}–${eOrd} c. CE`;
  }
  return `${sPrefix}${sOrd}–${ePrefix}${eOrd} c.`;
}

function normalizeModifier(raw: string | undefined): CenturyModifier {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower === "early" || lower === "mid" || lower === "late" || lower === "later") {
    return lower;
  }
  return null;
}

const EXACT_ERA_MARKER =
  /\b(?:Gupta\s+years?|Malava\s+years?|Krita|dated\s+Licchavi\s+inscription|dated\s+endowment)\b/i;

const PRIMARY_CE_YEAR_RE = /\b(\d{3})(?:\s*[–-]\s*(\d{3}))?\s*CE\b/gi;

const APPROX_RANGE_RE = /\bc\.?\s*(\d{3})\s*[–-]\s*(\d{3})(?:\s*CE)?\b/i;

const AROUND_YEAR_RE = /\baround\s+(\d{3})(?:\s*CE)?\b/i;

const MID_TO_LATE_SINGLE_RE = new RegExp(
  `\\bmid\\s+(?:to|[–-])\\s+(?:late|later)\\s+${CENTURY_WORD_PATTERN}\\s+centur(?:y|ies)\\b`,
  "i",
);

const CENTURY_RANGE_RE = new RegExp(
  `\\b(?:${MODIFIER_PATTERN}[\\s-]+)?${CENTURY_WORD_PATTERN}(?:[\\s-]+centur(?:y|ies))?\\s*(?:[–-]|\\bto\\b|\\bor\\b)\\s*(?:${MODIFIER_PATTERN}[\\s-]+)?${CENTURY_WORD_PATTERN}(?:[\\s-]+centur(?:y|ies))?\\b`,
  "i",
);

const SECOND_HALF_RE = new RegExp(
  `\\bsecond\\s+half\\s+of\\s+(?:the\\s+)?${CENTURY_WORD_PATTERN}\\s+century\\b`,
  "i",
);

const SINGLE_CENTURY_RE = new RegExp(
  `\\b(?:${MODIFIER_PATTERN}[\\s-]+)?${CENTURY_WORD_PATTERN}[\\s-]+centur(?:y|ies)\\b`,
  "i",
);

/**
 * Parses a catalogue entry's `dating` string into structured chronology bounds
 * and exact-year flags for the Reign Timeline scrubber.
 */
export function parseSiteDate(entry: Pick<CatalogueEntry, "id" | "dating">): SiteDateInfo {
  const raw = entry.dating.trim();
  // Exclude secondary historical notes such as "Older editions give 423–424 CE"
  const primaryText = raw.split(/\bOlder editions\b/i)[0] ?? raw;

  // 1. Exact dated inscriptions / era records (Gupta, Malava, Krita, Licchavi)
  if (EXACT_ERA_MARKER.test(primaryText)) {
    const exactYears: number[] = [];
    const intervalSpans: string[] = [];
    let minStart = Infinity;
    let maxEnd = -Infinity;

    for (const match of primaryText.matchAll(PRIMARY_CE_YEAR_RE)) {
      const start = Number.parseInt(match[1], 10);
      const end = match[2] ? Number.parseInt(match[2], 10) : start;
      if (!Number.isFinite(start) || start < 200 || start > 800) continue;
      if (!exactYears.includes(start)) {
        exactYears.push(start);
        intervalSpans.push(end > start ? `${start}–${end}` : String(start));
      }
      if (start < minStart) minStart = start;
      if (end > maxEnd) maxEnd = end;
    }

    if (exactYears.length > 0) {
      const paired = exactYears.map((year, idx) => ({ year, span: intervalSpans[idx] ?? String(year) }));
      paired.sort((a, b) => a.year - b.year);
      const sortedYears = paired.map((item) => item.year);
      const sortedSpans = paired.map((item) => item.span);
      const shortLabel = `${sortedYears.join(", ")} CE`;
      const eraIntervalLabel = `${sortedSpans.join(", ")} CE`;
      const isConditional = /\bif\s+identification\s+is\s+correct\b/i.test(primaryText);
      return {
        exactYears: sortedYears,
        rangeStart: minStart,
        rangeEnd: Math.max(minStart, maxEnd),
        isExact: true,
        shortLabel,
        eraIntervalLabel,
        ...(isConditional ? { isConditional: true } : {}),
      };
    }
  }

  // 2. Explicit approximate numeric year range, e.g. "(c. 350–375 CE)" or "c. 656–675"
  const approxRange = primaryText.match(APPROX_RANGE_RE);
  if (approxRange) {
    const start = Number.parseInt(approxRange[1], 10);
    const end = Number.parseInt(approxRange[2], 10);
    if (Number.isFinite(start) && Number.isFinite(end) && start <= end) {
      return {
        exactYears: [],
        rangeStart: start,
        rangeEnd: end,
        isExact: false,
        shortLabel: `c. ${start}–${end} CE`,
      };
    }
  }

  // 3. Explicit reign-bounded approximate wording ("within Skandagupta’s reign", "Around 400 CE, Chandragupta II")
  if (/\bwithin\s+Skandagupta/i.test(primaryText)) {
    return {
      exactYears: [],
      rangeStart: 455,
      rangeEnd: 467,
      isExact: false,
      shortLabel: "Mid-5th c.",
    };
  }

  const aroundMatch = primaryText.match(AROUND_YEAR_RE);
  if (aroundMatch) {
    const year = Number.parseInt(aroundMatch[1], 10);
    if (Number.isFinite(year) && year >= 250 && year <= 750) {
      if (year === 400 && /Chandragupta\s+II/i.test(primaryText)) {
        return {
          exactYears: [],
          rangeStart: 390,
          rangeEnd: 410,
          isExact: false,
          shortLabel: "c. 400 CE",
        };
      }
      if (year === 500 && /\bearly\s+sixth\b/i.test(primaryText)) {
        return {
          exactYears: [],
          rangeStart: 495,
          rangeEnd: 540,
          isExact: false,
          shortLabel: "c. 500–540 CE",
        };
      }
      // If a broader century phrase leads (e.g. "Early sixth century CE, conventionally around 532"),
      // fall through to the century parser below unless "Around YYYY" opens or anchors the date.
      if (!/conventionally\s+around/i.test(primaryText)) {
        return {
          exactYears: [],
          rangeStart: year - 15,
          rangeEnd: year + 15,
          isExact: false,
          shortLabel: `c. ${year} CE`,
        };
      }
    }
  }

  // 4. "Mid to later seventh century CE"
  const midToLate = primaryText.match(MID_TO_LATE_SINGLE_RE);
  if (midToLate) {
    const century = CENTURY_WORDS[midToLate[1].toLowerCase()];
    if (century) {
      return {
        exactYears: [],
        rangeStart: centuryStart(century, "mid"),
        rangeEnd: centuryEnd(century, "later"),
        isExact: false,
        shortLabel: formatRangeCenturyLabel(century, "mid", century, "later"),
      };
    }
  }

  // 5. "Second half of the fifth century CE"
  const secondHalf = primaryText.match(SECOND_HALF_RE);
  if (secondHalf) {
    const century = CENTURY_WORDS[secondHalf[1].toLowerCase()];
    if (century) {
      return {
        exactYears: [],
        rangeStart: centuryStart(century, "second-half"),
        rangeEnd: centuryEnd(century, "second-half"),
        isExact: false,
        shortLabel: formatSingleCenturyLabel(century, "second-half"),
      };
    }
  }

  // 6 & 7. Multi-century range vs single century: prefer whichever appears earlier in the primary clause
  // (ties go to the range, e.g. "Fifth to early sixth century" beats "early sixth century").
  const centuryRange = primaryText.match(CENTURY_RANGE_RE);
  const singleCentury = primaryText.match(SINGLE_CENTURY_RE);
  const rangeIndex = centuryRange?.index ?? Infinity;
  const singleIndex = singleCentury?.index ?? Infinity;

  if (centuryRange && rangeIndex <= singleIndex) {
    const startMod = normalizeModifier(centuryRange[1]);
    const startCentury = CENTURY_WORDS[centuryRange[2].toLowerCase()];
    const endMod = normalizeModifier(centuryRange[3]);
    const endCentury = CENTURY_WORDS[centuryRange[4].toLowerCase()];
    if (startCentury && endCentury && startCentury <= endCentury) {
      let rangeStart = centuryStart(startCentury, startMod);
      const rangeEnd = centuryEnd(endCentury, endMod);
      let shortLabel = formatRangeCenturyLabel(startCentury, startMod, endCentury, endMod);

      // Entries whose primary Gupta phase precedes a later 6th–8th century enclosure or image
      if (/^(?:Gupta\s+first\s+building\s+phase|Early\s+members\s+in\s+the\s+Gupta\s+tradition)/i.test(primaryText)) {
        rangeStart = Math.min(rangeStart, 400);
        shortLabel = `Gupta–${ORDINAL_LABELS[endCentury] ?? `${endCentury}th`} c.`;
      }

      return {
        exactYears: [],
        rangeStart,
        rangeEnd,
        isExact: false,
        shortLabel,
      };
    }
  }

  if (singleCentury) {
    const mod = normalizeModifier(singleCentury[1]);
    const century = CENTURY_WORDS[singleCentury[2].toLowerCase()];
    if (century) {
      // Handle "Fifth century CE, often placed in its second half"
      const refinedMod: CenturyModifier =
        mod === null && /\bsecond\s+half\b/i.test(primaryText) ? "second-half" : mod;
      let rangeStart = centuryStart(century, refinedMod);
      const rangeEnd = centuryEnd(century, refinedMod);
      let shortLabel = formatSingleCenturyLabel(century, refinedMod);

      if (/\bpre-Gupta\b/i.test(primaryText)) {
        rangeStart = Math.min(rangeStart, 300);
        shortLabel = `To ${ORDINAL_LABELS[century]} c. CE`;
      } else if (/\bor\s+earlier\b/i.test(primaryText)) {
        rangeStart = Math.min(rangeStart, 350);
      }

      return {
        exactYears: [],
        rangeStart,
        rangeEnd,
        isExact: false,
        shortLabel,
      };
    }
  }

  // 8. Period-level prose fallbacks ("Late Gupta period", "Gupta or early post-Gupta", "Gupta period")
  if (/\bGupta\s+or\s+early\s+post-Gupta\b/i.test(primaryText)) {
    return {
      exactYears: [],
      rangeStart: 400,
      rangeEnd: 600,
      isExact: false,
      shortLabel: "Gupta–post-Gupta",
    };
  }
  if (/\bGupta\s+or\s+late\s+Gupta\b/i.test(primaryText)) {
    return {
      exactYears: [],
      rangeStart: 400,
      rangeEnd: 550,
      isExact: false,
      shortLabel: "Gupta–late Gupta",
    };
  }
  if (/^\s*Late\s+Gupta\b/i.test(primaryText)) {
    return {
      exactYears: [],
      rangeStart: 467,
      rangeEnd: 550,
      isExact: false,
      shortLabel: "Late Gupta",
    };
  }
  if (/\bGupta\b/i.test(primaryText) && /\bearly\s+medieval\b/i.test(primaryText)) {
    return {
      exactYears: [],
      rangeStart: 350,
      rangeEnd: 650,
      isExact: false,
      shortLabel: "Gupta–early medieval",
    };
  }
  if (/\bGupta\b/i.test(primaryText)) {
    return {
      exactYears: [],
      rangeStart: 320,
      rangeEnd: 550,
      isExact: false,
      shortLabel: "Gupta period",
    };
  }

  return {
    exactYears: [],
    rangeStart: 319,
    rangeEnd: 675,
    isExact: false,
    shortLabel: "Gupta age",
  };
}

/**
 * Matches a single calendar year against a reign interval using half-open `[startYear, endYear)`
 * semantics for contiguous imperial reigns so shared transition years (415, 455, 467 CE) belong
 * exclusively to the incoming reign, while the terminal post-imperial stop (ending 675 CE)
 * remains inclusive at its upper bound.
 */
function yearInReign(year: number, startYear: number, endYear: number): boolean {
  return year >= startYear && (endYear >= 675 ? year <= endYear : year < endYear);
}

/**
 * Evaluates how a parsed site date relates to a reign interval `[startYear, endYear]`:
 * - `"exact"`: the entry has an inscribed exact year falling within `[startYear, endYear)` (inclusive at 675 CE).
 * - `"range"`: not exact-in-reign, but `[rangeStart, rangeEnd]` overlaps `[startYear, endYear]`.
 * - `"outside"`: does not overlap the reign interval.
 */
export function evaluateSiteForReign(
  info: SiteDateInfo,
  startYear: number,
  endYear: number,
): SiteReignStatus {
  if (info.isExact && info.exactYears.some((year) => yearInReign(year, startYear, endYear))) {
    return "exact";
  }
  if (info.rangeStart <= endYear && info.rangeEnd >= startYear) {
    return "range";
  }
  return "outside";
}

/**
 * Returns the concise historical attribution suffix for a monument's chronological date bar:
 * - Regional dynasty monuments (e.g., Licchavi, Aulikara, Vakataka) show their own dynasty label
 *   rather than a contemporary Gupta emperor.
 * - Imperial/dated monuments map every exact inscribed year using half-open reign intervals so
 *   transition years (415, 455, 467 CE) credit the incoming ruler and multi-year inscriptions
 *   list all matched reigns.
 */
export function reignAttributionLabel(
  entry: Pick<CatalogueEntry, "factCheck">,
  info: SiteDateInfo,
  reigns: readonly ReignStop[],
): string | null {
  if (!info.isExact || info.exactYears.length === 0) return null;
  if (periodBucketForEntry(entry) === "regional") {
    const dynasty = entry.factCheck.commissionLabel?.trim();
    if (dynasty) return dynasty;
  }
  const matched: string[] = [];
  for (const year of info.exactYears) {
    for (const reign of reigns) {
      if (reign.id === "all") continue;
      if (yearInReign(year, reign.startYear, reign.endYear)) {
        if (!matched.includes(reign.shortLabel)) {
          matched.push(reign.shortLabel);
        }
        break;
      }
    }
  }
  return matched.length > 0 ? matched.join(" & ") : null;
}
